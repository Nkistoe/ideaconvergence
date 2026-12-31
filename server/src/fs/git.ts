import { execFile } from "node:child_process";
import fs from "node:fs";
import type { GitFileStatus, GitStatus } from "@shared/types";

/**
 * Read-only git integration.
 *
 * Everything goes through `execFile('git', …)` — never a shell — so no argument
 * can be reinterpreted as a shell metacharacter. Query helpers degrade gracefully:
 * a missing binary or a non-repository yields a result rather than a throw.
 */

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

function run(cwd: string, args: string[]): Promise<RunResult> {
  return new Promise((resolve) => {
    execFile(
      "git",
      args,
      { cwd, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) => {
        let code = 0;
        if (error) {
          const errCode = (error as NodeJS.ErrnoException).code;
          code = typeof errCode === "number" ? errCode : 1;
        }
        resolve({ code, stdout: stdout ?? "", stderr: stderr ?? "" });
      },
    );
  });
}

/** True when a usable `git` binary is on the PATH. Never throws. */
export async function gitAvailable(): Promise<boolean> {
  try {
    const result = await run(process.cwd(), ["--version"]);
    return result.code === 0;
  } catch {
    return false;
  }
}

/** True when `projectRoot` is inside a git working tree. Never throws. */
export async function isGitRepo(projectRoot: string): Promise<boolean> {
  try {
    if (!fs.existsSync(projectRoot) || !fs.statSync(projectRoot).isDirectory()) return false;
    const result = await run(projectRoot, ["rev-parse", "--is-inside-work-tree"]);
    return result.code === 0 && result.stdout.trim() === "true";
  } catch {
    return false;
  }
}

/** Parse `git status --porcelain=v1 --branch` into a `GitStatus`. Never throws. */
export async function gitStatus(projectRoot: string): Promise<GitStatus> {
  try {
    if (!(await gitAvailable())) {
      return { available: false, files: [], clean: true, detail: "git is not installed" };
    }
    if (!(await isGitRepo(projectRoot))) {
      return { available: false, files: [], clean: true, detail: "not a git repository" };
    }

    const result = await run(projectRoot, ["status", "--porcelain=v1", "--branch"]);
    if (result.code !== 0) {
      return { available: false, files: [], clean: true, detail: result.stderr.trim() || "git status failed" };
    }

    let branch: string | undefined;
    let ahead: number | undefined;
    let behind: number | undefined;
    const files: GitFileStatus[] = [];

    for (const line of result.stdout.split("\n")) {
      if (!line) continue;
      if (line.startsWith("## ")) {
        const header = line.slice(3);
        const bracket = header.indexOf(" [");
        const branchPart = bracket >= 0 ? header.slice(0, bracket) : header;
        const dots = branchPart.indexOf("...");
        branch = (dots >= 0 ? branchPart.slice(0, dots) : branchPart).trim();
        if (branch.startsWith("No commits yet on ")) {
          branch = branch.slice("No commits yet on ".length).trim();
        }
        const tracking = header.match(/\[(.*?)\]/);
        if (tracking) {
          const aheadMatch = tracking[1].match(/ahead (\d+)/);
          if (aheadMatch) ahead = Number(aheadMatch[1]);
          const behindMatch = tracking[1].match(/behind (\d+)/);
          if (behindMatch) behind = Number(behindMatch[1]);
        }
        continue;
      }
      files.push({ path: line.slice(3), index: line[0] ?? " ", worktree: line[1] ?? " " });
    }

    return { available: true, branch, ahead, behind, files, clean: files.length === 0 };
  } catch (err) {
    return {
      available: false,
      files: [],
      clean: true,
      detail: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Raw unified diff from git. Returns an empty string when git cannot produce one. */
export async function gitDiff(
  projectRoot: string,
  opts: { staged?: boolean; path?: string } = {},
): Promise<string> {
  const args = ["diff"];
  if (opts.staged) args.push("--staged");
  if (opts.path) args.push("--", opts.path);
  const result = await run(projectRoot, args);
  return result.stdout;
}

/** Initialise a repository in the project root. */
export async function gitInit(projectRoot: string): Promise<{ ok: boolean; detail: string }> {
  const result = await run(projectRoot, ["init"]);
  const detail = `${result.stdout}${result.stderr}`.trim();
  return { ok: result.code === 0, detail: detail || (result.code === 0 ? "initialized" : "git init failed") };
}

/** Stage the given paths (or everything when the list is empty). */
export async function gitAdd(projectRoot: string, paths: string[]): Promise<void> {
  const args = ["add", "--", ...(paths.length > 0 ? paths : ["."])];
  await run(projectRoot, args);
}

/** Commit the staged changes. */
export async function gitCommit(projectRoot: string, message: string): Promise<{ ok: boolean; detail: string }> {
  const result = await run(projectRoot, ["commit", "-m", message]);
  return { ok: result.code === 0, detail: `${result.stdout}${result.stderr}`.trim() };
}

/** Recent commits, newest first. Returns an empty array when git is unavailable. */
export async function gitLog(
  projectRoot: string,
  limit = 20,
): Promise<Array<{ hash: string; subject: string; author: string; date: string }>> {
  const format = "%H%x1f%s%x1f%an%x1f%aI";
  const result = await run(projectRoot, ["log", `--pretty=format:${format}`, "-n", String(limit)]);
  if (result.code !== 0) return [];
  return result.stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [hash, subject, author, date] = line.split("\x1f");
      return { hash: hash ?? "", subject: subject ?? "", author: author ?? "", date: date ?? "" };
    });
}
