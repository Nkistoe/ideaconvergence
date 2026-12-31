import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import { CONFIG } from "../config.ts";
import { assertWorkspaceRoot } from "../security/paths.ts";
import { audit } from "../security/audit.ts";
import type { CommandResult } from "@shared/types";

/**
 * Local command execution for the integrated terminal.
 *
 * `isBlockedCommand` is deliberately shallow — a small denylist of catastrophic
 * patterns. It is defence-in-depth only; the approval engine is the primary
 * control and the user sees every command before it runs.
 */

export interface ExecOptions {
  cwd: string;
  timeoutMs?: number;
  env?: Record<string, string>;
  actor?: string;
}

/** Cap on each captured stream, to bound memory for chatty commands. */
const MAX_STREAM_BYTES = 2 * 1024 * 1024;
const TRUNCATION_MARKER = "\n[output truncated]";

interface BlockRule {
  test: RegExp;
  reason: string;
}

const BLOCK_RULES: BlockRule[] = [
  {
    test: /\brm\s+-(?:[a-z]*r[a-z]*f|[a-z]*f[a-z]*r)[a-z]*\s+\/(?:\s|$|\*)/,
    reason: "refusing to run a recursive force delete on the filesystem root",
  },
  { test: /\bsudo\b/, reason: "sudo is not permitted" },
  { test: /\bmkfs(?:\.\w+)?\b/, reason: "filesystem formatting is not permitted" },
  { test: /\bdd\b[^|;&]*\bif=/, reason: "dd image writes are not permitted" },
  { test: /:\(\)\s*\{\s*:\|:&\s*\}\s*;\s*:/, reason: "fork bomb detected" },
  {
    test: /\bchmod\s+-R\s+777\s+\/(?:\s|$)/,
    reason: "refusing to recursively chmod 777 the filesystem root",
  },
  { test: /\b(?:shutdown|reboot|halt|poweroff)\b/, reason: "system power commands are not permitted" },
  { test: /\bdiskutil\b/, reason: "diskutil is not permitted" },
  {
    test: /\b(?:curl|wget)\b[^|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh)\b/,
    reason: "piping a download directly into a shell is not permitted",
  },
];

const SENSITIVE_SUBSTRINGS = ["~/.ssh", "~/.aws", "~/.gnupg", "/etc/passwd", "/etc/shadow"];

/** Return a block reason for a dangerous command, or `{ blocked: false }`. */
export function isBlockedCommand(command: string): { blocked: true; reason: string } | { blocked: false } {
  const trimmed = command.trim();
  if (!trimmed) return { blocked: true, reason: "empty command" };
  for (const needle of SENSITIVE_SUBSTRINGS) {
    if (trimmed.includes(needle)) {
      return { blocked: true, reason: `access to the sensitive path "${needle}" is not permitted` };
    }
  }
  for (const rule of BLOCK_RULES) {
    if (rule.test.test(trimmed)) return { blocked: true, reason: rule.reason };
  }
  return { blocked: false };
}

function shellPath(): string {
  return process.platform === "darwin" ? "/bin/zsh" : "/bin/bash";
}

/** Execute a shell command inside the workspace, capturing output and auditing the result. */
export async function execCommand(command: string, options: ExecOptions): Promise<CommandResult> {
  const id = crypto.randomUUID();
  const cwd = fs.realpathSync(assertWorkspaceRoot(options.cwd));
  const startedAt = new Date().toISOString();
  const startedMs = Date.now();
  const actor = options.actor ?? "omni-dev";

  const verdict = isBlockedCommand(command);
  if (verdict.blocked) {
    audit({ actor, action: "terminal.exec", target: command, outcome: "denied", detail: verdict.reason });
    return {
      id,
      command,
      cwd,
      exitCode: null,
      stdout: "",
      stderr: verdict.reason,
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: 0,
      timedOut: false,
      blocked: true,
    };
  }

  const timeoutMs = options.timeoutMs ?? CONFIG.commandTimeoutMs;
  const detached = process.platform !== "win32";

  return await new Promise<CommandResult>((resolve) => {
    const child = spawn(command, [], {
      cwd,
      shell: shellPath(),
      detached,
      env: { ...process.env, ...(options.env ?? {}) },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let stdoutTruncated = false;
    let stderrTruncated = false;
    let timedOut = false;
    let settled = false;

    const append = (chunk: Buffer, stream: "out" | "err"): void => {
      const text = chunk.toString("utf8");
      if (stream === "out") {
        if (stdoutTruncated) return;
        stdout += text;
        if (stdout.length > MAX_STREAM_BYTES) {
          stdout = stdout.slice(0, MAX_STREAM_BYTES) + TRUNCATION_MARKER;
          stdoutTruncated = true;
        }
      } else {
        if (stderrTruncated) return;
        stderr += text;
        if (stderr.length > MAX_STREAM_BYTES) {
          stderr = stderr.slice(0, MAX_STREAM_BYTES) + TRUNCATION_MARKER;
          stderrTruncated = true;
        }
      }
    };

    child.stdout?.on("data", (chunk: Buffer) => append(chunk, "out"));
    child.stderr?.on("data", (chunk: Buffer) => append(chunk, "err"));

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        if (detached && child.pid) process.kill(-child.pid, "SIGKILL");
        else child.kill("SIGKILL");
      } catch {
        try {
          child.kill("SIGKILL");
        } catch {
          /* process already gone */
        }
      }
    }, timeoutMs);

    const finalize = (code: number | null, spawnError?: string): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (spawnError) stderr = stderr ? `${stderr}\n${spawnError}` : spawnError;
      const finishedAt = new Date().toISOString();
      const durationMs = Date.now() - startedMs;
      const outcome = timedOut ? "error" : code === 0 ? "allowed" : "error";
      audit({
        actor,
        action: "terminal.exec",
        target: command,
        outcome,
        detail: timedOut ? "command timed out" : undefined,
      });
      resolve({
        id,
        command,
        cwd,
        exitCode: code,
        stdout,
        stderr,
        startedAt,
        finishedAt,
        durationMs,
        timedOut,
      });
    };

    child.on("error", (err) => finalize(null, err.message));
    child.on("close", (code) => finalize(code));
  });
}

/** Common developer binaries offered by the terminal autocomplete. */
export function listAllowedCommands(): string[] {
  return [
    "git",
    "npm",
    "npx",
    "pnpm",
    "yarn",
    "node",
    "python3",
    "pip3",
    "ls",
    "cat",
    "mkdir",
    "touch",
    "grep",
    "find",
    "tsc",
    "curl",
  ];
}
