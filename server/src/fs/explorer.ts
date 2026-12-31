import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { CONFIG } from "../config.ts";
import { resolveInProject, toPosix } from "../security/paths.ts";
import { audit } from "../security/audit.ts";
import { unifiedDiff } from "./diff.ts";
import type { FileNode, FileReadResult, FileWriteResult, SearchHit } from "@shared/types";

/**
 * Project filesystem explorer.
 *
 * Every entry point resolves its path through `resolveInProject`, so no caller
 * can read or write outside the project — or outside the Omni Dev workspace
 * root — even by accident.
 */

/** Directories that are never walked: build output, dependencies, VCS internals. */
const IGNORED = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "venv",
  "__pycache__",
  ".DS_Store",
]);

/** Bytes scanned when deciding whether a file is binary. */
const BINARY_SNIFF_BYTES = 8000;

/** Upper bound on a single write, to keep the editor responsive. */
const MAX_WRITE_BYTES = 5 * 1024 * 1024;

const MAX_SEARCH_DEPTH = 12;

export function fileHash(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

function sortNodes(nodes: FileNode[]): FileNode[] {
  return nodes.sort((a, b) => {
    if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
}

function isIgnored(name: string): boolean {
  return IGNORED.has(name);
}

/** Hidden entries are shown at the project root but suppressed deeper down. */
function isHiddenBeyondDepth(name: string, depth: number): boolean {
  return name.startsWith(".") && depth > 1;
}

/** Return the root-level children of a project as a `FileNode` tree. */
export async function buildTree(
  projectRoot: string,
  maxDepth = 8,
  maxEntries = 4000,
): Promise<FileNode[]> {
  const root = path.resolve(projectRoot);
  const ctx = { count: 0, maxEntries };
  return walkDir(root, "", 1, maxDepth, ctx);
}

async function walkDir(
  dir: string,
  relBase: string,
  depth: number,
  maxDepth: number,
  ctx: { count: number; maxEntries: number },
): Promise<FileNode[]> {
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const nodes: FileNode[] = [];
  for (const entry of entries) {
    if (ctx.count >= ctx.maxEntries) break;
    if (isIgnored(entry.name)) continue;
    if (isHiddenBeyondDepth(entry.name, depth)) continue;

    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      ctx.count++;
      const children =
        depth < maxDepth ? await walkDir(path.join(dir, entry.name), rel, depth + 1, maxDepth, ctx) : [];
      nodes.push({ name: entry.name, path: rel, type: "directory", children });
    } else if (entry.isFile()) {
      ctx.count++;
      let size: number | undefined;
      try {
        size = (await fs.promises.stat(path.join(dir, entry.name))).size;
      } catch {
        size = undefined;
      }
      nodes.push({ name: entry.name, path: rel, type: "file", size });
    }
  }
  return sortNodes(nodes);
}

/** Read a file, detecting binary content and truncating at the configured cap. */
export async function readFile(projectRoot: string, relPath: string): Promise<FileReadResult> {
  const abs = resolveInProject(projectRoot, relPath);
  const stat = await fs.promises.stat(abs);
  const size = stat.size;

  let raw: Buffer;
  let truncated = false;
  if (size > CONFIG.maxFileReadBytes) {
    const handle = await fs.promises.open(abs, "r");
    try {
      const buf = Buffer.alloc(CONFIG.maxFileReadBytes);
      const { bytesRead } = await handle.read(buf, 0, CONFIG.maxFileReadBytes, 0);
      raw = buf.subarray(0, bytesRead);
    } finally {
      await handle.close();
    }
    truncated = true;
  } else {
    raw = await fs.promises.readFile(abs);
  }

  const sniffLength = Math.min(raw.length, BINARY_SNIFF_BYTES);
  let binary = false;
  for (let i = 0; i < sniffLength; i++) {
    if (raw[i] === 0) {
      binary = true;
      break;
    }
  }

  const rel = toPosix(relPath);
  if (binary) {
    return { path: rel, content: "", encoding: "binary", size, truncated: false, hash: fileHash("") };
  }
  const content = raw.toString("utf8");
  return { path: rel, content, encoding: "utf8", size, truncated, hash: fileHash(content) };
}

/** Write a file, creating parents. An overwrite of an existing file returns a diff. */
export async function writeFile(
  projectRoot: string,
  relPath: string,
  content: string,
  opts: { create?: boolean } = {},
): Promise<FileWriteResult> {
  const bytes = Buffer.byteLength(content, "utf8");
  if (bytes > MAX_WRITE_BYTES) {
    throw new Error(`Refusing to write ${bytes} bytes; the per-file limit is ${MAX_WRITE_BYTES}.`);
  }

  const abs = resolveInProject(projectRoot, relPath);
  await fs.promises.mkdir(path.dirname(abs), { recursive: true });

  const exists = fs.existsSync(abs);
  let diff: string | undefined;
  let created: boolean;
  if (exists) {
    created = false;
    if (opts.create !== false) {
      let previous = "";
      try {
        previous = await fs.promises.readFile(abs, "utf8");
      } catch {
        previous = "";
      }
      diff = unifiedDiff(previous, content, toPosix(relPath));
    }
  } else {
    created = true;
  }

  await fs.promises.writeFile(abs, content, "utf8");
  audit({ actor: "omni-dev", action: "fs.write", target: toPosix(relPath), outcome: "allowed" });

  return { path: toPosix(relPath), hash: fileHash(content), bytes, diff, created };
}

/** Move or rename a file or directory inside the project. */
export async function renameEntry(
  projectRoot: string,
  from: string,
  to: string,
): Promise<{ from: string; to: string }> {
  const absFrom = resolveInProject(projectRoot, from);
  const absTo = resolveInProject(projectRoot, to);
  await fs.promises.mkdir(path.dirname(absTo), { recursive: true });
  await fs.promises.rename(absFrom, absTo);
  return { from: toPosix(from), to: toPosix(to) };
}

/** Delete a file or directory (recursively). The project root cannot be removed. */
export async function deleteEntry(
  projectRoot: string,
  relPath: string,
): Promise<{ path: string; type: "file" | "directory" }> {
  const abs = resolveInProject(projectRoot, relPath);
  if (abs === path.resolve(projectRoot)) {
    throw new Error("Refusing to delete the project root.");
  }
  const stat = await fs.promises.lstat(abs);
  const type: "file" | "directory" = stat.isDirectory() ? "directory" : "file";
  await fs.promises.rm(abs, { recursive: true, force: true });
  return { path: toPosix(relPath), type };
}

/** Create a directory (and any missing parents) inside the project. */
export async function makeDirectory(projectRoot: string, relPath: string): Promise<{ path: string }> {
  const abs = resolveInProject(projectRoot, relPath);
  await fs.promises.mkdir(abs, { recursive: true });
  return { path: toPosix(relPath) };
}

async function* walkFiles(
  dir: string,
  relBase: string,
  depth: number,
  maxDepth: number,
): AsyncGenerator<{ abs: string; rel: string }> {
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  for (const entry of entries) {
    if (isIgnored(entry.name)) continue;
    if (isHiddenBeyondDepth(entry.name, depth)) continue;
    const abs = path.join(dir, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (depth < maxDepth) yield* walkFiles(abs, rel, depth + 1, maxDepth);
    } else if (entry.isFile()) {
      yield { abs, rel };
    }
  }
}

function looksBinary(raw: Buffer): boolean {
  const length = Math.min(raw.length, BINARY_SNIFF_BYTES);
  for (let i = 0; i < length; i++) {
    if (raw[i] === 0) return true;
  }
  return false;
}

/** Search the project for a plain-text or regular-expression query. */
export async function searchProject(
  projectRoot: string,
  query: string,
  opts: { regex?: boolean; caseSensitive?: boolean; maxResults?: number; maxFileBytes?: number } = {},
): Promise<SearchHit[]> {
  const hits: SearchHit[] = [];
  if (!query) return hits;

  const maxResults = opts.maxResults ?? 200;
  const maxFileBytes = opts.maxFileBytes ?? 1024 * 1024;
  const caseSensitive = opts.caseSensitive ?? false;

  let pattern: RegExp | null = null;
  if (opts.regex) {
    try {
      pattern = new RegExp(query, caseSensitive ? "" : "i");
    } catch {
      return hits;
    }
  }
  const needle = caseSensitive ? query : query.toLowerCase();

  const root = path.resolve(projectRoot);
  for await (const file of walkFiles(root, "", 1, MAX_SEARCH_DEPTH)) {
    if (hits.length >= maxResults) break;

    let size: number;
    try {
      size = (await fs.promises.stat(file.abs)).size;
    } catch {
      continue;
    }
    if (size > maxFileBytes) continue;

    let raw: Buffer;
    try {
      raw = await fs.promises.readFile(file.abs);
    } catch {
      continue;
    }
    if (looksBinary(raw)) continue;

    const lines = raw.toString("utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let column = -1;
      if (pattern) {
        const match = pattern.exec(line);
        if (match) column = match.index;
      } else {
        const haystack = caseSensitive ? line : line.toLowerCase();
        column = haystack.indexOf(needle);
      }
      if (column >= 0) {
        hits.push({ path: file.rel, line: i + 1, column: column + 1, preview: line.trim().slice(0, 200) });
        if (hits.length >= maxResults) break;
      }
    }
  }

  hits.sort((a, b) => (a.path === b.path ? a.line - b.line : a.path < b.path ? -1 : 1));
  return hits;
}
