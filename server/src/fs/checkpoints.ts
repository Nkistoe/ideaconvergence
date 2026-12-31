import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { CONFIG } from "../config.ts";
import { getCheckpoint, insertCheckpoint } from "../db.ts";
import { audit } from "../security/audit.ts";
import { resolveInProject } from "../security/paths.ts";
import type { Checkpoint } from "@shared/types";

/**
 * Project checkpoints.
 *
 * A checkpoint is a plain mirror of the project tree on disk, stored under the
 * Omni Dev home directory. Restoring simply copies the snapshot back and deletes
 * anything created since — no VCS required, which matters for projects that are
 * not yet git repositories.
 */

/** Same ignore list as the explorer. */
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

/** Files larger than this are recorded in the manifest but not snapshotted. */
const MAX_SNAPSHOT_FILE_BYTES = 2 * 1024 * 1024;

const MAX_WALK_DEPTH = 12;

interface Manifest {
  files: Array<{ path: string; hash: string }>;
  skipped: string[];
  sizeBytes: number;
}

/** Absolute location of a checkpoint snapshot directory. */
export function checkpointDir(projectId: string, checkpointId: string): string {
  return path.join(CONFIG.home, "checkpoints", projectId, checkpointId);
}

async function* walkFiles(
  dir: string,
  relBase: string,
  depth: number,
): AsyncGenerator<{ abs: string; rel: string }> {
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  for (const entry of entries) {
    if (IGNORED.has(entry.name)) continue;
    if (entry.name.startsWith(".") && depth > 1) continue;
    const abs = path.join(dir, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (depth < MAX_WALK_DEPTH) yield* walkFiles(abs, rel, depth + 1);
    } else if (entry.isFile()) {
      yield { abs, rel };
    }
  }
}

/** Snapshot a project tree into a new checkpoint and persist its metadata. */
export async function createCheckpoint(
  projectRoot: string,
  projectId: string,
  label: string,
  createdBy: string,
): Promise<Checkpoint> {
  const id = crypto.randomUUID();
  const dir = checkpointDir(projectId, id);
  await fs.promises.mkdir(dir, { recursive: true });

  const root = path.resolve(projectRoot);
  const files: Array<{ path: string; hash: string }> = [];
  const skipped: string[] = [];
  let total = 0;

  for await (const file of walkFiles(root, "", 1)) {
    let size: number;
    try {
      size = (await fs.promises.stat(file.abs)).size;
    } catch {
      continue;
    }
    if (size > MAX_SNAPSHOT_FILE_BYTES) {
      skipped.push(file.rel);
      continue;
    }

    let raw: Buffer;
    try {
      raw = await fs.promises.readFile(file.abs);
    } catch {
      continue;
    }

    total += raw.length;
    if (total > CONFIG.maxCheckpointBytes) {
      throw new Error(
        `Checkpoint exceeds the ${CONFIG.maxCheckpointBytes}-byte limit; ` +
          `aborting after ${files.length} files.`,
      );
    }

    const dest = path.join(dir, file.rel);
    await fs.promises.mkdir(path.dirname(dest), { recursive: true });
    await fs.promises.writeFile(dest, raw);
    files.push({ path: file.rel, hash: crypto.createHash("sha256").update(raw).digest("hex") });
  }

  const manifest: Manifest = { files, skipped, sizeBytes: total };
  await fs.promises.writeFile(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8");

  const checkpoint: Checkpoint = {
    id,
    projectId,
    label,
    createdAt: new Date().toISOString(),
    createdBy,
    files,
    sizeBytes: total,
  };
  insertCheckpoint(checkpoint);
  audit({
    actor: createdBy,
    action: "fs.checkpoint.create",
    target: id,
    outcome: "allowed",
    detail: `${files.length} files, ${total} bytes`,
  });
  return checkpoint;
}

/**
 * Restore a checkpoint: rewrite every snapshotted file and delete files that
 * were created after the checkpoint was taken.
 */
export async function restoreCheckpoint(
  projectRoot: string,
  checkpointId: string,
): Promise<{ restored: number; removed: string[] }> {
  const checkpoint = getCheckpoint(checkpointId);
  if (!checkpoint) throw new Error(`Unknown checkpoint: ${checkpointId}`);

  const dir = checkpointDir(checkpoint.projectId, checkpointId);
  const manifestPath = path.join(dir, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Checkpoint ${checkpointId} is missing its manifest.`);
  }
  const manifest = JSON.parse(await fs.promises.readFile(manifestPath, "utf8")) as Manifest;

  const root = path.resolve(projectRoot);
  const snapshotPaths = new Set<string>();
  for (const entry of manifest.files) snapshotPaths.add(entry.path);
  // Files that were too large to snapshot must not be treated as "new" and deleted.
  for (const skippedPath of manifest.skipped ?? []) snapshotPaths.add(skippedPath);

  let restored = 0;
  for (const entry of manifest.files) {
    const src = path.join(dir, entry.path);
    const dest = resolveInProject(projectRoot, entry.path);
    await fs.promises.mkdir(path.dirname(dest), { recursive: true });
    await fs.promises.copyFile(src, dest);
    restored++;
  }

  const removed: string[] = [];
  for await (const file of walkFiles(root, "", 1)) {
    if (snapshotPaths.has(file.rel)) continue;
    const abs = resolveInProject(projectRoot, file.rel);
    try {
      await fs.promises.rm(abs, { force: true, recursive: true });
    } catch {
      continue;
    }
    removed.push(file.rel);
  }

  audit({
    actor: "omni-dev",
    action: "fs.checkpoint.restore",
    target: checkpointId,
    outcome: "allowed",
    detail: `${restored} restored, ${removed.length} removed`,
  });
  return { restored, removed };
}
