import os from "node:os";
import path from "node:path";
import fs from "node:fs";

/**
 * Central runtime configuration for the Omni Dev local backend.
 *
 * Everything is resolved once at process start. The application is local-first:
 * all state lives under the Omni Dev home directory and all project files live
 * under a single workspace root that path validation enforces.
 */

function envPath(key: string, fallback: string): string {
  const value = process.env[key];
  return value && value.trim() ? path.resolve(value) : path.resolve(fallback);
}

export const APP_VERSION = "0.1.0";
export const STARTED_AT = Date.now();

const home = os.homedir();

export const CONFIG = {
  /** Hidden state directory: database, checkpoints, logs. */
  home: envPath("OMNI_DEV_HOME", path.join(home, ".omni-dev")),
  /** Every project the user opens must be inside this directory. */
  workspaceRoot: envPath("OMNI_DEV_WORKSPACE", path.join(home, "OmniDevProjects")),
  port: Number(process.env.OMNI_DEV_PORT ?? 4317),
  host: process.env.OMNI_DEV_HOST ?? "127.0.0.1",
  /** Max bytes returned by a single file read before truncation. */
  maxFileReadBytes: 2 * 1024 * 1024,
  /** Max bytes for a checkpoint snapshot of a whole project. */
  maxCheckpointBytes: 64 * 1024 * 1024,
  /** Default timeout for a single provider HTTP call. */
  providerTimeoutMs: 120_000,
  /** Default timeout for a locally executed terminal command. */
  commandTimeoutMs: 120_000,
  /** Hard ceiling on automatic provider handoffs for one task. */
  maxHandoffsPerTask: 3,
  /** Hard ceiling on provider retries for transient failures. */
  maxRetriesPerProvider: 2,
} as const;

export function configPaths() {
  const configDir = CONFIG.home;
  return {
    home: configDir,
    db: path.join(configDir, "omni-dev.sqlite"),
    secrets: path.join(configDir, "credentials.json"),
    logs: path.join(configDir, "logs"),
    checkpoints: path.join(configDir, "checkpoints"),
  };
}

export function ensureDirectories(): void {
  const p = configPaths();
  for (const dir of [p.home, p.logs, p.checkpoints, CONFIG.workspaceRoot]) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
}

export function isMacOS(): boolean {
  return process.platform === "darwin";
}

export function macOSVersion(): string {
  if (!isMacOS()) return "n/a";
  try {
    const { execFileSync } = require("node:child_process") as typeof import("node:child_process");
    return execFileSync("sw_vers", ["-productVersion"], { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}
