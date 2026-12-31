import path from "node:path";
import fs from "node:fs";
import { CONFIG } from "../config.ts";

/**
 * Path validation. Every filesystem operation performed on behalf of an agent
 * must go through `resolveInProject`, which enforces three invariants:
 *
 *  1. The resolved path is inside the project root.
 *  2. The resolved path is inside the Omni Dev workspace root.
 *  3. The path does not traverse a symlink that escapes the project root.
 */

export class PathViolationError extends Error {
  readonly attempted: string;
  constructor(attempted: string, reason: string) {
    super(`Blocked path "${attempted}": ${reason}`);
    this.name = "PathViolationError";
    this.attempted = attempted;
  }
}

/** Directories agents are never allowed to read or write, even inside a project. */
export const SENSITIVE_BASENAMES = new Set([
  ".ssh",
  ".gnupg",
  ".aws",
  ".kube",
  ".docker",
  "keychain",
  ".netrc",
  ".npmrc",
  ".pypirc",
]);

export function isInside(parent: string, child: string): boolean {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

/**
 * Resolve a project-relative path to an absolute one, or throw.
 * `relPath` may use either separator; Windows-style input is rejected outright.
 */
export function resolveInProject(projectRoot: string, relPath: string): string {
  if (typeof relPath !== "string" || relPath.length === 0) {
    throw new PathViolationError(String(relPath), "empty path");
  }
  if (relPath.includes("\0")) {
    throw new PathViolationError(relPath, "null byte in path");
  }
  if (/^[a-zA-Z]:[\\/]/.test(relPath) || relPath.startsWith("\\\\")) {
    throw new PathViolationError(relPath, "Windows-style absolute path");
  }
  if (path.isAbsolute(relPath)) {
    throw new PathViolationError(relPath, "absolute paths are not accepted");
  }

  const root = path.resolve(projectRoot);
  const target = path.resolve(root, relPath);

  if (!isInside(root, target)) {
    throw new PathViolationError(relPath, "escapes the project root");
  }
  if (!isInside(CONFIG.workspaceRoot, target)) {
    throw new PathViolationError(relPath, "escapes the Omni Dev workspace root");
  }

  const segments = path.relative(root, target).split(path.sep).filter(Boolean);
  for (const segment of segments) {
    if (SENSITIVE_BASENAMES.has(segment)) {
      throw new PathViolationError(relPath, `sensitive directory "${segment}" is blocked`);
    }
  }

  // Symlink escape check: walk up to the nearest existing ancestor and resolve it.
  let cursor = target;
  while (!fs.existsSync(cursor) && cursor !== root) {
    cursor = path.dirname(cursor);
  }
  try {
    const real = fs.realpathSync(cursor);
    if (!isInside(root, real) || !isInside(CONFIG.workspaceRoot, real)) {
      throw new PathViolationError(relPath, "symlink resolves outside the project root");
    }
  } catch (err) {
    if (err instanceof PathViolationError) throw err;
    // realpath failures (permissions) are treated as violations rather than ignored.
    throw new PathViolationError(relPath, "unable to verify path");
  }

  return target;
}

/** Validate a directory that is about to become a project root. */
export function assertWorkspaceRoot(target: string): string {
  const resolved = path.resolve(target);
  if (!isInside(CONFIG.workspaceRoot, resolved)) {
    throw new PathViolationError(
      target,
      `projects must live inside the workspace root (${CONFIG.workspaceRoot})`,
    );
  }
  return resolved;
}

/** Reject project names that would produce a path traversal or a reserved name. */
export function safeProjectName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new PathViolationError(name, "project name is empty");
  if (trimmed === "." || trimmed === "..") throw new PathViolationError(name, "reserved name");
  if (/[\\/]/.test(trimmed)) throw new PathViolationError(name, "project name may not contain slashes");
  if (/[<>:"|?*\0]/.test(trimmed)) throw new PathViolationError(name, "project name contains illegal characters");
  if (trimmed.length > 128) throw new PathViolationError(name, "project name is too long");
  return trimmed;
}
