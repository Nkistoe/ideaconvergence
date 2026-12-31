import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Project } from "@shared/types";

/**
 * End-to-end tests for the real-filesystem layer.
 *
 * The temp directories and environment variables are created at module scope so
 * that `CONFIG` — which is resolved once at import time — picks them up when the
 * server modules are dynamically imported inside `beforeAll`.
 */

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "omni-fs-"));
const home = path.join(tmpRoot, "home");
const workspace = path.join(tmpRoot, "workspace");
process.env.OMNI_DEV_HOME = home;
process.env.OMNI_DEV_WORKSPACE = workspace;

interface Modules {
  db: typeof import("../src/db.ts");
  paths: typeof import("../src/security/paths.ts");
  diff: typeof import("../src/fs/diff.ts");
  explorer: typeof import("../src/fs/explorer.ts");
  checkpoints: typeof import("../src/fs/checkpoints.ts");
  terminal: typeof import("../src/fs/terminal.ts");
  git: typeof import("../src/fs/git.ts");
  projects: typeof import("../src/projects.ts");
}

let m!: Modules;
let project!: Project;
let projectRoot = "";

beforeAll(async () => {
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(home, { recursive: true });

  const db = await import("../src/db.ts");
  db.useDatabaseAt(path.join(home, "test.sqlite"));

  m = {
    db,
    paths: await import("../src/security/paths.ts"),
    diff: await import("../src/fs/diff.ts"),
    explorer: await import("../src/fs/explorer.ts"),
    checkpoints: await import("../src/fs/checkpoints.ts"),
    terminal: await import("../src/fs/terminal.ts"),
    git: await import("../src/fs/git.ts"),
    projects: await import("../src/projects.ts"),
  };

  project = await m.projects.createProject({ name: "Demo App", template: "react-ts" });
  projectRoot = project.rootPath;
});

afterAll(() => {
  try {
    m?.db.closeDb();
  } catch {
    /* already closed */
  }
  try {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
});

describe("diff", () => {
  it("produces a hunk header with -b and +x lines", () => {
    const diff = m.diff.unifiedDiff("a\nb\nc\n", "a\nx\nc\n", "f.txt");
    const lines = diff.split("\n");
    expect(lines.some((line) => line.startsWith("@@ "))).toBe(true);
    expect(lines).toContain("-b");
    expect(lines).toContain("+x");
    expect(m.diff.countChanges(diff)).toEqual({ additions: 1, deletions: 1 });
  });
});

describe("explorer", () => {
  it("round-trips content and hashes, and diffs on overwrite", async () => {
    const content = "hello world\nsecond line\n";
    const first = await m.explorer.writeFile(projectRoot, "notes.txt", content);
    expect(first.created).toBe(true);

    const read = await m.explorer.readFile(projectRoot, "notes.txt");
    expect(read.content).toBe(content);
    expect(read.hash).toBe(first.hash);

    const second = await m.explorer.writeFile(projectRoot, "notes.txt", "hello world\nCHANGED\n");
    expect(second.created).toBe(false);
    expect(second.diff ?? "").not.toBe("");
  });

  it("blocks escaping and sensitive paths but allows normal ones", () => {
    expect(() => m.paths.resolveInProject(projectRoot, "../../etc/passwd")).toThrow();
    expect(() => m.paths.resolveInProject(projectRoot, "/etc/passwd")).toThrow();
    expect(() => m.paths.resolveInProject(projectRoot, "nested/.ssh/id_rsa")).toThrow();
    const resolved = m.paths.resolveInProject(projectRoot, "src/index.ts");
    expect(resolved.startsWith(projectRoot)).toBe(true);
  });

  it("builds a tree containing the src directory for the react-ts template", async () => {
    const tree = await m.explorer.buildTree(projectRoot);
    const src = tree.find((node) => node.type === "directory" && node.name === "src");
    expect(src).toBeTruthy();
    const names = tree.map((node) => node.name);
    expect(names).toContain("package.json");
  });

  it("finds a unique string with the correct line number", async () => {
    const content = "line one\nline two\nUNIQUE_SENTINEL_HERE\nline four\n";
    await m.explorer.writeFile(projectRoot, "search-target.txt", content);
    const hits = await m.explorer.searchProject(projectRoot, "UNIQUE_SENTINEL_HERE");
    const hit = hits.find((entry) => entry.path === "search-target.txt");
    expect(hit).toBeTruthy();
    expect(hit?.line).toBe(3);
  });

  it("deletes a nested file but refuses to delete the project root", async () => {
    await m.explorer.writeFile(projectRoot, "sub/inner.txt", "bye");
    const result = await m.explorer.deleteEntry(projectRoot, "sub/inner.txt");
    expect(result.type).toBe("file");
    expect(fs.existsSync(path.join(projectRoot, "sub", "inner.txt"))).toBe(false);

    await expect(m.explorer.deleteEntry(projectRoot, ".")).rejects.toThrow();
  });
});

describe("checkpoints", () => {
  it("restores a file to its checkpointed content", async () => {
    const original = "original content\n";
    await m.explorer.writeFile(projectRoot, "cp.txt", original);

    const checkpoint = await m.checkpoints.createCheckpoint(projectRoot, project.id, "before edit", "tester");
    expect(checkpoint.files.length).toBeGreaterThan(0);

    await m.explorer.writeFile(projectRoot, "cp.txt", "mutated content\n");

    const result = await m.checkpoints.restoreCheckpoint(projectRoot, checkpoint.id);
    expect(result.restored).toBeGreaterThan(0);

    const restored = await m.explorer.readFile(projectRoot, "cp.txt");
    expect(restored.content).toBe(original);
  });
});

describe("terminal", () => {
  it("blocks dangerous commands and allows benign ones", () => {
    expect(m.terminal.isBlockedCommand("sudo rm -rf /").blocked).toBe(true);
    expect(m.terminal.isBlockedCommand("git status").blocked).toBe(false);
  });

  it("executes a benign command", async () => {
    if (process.platform === "win32") return;
    const result = await m.terminal.execCommand("echo hello", { cwd: projectRoot });
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("hello");
  });
});

describe("git", () => {
  it("reports availability and handles non-repositories", async () => {
    const available = await m.git.gitAvailable();
    expect(typeof available).toBe("boolean");

    const nonRepo = fs.mkdtempSync(path.join(workspace, "nonrepo-"));
    const status = await m.git.gitStatus(nonRepo);
    expect(status.available).toBe(false);
    expect(Array.isArray(status.files)).toBe(true);
  });
});
