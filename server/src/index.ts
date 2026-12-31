import express, { type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import os from "node:os";
import fs from "node:fs";

import {
  APP_VERSION,
  CONFIG,
  STARTED_AT,
  configPaths,
  ensureDirectories,
  isMacOS,
  macOSVersion,
} from "./config.ts";
import {
  deleteProject,
  getProject,
  getSetting,
  getTask,
  listActivities,
  listApprovals,
  listCheckpoints,
  listHandoffs,
  listManusTasks,
  listProjects,
  listTasks,
  setSetting,
  upsertProject,
  getApproval,
} from "./db.ts";
import { audit, recentAudit } from "./security/audit.ts";
import { PathViolationError, resolveInProject } from "./security/paths.ts";
import { credentialStorageKind, keychainAvailable } from "./security/secrets.ts";
import {
  buildTree,
  deleteEntry,
  makeDirectory,
  readFile,
  renameEntry,
  searchProject,
  writeFile,
} from "./fs/explorer.ts";
import { createCheckpoint, restoreCheckpoint } from "./fs/checkpoints.ts";
import { execCommand, isBlockedCommand, listAllowedCommands } from "./fs/terminal.ts";
import { gitCommit, gitDiff, gitInit, gitStatus, gitAdd } from "./fs/git.ts";
import { createProject, openExistingProject, type ProjectTemplate } from "./projects.ts";
import {
  describeProviders,
  getAdapter,
  getProviderStatus,
  listProviderStatuses,
} from "./providers/index.ts";
import { createTask, nextReadyTasks, planProject, runProject } from "./agents/orchestrator.ts";
import { buildContextPackage } from "./agents/context.ts";
import { executeTaskWithHandoff } from "./agents/handoff.ts";
import { describeRoles } from "./agents/roles.ts";
import { decideApproval, requestApproval, requiresApproval } from "./approvals.ts";
import { delegateToManus, importManusResult, listManusTasksForProject, refreshManusTask } from "./manus.ts";
import type {
  AgentTask,
  ApprovalKind,
  ApprovalRequest,
  CommandResult,
  FileWriteResult,
  ProviderId,
  SystemInfo,
} from "@shared/types";

ensureDirectories();

const app = express();
app.use(cors({ origin: true, credentials: false }));
app.use(express.json({ limit: "8mb" }));

/**
 * Express 4 does not forward a rejected promise from an async handler to the
 * error middleware — the rejection becomes an unhandled rejection and takes the
 * process down. Since several handlers are async and legitimately throw (for
 * example `PathViolationError` from the path validator), every route method is
 * wrapped once here, before any route is registered, so sync throws and async
 * rejections both funnel into the error middleware below.
 */
for (const method of ["get", "post", "put", "patch", "delete"] as const) {
  const original = (app as unknown as Record<string, (...a: unknown[]) => unknown>)[method].bind(app);
  (app as unknown as Record<string, unknown>)[method] = (routePath: unknown, ...handlers: unknown[]) =>
    original(
      routePath,
      ...handlers.map((handler) =>
        typeof handler === "function"
          ? (req: Request, res: Response, next: NextFunction) =>
              Promise.resolve((handler as (a: Request, b: Response, c: NextFunction) => unknown)(req, res, next)).catch(next)
          : handler,
      ),
    );
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const isProviderId = (value: string): value is ProviderId =>
  ["openai", "anthropic", "google", "xai", "moonshot", "qwen", "zai", "manus"].includes(value);

/** Resolve a project or 404. */
function requireProject(id: string) {
  const project = getProject(id);
  if (!project) throw new HttpError(404, `No project with id ${id}`);
  return project;
}

/* ------------------------------------------------------------------ */
/* Approval gating                                                     */
/* ------------------------------------------------------------------ */

/**
 * Agents must obtain approval before consequential operations. Actions the
 * human performs directly in the UI (`actor: "user"`) are already an explicit
 * instruction and are not asked for twice — unless blanket auto-approval is off
 * AND the request is agent-originated.
 */
function gate(options: {
  actor: "user" | "agent";
  kind: ApprovalKind;
  title: string;
  what: string;
  why: string;
  affected: string[];
  command?: string;
  diff?: string;
  projectId?: string;
  taskId?: string;
  payload: Record<string, unknown>;
}): ApprovalRequest | null {
  if (options.actor === "user") return null;
  if (!requiresApproval(options.kind)) return null;
  return requestApproval({
    projectId: options.projectId,
    taskId: options.taskId,
    kind: options.kind,
    title: options.title,
    what: options.what,
    why: options.why,
    affected: options.affected,
    command: options.command,
    diff: options.diff,
    risks: [],
    reversible: true,
    payload: options.payload,
  });
}

/**
 * Execute the deferred action behind an approved request. This is what makes an
 * approval meaningful rather than ceremonial — approving actually performs the
 * work that was held back.
 */
async function applyApprovedChange(approval: ApprovalRequest): Promise<string> {
  const payload = approval.payload ?? {};
  const projectId = String(payload.projectId ?? approval.projectId ?? "");
  const project = projectId ? getProject(projectId) : null;

  switch (approval.kind) {
    case "file_write":
    case "file_create": {
      if (!project) throw new Error("Project no longer exists");
      const result = await writeFile(
        project.rootPath,
        String(payload.path),
        String(payload.content ?? ""),
        { create: true },
      );
      return `Wrote ${result.path} (${result.bytes} bytes)`;
    }
    case "file_delete": {
      if (!project) throw new Error("Project no longer exists");
      const result = await deleteEntry(project.rootPath, String(payload.path));
      return `Deleted ${result.type} ${result.path}`;
    }
    case "command":
    case "dependency_install": {
      if (!project) throw new Error("Project no longer exists");
      const result = await execCommand(String(payload.command), { cwd: project.rootPath, actor: "agent" });
      return result.blocked
        ? `Command blocked: ${result.stderr}`
        : `Command exited with ${result.exitCode} in ${result.durationMs}ms`;
    }
    case "git": {
      if (!project) throw new Error("Project no longer exists");
      await gitAdd(project.rootPath, ["."]);
      const result = await gitCommit(project.rootPath, String(payload.message ?? "Omni Dev checkpoint"));
      return result.detail;
    }
    default:
      return "Recorded";
  }
}

void (async () => {
  /* ---------------------------------------------------------------- */
  /* System                                                            */
  /* ---------------------------------------------------------------- */

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, version: APP_VERSION, uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000) });
  });

  app.get("/api/system/info", (_req, res) => {
    const mac = isMacOS();
    const info: SystemInfo = {
      appVersion: APP_VERSION,
      platform: process.platform,
      platformRelease: mac ? macOSVersion() : os.release(),
      nodeVersion: process.version,
      isMacOS: mac,
      keychainAvailable: keychainAvailable(),
      workspaceRoot: CONFIG.workspaceRoot,
      uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
      packagingNotice: mac
        ? undefined
        : "This backend is running on " +
          process.platform +
          ". macOS native packaging (Omni Dev.app / .pkg) requires macOS tooling and cannot be produced or verified on this host.",
    };
    res.json(info);
  });

  app.get("/api/system/audit", (req, res) => {
    res.json(recentAudit(Number(req.query.limit ?? 200)));
  });

  app.get("/api/system/settings", (_req, res) => {
    const keys = [
      "autoApprove",
      "objectives",
      "userInstructions",
      "knownBugs",
      "testResults",
      "constraints",
      "manusFindings",
    ];
    const out: Record<string, string> = {};
    for (const key of keys) {
      const value = getSetting(key);
      if (value !== null) out[key] = value;
    }
    out.credentialStorage = credentialStorageKind();
    res.json(out);
  });

  app.put("/api/system/settings", (req, res) => {
    const { key, value } = req.body ?? {};
    if (typeof key !== "string") throw new HttpError(400, "key is required");
    setSetting(key, typeof value === "string" ? value : JSON.stringify(value));
    audit({ actor: "user", action: "settings.update", target: key, outcome: "allowed" });
    res.json({ ok: true });
  });

  /* ---------------------------------------------------------------- */
  /* Projects                                                          */
  /* ---------------------------------------------------------------- */

  app.get("/api/projects", (_req, res) => res.json(listProjects()));

  app.post("/api/projects", async (req, res) => {
    const { name, description, template, preferredProvider } = req.body ?? {};
    if (typeof name !== "string" || !name.trim()) throw new HttpError(400, "name is required");
    const project = await createProject({
      name,
      description,
      template: template as ProjectTemplate | undefined,
      preferredProvider,
    });
    res.status(201).json(project);
  });

  /** "Start with an idea": create a project and ask the Lead Architect to plan it. */
  app.post("/api/projects/from-idea", async (req, res) => {
    const { idea, name, template } = req.body ?? {};
    if (typeof idea !== "string" || !idea.trim()) throw new HttpError(400, "idea is required");

    const derivedName = (typeof name === "string" && name.trim()) || idea.trim().split(/[\n.]/)[0].slice(0, 48);
    const project = await createProject({
      name: derivedName,
      description: idea.trim(),
      template: (template as ProjectTemplate | undefined) ?? "empty",
    });

    setSetting("objectives", idea.trim());

    let tasks: AgentTask[] = [];
    try {
      const plan = await planProject({ projectId: project.id, idea: idea.trim() });
      tasks = plan.tasks;
    } catch (err) {
      // The project exists; surface the planning failure rather than hiding it.
      audit({
        actor: "omni-flow",
        action: "flow.plan",
        target: project.id,
        outcome: "error",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
    res.status(201).json({ project, tasks });
  });

  app.post("/api/projects/open", async (req, res) => {
    const { rootPath, name, description } = req.body ?? {};
    if (typeof rootPath !== "string") throw new HttpError(400, "rootPath is required");
    res.status(201).json(await openExistingProject({ rootPath, name, description }));
  });

  app.get("/api/projects/:id", (req, res) => res.json(requireProject(req.params.id)));

  app.patch("/api/projects/:id", (req, res) => {
    const project = requireProject(req.params.id);
    const { name, description, preferredProvider, autoHandoff } = req.body ?? {};
    const updated = {
      ...project,
      name: typeof name === "string" && name.trim() ? name : project.name,
      description: typeof description === "string" ? description : project.description,
      preferredProvider: isProviderId(preferredProvider) ? preferredProvider : project.preferredProvider,
      autoHandoff: typeof autoHandoff === "boolean" ? autoHandoff : project.autoHandoff,
      updatedAt: new Date().toISOString(),
    };
    res.json(upsertProject(updated));
  });

  app.delete("/api/projects/:id", (req, res) => {
    const project = requireProject(req.params.id);
    // Metadata is removed; the files on disk are deliberately left untouched.
    deleteProject(project.id);
    audit({ actor: "user", action: "project.remove", target: project.rootPath, outcome: "allowed" });
    res.json({ ok: true, filesPreserved: true });
  });

  /* ---------------------------------------------------------------- */
  /* Files                                                             */
  /* ---------------------------------------------------------------- */

  app.get("/api/projects/:id/tree", async (req, res) => {
    const project = requireProject(req.params.id);
    res.json({ nodes: await buildTree(project.rootPath) });
  });

  app.get("/api/projects/:id/file", async (req, res) => {
    const project = requireProject(req.params.id);
    const rel = String(req.query.path ?? "");
    if (!rel) throw new HttpError(400, "path is required");
    res.json(await readFile(project.rootPath, rel));
  });

  app.put("/api/projects/:id/file", async (req, res) => {
    const project = requireProject(req.params.id);
    const { path: relPath, content, create, actor } = req.body ?? {};
    if (typeof relPath !== "string") throw new HttpError(400, "path is required");
    if (typeof content !== "string") throw new HttpError(400, "content is required");

    let previous: string | null = null;
    try {
      previous = (await readFile(project.rootPath, relPath)).content;
    } catch {
      previous = null;
    }

    const gateResult = gate({
      actor: actor === "agent" ? "agent" : "user",
      kind: previous === null ? "file_create" : "file_write",
      title: `${previous === null ? "Create" : "Modify"} ${relPath}`,
      what: `${previous === null ? "Create" : "Overwrite"} the file ${relPath} in project ${project.name}.`,
      why: "A file change was proposed for this project.",
      affected: [relPath],
      projectId: project.id,
      payload: { projectId: project.id, path: relPath, content, create },
    });
    if (gateResult) {
      res.status(202).json({ approval: gateResult });
      return;
    }

    const result: FileWriteResult = await writeFile(project.rootPath, relPath, content, {
      create: create !== false,
    });
    res.json(result);
  });

  app.post("/api/projects/:id/file/rename", async (req, res) => {
    const project = requireProject(req.params.id);
    const { from, to } = req.body ?? {};
    res.json(await renameEntry(project.rootPath, String(from), String(to)));
  });

  app.post("/api/projects/:id/file/delete", async (req, res) => {
    const project = requireProject(req.params.id);
    const { path: relPath, actor } = req.body ?? {};
    const gateResult = gate({
      actor: actor === "agent" ? "agent" : "user",
      kind: "file_delete",
      title: `Delete ${relPath}`,
      what: `Permanently delete ${relPath} from project ${project.name}.`,
      why: "A deletion was requested.",
      affected: [relPath],
      projectId: project.id,
      payload: { projectId: project.id, path: relPath },
    });
    if (gateResult) {
      res.status(202).json({ approval: gateResult });
      return;
    }
    res.json(await deleteEntry(project.rootPath, String(relPath)));
  });

  app.post("/api/projects/:id/folder", async (req, res) => {
    const project = requireProject(req.params.id);
    res.status(201).json(await makeDirectory(project.rootPath, String(req.body?.path)));
  });

  app.get("/api/projects/:id/search", async (req, res) => {
    const project = requireProject(req.params.id);
    const query = String(req.query.q ?? "");
    if (!query) throw new HttpError(400, "q is required");
    res.json(
      await searchProject(project.rootPath, query, { regex: req.query.regex === "true" }),
    );
  });

  /* ---------------------------------------------------------------- */
  /* Checkpoints                                                       */
  /* ---------------------------------------------------------------- */

  app.get("/api/projects/:id/checkpoints", (req, res) => {
    const project = requireProject(req.params.id);
    res.json(listCheckpoints(project.id));
  });

  app.post("/api/projects/:id/checkpoints", async (req, res) => {
    const project = requireProject(req.params.id);
    const label = String(req.body?.label ?? `Checkpoint ${new Date().toLocaleString()}`);
    res.status(201).json(await createCheckpoint(project.rootPath, project.id, label, "user"));
  });

  app.post("/api/projects/:id/checkpoints/:checkpointId/restore", async (req, res) => {
    const project = requireProject(req.params.id);
    res.json(await restoreCheckpoint(project.rootPath, req.params.checkpointId));
  });

  /* ---------------------------------------------------------------- */
  /* Git                                                               */
  /* ---------------------------------------------------------------- */

  app.get("/api/projects/:id/git/status", async (req, res) => {
    const project = requireProject(req.params.id);
    res.json(await gitStatus(project.rootPath));
  });

  app.get("/api/projects/:id/git/diff", async (req, res) => {
    const project = requireProject(req.params.id);
    res.json({ diff: await gitDiff(project.rootPath) });
  });

  app.post("/api/projects/:id/git/init", async (req, res) => {
    const project = requireProject(req.params.id);
    res.json(await gitInit(project.rootPath));
  });

  app.post("/api/projects/:id/git/commit", async (req, res) => {
    const project = requireProject(req.params.id);
    const message = String(req.body?.message ?? "").trim();
    if (!message) throw new HttpError(400, "message is required");

    const gateResult = gate({
      actor: req.body?.actor === "agent" ? "agent" : "user",
      kind: "git",
      title: "Commit changes",
      what: `Stage all changes and commit them with the message "${message}".`,
      why: "Committing records the current state of the project.",
      affected: [project.rootPath],
      projectId: project.id,
      payload: { projectId: project.id, message },
    });
    if (gateResult) {
      res.status(202).json({ approval: gateResult });
      return;
    }

    await gitAdd(project.rootPath, ["."]);
    res.json(await gitCommit(project.rootPath, message));
  });

  /* ---------------------------------------------------------------- */
  /* Terminal                                                          */
  /* ---------------------------------------------------------------- */

  app.get("/api/terminal/commands", (_req, res) => res.json(listAllowedCommands()));

  app.post("/api/projects/:id/exec", async (req, res) => {
    const project = requireProject(req.params.id);
    const command = String(req.body?.command ?? "").trim();
    if (!command) throw new HttpError(400, "command is required");

    const blocked = isBlockedCommand(command);
    const gateResult = gate({
      actor: req.body?.actor === "agent" ? "agent" : "user",
      kind: /^(npm|pnpm|yarn|pip3?|brew)\s+(i|install|add)\b/.test(command) ? "dependency_install" : "command",
      title: "Run command",
      what: `Execute the shell command: ${command}`,
      why: "A command was requested inside the project directory.",
      affected: [project.rootPath],
      command,
      projectId: project.id,
      payload: { projectId: project.id, command },
    });

    // A command that is hard-blocked by policy never becomes an approval prompt.
    if (blocked.blocked) {
      const result: CommandResult = {
        id: crypto.randomUUID(),
        command,
        cwd: project.rootPath,
        exitCode: null,
        stdout: "",
        stderr: blocked.reason,
        startedAt: new Date().toISOString(),
        finishedAt: new Date().toISOString(),
        durationMs: 0,
        timedOut: false,
        blocked: true,
      };
      audit({ actor: "user", action: "terminal.blocked", target: command, outcome: "denied", detail: blocked.reason });
      res.status(403).json(result);
      return;
    }

    if (gateResult) {
      res.status(202).json({ approval: gateResult });
      return;
    }

    res.json(await execCommand(command, { cwd: project.rootPath, actor: req.body?.actor ?? "user" }));
  });

  /* ---------------------------------------------------------------- */
  /* Providers                                                         */
  /* ---------------------------------------------------------------- */

  app.get("/api/providers", (_req, res) => res.json(describeProviders()));

  app.get("/api/providers/status", async (_req, res) => res.json(await listProviderStatuses()));

  app.get("/api/providers/config", (_req, res) =>
    res.json(describeProviders().map((p) => getAdapter(p.id).configView())),
  );

  app.put("/api/providers/:pid/config", (req, res) => {
    const pid = req.params.pid;
    if (!isProviderId(pid)) throw new HttpError(404, `Unknown provider ${pid}`);
    const { apiKey, baseUrl, defaultModel, extra } = req.body ?? {};
    getAdapter(pid).configure({ apiKey, baseUrl, defaultModel, extra });
    audit({ actor: "user", action: "provider.configure", target: pid, outcome: "allowed" });
    res.json(getAdapter(pid).configView());
  });

  app.delete("/api/providers/:pid/config", (req, res) => {
    const pid = req.params.pid;
    if (!isProviderId(pid)) throw new HttpError(404, `Unknown provider ${pid}`);
    getAdapter(pid).clear();
    audit({ actor: "user", action: "provider.clear", target: pid, outcome: "allowed" });
    res.json({ ok: true });
  });

  app.post("/api/providers/:pid/test", async (req, res) => {
    const pid = req.params.pid;
    if (!isProviderId(pid)) throw new HttpError(404, `Unknown provider ${pid}`);
    res.json(await getProviderStatus(pid, { force: true }));
  });

  app.post("/api/providers/:pid/chat", async (req, res) => {
    const pid = req.params.pid;
    if (!isProviderId(pid)) throw new HttpError(404, `Unknown provider ${pid}`);
    const { messages, model, temperature, maxTokens } = req.body ?? {};
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new HttpError(400, "messages is required");
    }
    res.json(await getAdapter(pid).complete({ messages, model, temperature, maxTokens }));
  });

  /* ---------------------------------------------------------------- */
  /* Agents and Omni Flow                                              */
  /* ---------------------------------------------------------------- */

  app.get("/api/agents/roles", (_req, res) => res.json(describeRoles()));

  app.get("/api/projects/:id/tasks", (req, res) => {
    const project = requireProject(req.params.id);
    res.json(listTasks(project.id));
  });

  app.post("/api/projects/:id/tasks", (req, res) => {
    const project = requireProject(req.params.id);
    const { title, description, type, dependsOn, assignedAgent, preferredProvider } = req.body ?? {};
    if (typeof title !== "string" || !title.trim()) throw new HttpError(400, "title is required");
    res.status(201).json(
      createTask({
        projectId: project.id,
        title,
        description: typeof description === "string" ? description : "",
        type,
        dependsOn,
        assignedAgent,
        preferredProvider: isProviderId(preferredProvider) ? preferredProvider : undefined,
      }),
    );
  });

  app.get("/api/projects/:id/tasks/ready", (req, res) => {
    const project = requireProject(req.params.id);
    res.json(nextReadyTasks(project.id));
  });

  app.post("/api/projects/:id/tasks/:taskId/run", async (req, res) => {
    const project = requireProject(req.params.id);
    const task = getTask(req.params.taskId);
    if (!task || task.projectId !== project.id) throw new HttpError(404, "No such task");
    res.json(
      await executeTaskWithHandoff({
        projectId: project.id,
        taskId: task.id,
        autoHandoff: typeof req.body?.autoHandoff === "boolean" ? req.body.autoHandoff : project.autoHandoff,
      }),
    );
  });

  app.post("/api/projects/:id/flow/plan", async (req, res) => {
    const project = requireProject(req.params.id);
    const idea = String(req.body?.idea ?? project.description ?? "").trim();
    if (!idea) throw new HttpError(400, "idea is required");
    const plan = await planProject({ projectId: project.id, idea });
    res.json({ tasks: plan.tasks, summary: plan.contextSummary });
  });

  app.post("/api/projects/:id/flow/run", async (req, res) => {
    const project = requireProject(req.params.id);
    const outcomes = await runProject({
      projectId: project.id,
      taskIds: req.body?.taskIds,
      autoHandoff:
        typeof req.body?.autoHandoff === "boolean" ? req.body.autoHandoff : project.autoHandoff,
    });
    res.json({ outcomes });
  });

  app.get("/api/projects/:id/handoffs", (req, res) => {
    const project = requireProject(req.params.id);
    res.json(listHandoffs(project.id));
  });

  app.get("/api/projects/:id/activities", (req, res) => {
    const project = requireProject(req.params.id);
    res.json(listActivities(project.id, Number(req.query.limit ?? 200)));
  });

  app.get("/api/projects/:id/context", async (req, res) => {
    const project = requireProject(req.params.id);
    const tasks = listTasks(project.id);
    const current = tasks.find((t) => t.status === "running") ?? tasks.find((t) => t.status !== "completed");
    if (!current) throw new HttpError(409, "This project has no task to build context for");
    res.json(await buildContextPackage({ projectId: project.id, currentTaskId: current.id }));
  });

  /** Preview which provider the engine would pick, without calling anyone. */
  app.get("/api/projects/:id/selection-preview", async (req, res) => {
    const project = requireProject(req.params.id);
    const task = req.query.taskId ? getTask(String(req.query.taskId)) : null;
    const { rankProviders } = await import("./agents/selection.ts");
    const { buildContextPackage: build } = await import("./agents/context.ts");
    const pkg = task
      ? await build({ projectId: project.id, currentTaskId: task.id })
      : null;
    res.json(
      rankProviders({
        taskType: task?.type ?? "coding",
        requiredContextTokens: pkg?.estimatedTokens ?? 8000,
        statuses: await listProviderStatuses(),
        userPreferences: { preferredOrder: project.preferredProvider ? [project.preferredProvider] : [] },
      }),
    );
  });

  /* ---------------------------------------------------------------- */
  /* Approvals                                                         */
  /* ---------------------------------------------------------------- */

  app.get("/api/approvals", (req, res) => {
    const status = req.query.status as ApprovalRequest["status"] | undefined;
    res.json(listApprovals(status));
  });

  app.get("/api/approvals/:id", (req, res) => {
    const approval = getApproval(req.params.id);
    if (!approval) throw new HttpError(404, "No such approval");
    res.json(approval);
  });

  app.post("/api/approvals/:id/decide", async (req, res) => {
    const { decision, note } = req.body ?? {};
    if (!["approved", "rejected", "changes_requested"].includes(decision)) {
      throw new HttpError(400, "decision must be approved, rejected or changes_requested");
    }
    const approval = getApproval(req.params.id);
    if (!approval) throw new HttpError(404, "No such approval");
    if (approval.status !== "pending") throw new HttpError(409, `Approval already ${approval.status}`);

    const decided = decideApproval(approval.id, decision, note);

    if (decision === "approved") {
      try {
        const outcome = await applyApprovedChange(decided);
        audit({ actor: "user", action: "approval.executed", target: approval.id, outcome: "allowed", detail: outcome });
        res.json({ ...decided, executed: true, outcome });
        return;
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        audit({ actor: "user", action: "approval.executed", target: approval.id, outcome: "error", detail });
        res.status(500).json({ ...decided, executed: false, outcome: detail, error: detail });
        return;
      }
    }
    res.json({ ...decided, executed: false });
  });

  /* ---------------------------------------------------------------- */
  /* Manus                                                             */
  /* ---------------------------------------------------------------- */

  app.post("/api/manus/tasks", async (req, res) => {
    const { prompt, projectId, taskId } = req.body ?? {};
    if (typeof prompt !== "string" || !prompt.trim()) throw new HttpError(400, "prompt is required");
    res.status(201).json(await delegateToManus({ prompt, projectId, taskId }));
  });

  app.get("/api/manus/tasks", async (req, res) => {
    if (req.query.projectId) {
      res.json(await listManusTasksForProject(String(req.query.projectId)));
      return;
    }
    res.json(listManusTasks());
  });

  app.post("/api/manus/tasks/:id/refresh", async (req, res) => {
    res.json(await refreshManusTask(req.params.id));
  });

  app.post("/api/manus/tasks/:id/import", async (req, res) => {
    const projectId = String(req.body?.projectId ?? "");
    if (!projectId) throw new HttpError(400, "projectId is required");
    res.json(await importManusResult(req.params.id, projectId));
  });

  /* ---------------------------------------------------------------- */
  /* Error handling                                                    */
  /* ---------------------------------------------------------------- */

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Unknown API endpoint" });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof PathViolationError) {
      audit({ actor: "omni-dev", action: "path.blocked", target: err.attempted, outcome: "denied", detail: err.message });
      res.status(400).json({ error: err.message, code: "PATH_VIOLATION" });
      return;
    }
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    const message = err instanceof Error ? err.message : String(err);
    audit({ actor: "omni-dev", action: "request.error", outcome: "error", detail: message });
    res.status(500).json({ error: message });
  });

  // Ensure the configured workspace root exists before accepting traffic.
  fs.mkdirSync(CONFIG.workspaceRoot, { recursive: true });

  const server = app.listen(CONFIG.port, CONFIG.host, () => {
    audit({ actor: "omni-dev", action: "server.start", target: `${CONFIG.host}:${CONFIG.port}`, outcome: "info" });
    console.log(`Omni Dev backend listening on http://${CONFIG.host}:${CONFIG.port}`);
    console.log(`  workspace root : ${CONFIG.workspaceRoot}`);
    console.log(`  state dir      : ${configPaths().home}`);
    console.log(`  credentials    : ${credentialStorageKind()}`);
  });

  const shutdown = () => {
    audit({ actor: "omni-dev", action: "server.stop", outcome: "info" });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  // A local development server should survive unexpected async faults and keep
  // serving the UI; record them instead of exiting silently.
  process.on("unhandledRejection", (reason) => {
    const message = reason instanceof Error ? reason.message : String(reason);
    audit({ actor: "omni-dev", action: "unhandledRejection", outcome: "error", detail: message });
    console.error("[omni-dev] unhandled rejection:", message);
  });
  process.on("uncaughtException", (err) => {
    audit({ actor: "omni-dev", action: "uncaughtException", outcome: "error", detail: err.message });
    console.error("[omni-dev] uncaught exception:", err.message);
  });
})();

export { app };
export type { ProviderId };
