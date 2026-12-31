import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { configPaths, ensureDirectories } from "./config.ts";
import type {
  AgentActivity,
  AgentTask,
  ApprovalRequest,
  AuditEntry,
  Checkpoint,
  HandoffRecord,
  ManusTask,
  Project,
} from "@shared/types";

/**
 * Local SQLite persistence. Uses the built-in `node:sqlite` driver so the app
 * has no native build step — important because Omni Dev must run on machines
 * that may not have Xcode command line tools installed.
 */

let db: DatabaseSync | null = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  root_path TEXT NOT NULL,
  description TEXT,
  preferred_provider TEXT,
  auto_handoff INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL,
  status TEXT NOT NULL,
  depends_on TEXT NOT NULL DEFAULT '[]',
  assigned_agent TEXT,
  preferred_provider TEXT,
  completed_by TEXT,
  attempts TEXT NOT NULL DEFAULT '[]',
  handoff_count INTEGER NOT NULL DEFAULT 0,
  result TEXT,
  error TEXT,
  file_locks TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS handoffs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  from_provider TEXT,
  to_provider TEXT,
  reason TEXT NOT NULL,
  rationale TEXT NOT NULL DEFAULT '',
  attempted TEXT NOT NULL DEFAULT '[]',
  context_package_version INTEGER NOT NULL DEFAULT 0,
  escalated INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  completed_at TEXT,
  summary TEXT
);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  task_id TEXT,
  role TEXT NOT NULL,
  provider_id TEXT,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  task_id TEXT,
  agent_role TEXT,
  provider_id TEXT,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  what TEXT NOT NULL,
  why TEXT NOT NULL,
  affected TEXT NOT NULL DEFAULT '[]',
  command TEXT,
  diff TEXT,
  risks TEXT NOT NULL DEFAULT '[]',
  reversible INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL,
  requested_at TEXT NOT NULL,
  decided_at TEXT,
  note TEXT,
  payload TEXT
);

CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  outcome TEXT NOT NULL,
  detail TEXT
);

CREATE TABLE IF NOT EXISTS checkpoints (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  label TEXT NOT NULL,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL,
  files TEXT NOT NULL DEFAULT '[]',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  git_ref TEXT
);

CREATE TABLE IF NOT EXISTS manus_tasks (
  id TEXT PRIMARY KEY,
  external_id TEXT NOT NULL,
  project_id TEXT,
  task_id TEXT,
  prompt TEXT NOT NULL,
  status TEXT NOT NULL,
  progress TEXT,
  result TEXT,
  artifacts TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS context_packages (
  project_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (project_id, version)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_handoffs_project ON handoffs(project_id);
CREATE INDEX IF NOT EXISTS idx_activities_project ON activities(project_id);
CREATE INDEX IF NOT EXISTS idx_approvals_status ON approvals(status);
CREATE INDEX IF NOT EXISTS idx_manus_project ON manus_tasks(project_id);
`;

export function getDb(): DatabaseSync {
  if (db) return db;
  ensureDirectories();
  const p = configPaths();
  db = new DatabaseSync(p.db);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  return db;
}

/** Close the handle. Used by tests and by the shutdown path. */
export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}

/** Point the database at an arbitrary path (tests only). */
export function useDatabaseAt(filePath: string): DatabaseSync {
  closeDb();
  fs.mkdirSync(filePath.replace(/\/[^/]+$/, ""), { recursive: true });
  db = new DatabaseSync(filePath);
  db.exec(SCHEMA);
  return db;
}

function j<T>(value: string | null | undefined, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

const s = (v: unknown): string | null => (v === undefined || v === null ? null : String(v));
const b = (v: unknown): number => (v ? 1 : 0);

type Row = Record<string, unknown>;

/* ----------------------------- projects ---------------------------- */

export function upsertProject(p: Project): Project {
  getDb()
    .prepare(
      `INSERT INTO projects (id, name, root_path, description, preferred_provider, auto_handoff, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name=excluded.name, root_path=excluded.root_path, description=excluded.description,
         preferred_provider=excluded.preferred_provider, auto_handoff=excluded.auto_handoff,
         updated_at=excluded.updated_at`,
    )
    .run(
      p.id,
      p.name,
      p.rootPath,
      s(p.description),
      s(p.preferredProvider),
      b(p.autoHandoff),
      p.createdAt,
      p.updatedAt,
    );
  return p;
}

function rowToProject(r: Row): Project {
  return {
    id: String(r.id),
    name: String(r.name),
    rootPath: String(r.root_path),
    description: (r.description as string) ?? undefined,
    preferredProvider: (r.preferred_provider as Project["preferredProvider"]) ?? undefined,
    autoHandoff: Boolean(r.auto_handoff),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function listProjects(): Project[] {
  const rows = getDb().prepare(`SELECT * FROM projects ORDER BY updated_at DESC`).all() as Row[];
  return rows.map(rowToProject);
}

export function getProject(id: string): Project | null {
  const r = getDb().prepare(`SELECT * FROM projects WHERE id = ?`).get(id) as Row | undefined;
  return r ? rowToProject(r) : null;
}

export function deleteProject(id: string): void {
  const d = getDb();
  d.prepare(`DELETE FROM tasks WHERE project_id = ?`).run(id);
  d.prepare(`DELETE FROM handoffs WHERE project_id = ?`).run(id);
  d.prepare(`DELETE FROM activities WHERE project_id = ?`).run(id);
  d.prepare(`DELETE FROM checkpoints WHERE project_id = ?`).run(id);
  d.prepare(`DELETE FROM context_packages WHERE project_id = ?`).run(id);
  d.prepare(`DELETE FROM projects WHERE id = ?`).run(id);
}

/* ------------------------------- tasks ----------------------------- */

export function upsertTask(t: AgentTask): AgentTask {
  getDb()
    .prepare(
      `INSERT INTO tasks (id, project_id, title, description, type, status, depends_on, assigned_agent,
        preferred_provider, completed_by, attempts, handoff_count, result, error, file_locks,
        created_at, updated_at, started_at, finished_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
        title=excluded.title, description=excluded.description, type=excluded.type, status=excluded.status,
        depends_on=excluded.depends_on, assigned_agent=excluded.assigned_agent,
        preferred_provider=excluded.preferred_provider, completed_by=excluded.completed_by,
        attempts=excluded.attempts, handoff_count=excluded.handoff_count, result=excluded.result,
        error=excluded.error, file_locks=excluded.file_locks, updated_at=excluded.updated_at,
        started_at=excluded.started_at, finished_at=excluded.finished_at`,
    )
    .run(
      t.id,
      t.projectId,
      t.title,
      t.description,
      t.type,
      t.status,
      JSON.stringify(t.dependsOn ?? []),
      s(t.assignedAgent),
      s(t.preferredProvider),
      s(t.completedBy),
      JSON.stringify(t.attempts ?? []),
      t.handoffCount ?? 0,
      s(t.result),
      s(t.error),
      JSON.stringify(t.fileLocks ?? []),
      t.createdAt,
      t.updatedAt,
      s(t.startedAt),
      s(t.finishedAt),
    );
  return t;
}

function rowToTask(r: Row): AgentTask {
  return {
    id: String(r.id),
    projectId: String(r.project_id),
    title: String(r.title),
    description: String(r.description ?? ""),
    type: r.type as AgentTask["type"],
    status: r.status as AgentTask["status"],
    dependsOn: j<string[]>(r.depends_on as string, []),
    assignedAgent: (r.assigned_agent as AgentTask["assignedAgent"]) ?? undefined,
    preferredProvider: (r.preferred_provider as AgentTask["preferredProvider"]) ?? undefined,
    completedBy: (r.completed_by as AgentTask["completedBy"]) ?? undefined,
    attempts: j<AgentTask["attempts"]>(r.attempts as string, []),
    handoffCount: Number(r.handoff_count ?? 0),
    result: (r.result as string) ?? undefined,
    error: (r.error as string) ?? undefined,
    fileLocks: j<string[]>(r.file_locks as string, []),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    startedAt: (r.started_at as string) ?? undefined,
    finishedAt: (r.finished_at as string) ?? undefined,
  };
}

export function listTasks(projectId: string): AgentTask[] {
  const rows = getDb()
    .prepare(`SELECT * FROM tasks WHERE project_id = ? ORDER BY created_at ASC`)
    .all(projectId) as Row[];
  return rows.map(rowToTask);
}

export function getTask(id: string): AgentTask | null {
  const r = getDb().prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as Row | undefined;
  return r ? rowToTask(r) : null;
}

export function deleteTask(id: string): void {
  getDb().prepare(`DELETE FROM tasks WHERE id = ?`).run(id);
}

/* ----------------------------- handoffs ---------------------------- */

export function insertHandoff(h: HandoffRecord): HandoffRecord {
  getDb()
    .prepare(
      `INSERT INTO handoffs (id, project_id, task_id, from_provider, to_provider, reason, rationale,
        attempted, context_package_version, escalated, created_at, completed_at, summary)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      h.id,
      h.projectId,
      h.taskId,
      s(h.fromProvider),
      s(h.toProvider),
      h.reason,
      h.rationale,
      JSON.stringify(h.attempted ?? []),
      h.contextPackageVersion,
      b(h.escalated),
      h.createdAt,
      s(h.completedAt),
      s(h.summary),
    );
  return h;
}

function rowToHandoff(r: Row): HandoffRecord {
  return {
    id: String(r.id),
    projectId: String(r.project_id),
    taskId: String(r.task_id),
    fromProvider: (r.from_provider as HandoffRecord["fromProvider"]) ?? undefined,
    toProvider: (r.to_provider as HandoffRecord["toProvider"]) ?? undefined,
    reason: r.reason as HandoffRecord["reason"],
    rationale: String(r.rationale ?? ""),
    attempted: j<HandoffRecord["attempted"]>(r.attempted as string, []),
    contextPackageVersion: Number(r.context_package_version ?? 0),
    escalated: Boolean(r.escalated),
    createdAt: String(r.created_at),
    completedAt: (r.completed_at as string) ?? undefined,
    summary: (r.summary as string) ?? undefined,
  };
}

export function listHandoffs(projectId: string): HandoffRecord[] {
  const rows = getDb()
    .prepare(`SELECT * FROM handoffs WHERE project_id = ? ORDER BY created_at DESC`)
    .all(projectId) as Row[];
  return rows.map(rowToHandoff);
}

/* ---------------------------- activities --------------------------- */

export function insertActivity(a: AgentActivity): AgentActivity {
  getDb()
    .prepare(
      `INSERT INTO activities (id, project_id, task_id, role, provider_id, type, message, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(a.id, a.projectId, s(a.taskId), a.role, s(a.providerId), a.type, a.message, a.at);
  return a;
}

export function listActivities(projectId: string, limit = 200): AgentActivity[] {
  const rows = getDb()
    .prepare(`SELECT * FROM activities WHERE project_id = ? ORDER BY at DESC LIMIT ?`)
    .all(projectId, limit) as Row[];
  return rows.map((r) => ({
    id: String(r.id),
    projectId: String(r.project_id),
    taskId: (r.task_id as string) ?? undefined,
    role: r.role as AgentActivity["role"],
    providerId: (r.provider_id as AgentActivity["providerId"]) ?? undefined,
    type: r.type as AgentActivity["type"],
    message: String(r.message),
    at: String(r.at),
  }));
}

/* ---------------------------- approvals ---------------------------- */

export function insertApproval(a: ApprovalRequest): ApprovalRequest {
  getDb()
    .prepare(
      `INSERT INTO approvals (id, project_id, task_id, agent_role, provider_id, kind, title, what, why,
        affected, command, diff, risks, reversible, status, requested_at, decided_at, note, payload)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      a.id,
      s(a.projectId),
      s(a.taskId),
      s(a.agentRole),
      s(a.providerId),
      a.kind,
      a.title,
      a.what,
      a.why,
      JSON.stringify(a.affected ?? []),
      s(a.command),
      s(a.diff),
      JSON.stringify(a.risks ?? []),
      b(a.reversible),
      a.status,
      a.requestedAt,
      s(a.decidedAt),
      s(a.note),
      a.payload ? JSON.stringify(a.payload) : null,
    );
  return a;
}

function rowToApproval(r: Row): ApprovalRequest {
  return {
    id: String(r.id),
    projectId: (r.project_id as string) ?? undefined,
    taskId: (r.task_id as string) ?? undefined,
    agentRole: (r.agent_role as ApprovalRequest["agentRole"]) ?? undefined,
    providerId: (r.provider_id as ApprovalRequest["providerId"]) ?? undefined,
    kind: r.kind as ApprovalRequest["kind"],
    title: String(r.title),
    what: String(r.what),
    why: String(r.why),
    affected: j<string[]>(r.affected as string, []),
    command: (r.command as string) ?? undefined,
    diff: (r.diff as string) ?? undefined,
    risks: j<string[]>(r.risks as string, []),
    reversible: Boolean(r.reversible),
    status: r.status as ApprovalRequest["status"],
    requestedAt: String(r.requested_at),
    decidedAt: (r.decided_at as string) ?? undefined,
    note: (r.note as string) ?? undefined,
    payload: j<Record<string, unknown> | undefined>(r.payload as string, undefined),
  };
}

export function getApproval(id: string): ApprovalRequest | null {
  const r = getDb().prepare(`SELECT * FROM approvals WHERE id = ?`).get(id) as Row | undefined;
  return r ? rowToApproval(r) : null;
}

export function listApprovals(status?: ApprovalRequest["status"]): ApprovalRequest[] {
  const d = getDb();
  const rows = (
    status
      ? d.prepare(`SELECT * FROM approvals WHERE status = ? ORDER BY requested_at DESC`).all(status)
      : d.prepare(`SELECT * FROM approvals ORDER BY requested_at DESC LIMIT 200`).all()
  ) as Row[];
  return rows.map(rowToApproval);
}

export function updateApprovalStatus(
  id: string,
  status: ApprovalRequest["status"],
  decidedAt: string,
  note?: string,
): void {
  getDb()
    .prepare(`UPDATE approvals SET status = ?, decided_at = ?, note = ? WHERE id = ?`)
    .run(status, decidedAt, s(note), id);
}

/* ------------------------------ audit ------------------------------ */

export function insertAudit(entry: Omit<AuditEntry, "id">): void {
  getDb()
    .prepare(
      `INSERT INTO audit (at, actor, action, target, outcome, detail) VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(entry.at, entry.actor, entry.action, s(entry.target), entry.outcome, s(entry.detail));
}

export function listAudit(limit = 200): AuditEntry[] {
  const rows = getDb().prepare(`SELECT * FROM audit ORDER BY id DESC LIMIT ?`).all(limit) as Row[];
  return rows.map((r) => ({
    id: Number(r.id),
    at: String(r.at),
    actor: String(r.actor),
    action: String(r.action),
    target: (r.target as string) ?? undefined,
    outcome: r.outcome as AuditEntry["outcome"],
    detail: (r.detail as string) ?? undefined,
  }));
}

/* --------------------------- checkpoints --------------------------- */

export function insertCheckpoint(c: Checkpoint): Checkpoint {
  getDb()
    .prepare(
      `INSERT INTO checkpoints (id, project_id, label, created_at, created_by, files, size_bytes, git_ref)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      c.id,
      c.projectId,
      c.label,
      c.createdAt,
      c.createdBy,
      JSON.stringify(c.files ?? []),
      c.sizeBytes ?? 0,
      s(c.gitRef),
    );
  return c;
}

function rowToCheckpoint(r: Row): Checkpoint {
  return {
    id: String(r.id),
    projectId: String(r.project_id),
    label: String(r.label),
    createdAt: String(r.created_at),
    createdBy: String(r.created_by),
    files: j<Checkpoint["files"]>(r.files as string, []),
    sizeBytes: Number(r.size_bytes ?? 0),
    gitRef: (r.git_ref as string) ?? undefined,
  };
}

export function listCheckpoints(projectId: string): Checkpoint[] {
  const rows = getDb()
    .prepare(`SELECT * FROM checkpoints WHERE project_id = ? ORDER BY created_at DESC`)
    .all(projectId) as Row[];
  return rows.map(rowToCheckpoint);
}

export function getCheckpoint(id: string): Checkpoint | null {
  const r = getDb().prepare(`SELECT * FROM checkpoints WHERE id = ?`).get(id) as Row | undefined;
  return r ? rowToCheckpoint(r) : null;
}

/* --------------------------- manus tasks --------------------------- */

export function upsertManusTask(t: ManusTask): ManusTask {
  getDb()
    .prepare(
      `INSERT INTO manus_tasks (id, external_id, project_id, task_id, prompt, status, progress, result,
        artifacts, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
        status=excluded.status, progress=excluded.progress, result=excluded.result,
        artifacts=excluded.artifacts, updated_at=excluded.updated_at`,
    )
    .run(
      t.id,
      t.externalId,
      s(t.projectId),
      s(t.taskId),
      t.prompt,
      t.status,
      s(t.progress),
      s(t.result),
      JSON.stringify(t.artifacts ?? []),
      t.createdAt,
      t.updatedAt,
    );
  return t;
}

function rowToManus(r: Row): ManusTask {
  return {
    id: String(r.id),
    externalId: String(r.external_id),
    projectId: (r.project_id as string) ?? undefined,
    taskId: (r.task_id as string) ?? undefined,
    prompt: String(r.prompt),
    status: r.status as ManusTask["status"],
    progress: (r.progress as string) ?? undefined,
    result: (r.result as string) ?? undefined,
    artifacts: j<ManusTask["artifacts"]>(r.artifacts as string, []),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function listManusTasks(projectId?: string): ManusTask[] {
  const d = getDb();
  const rows = (
    projectId
      ? d.prepare(`SELECT * FROM manus_tasks WHERE project_id = ? ORDER BY created_at DESC`).all(projectId)
      : d.prepare(`SELECT * FROM manus_tasks ORDER BY created_at DESC LIMIT 100`).all()
  ) as Row[];
  return rows.map(rowToManus);
}

export function getManusTask(id: string): ManusTask | null {
  const r = getDb().prepare(`SELECT * FROM manus_tasks WHERE id = ?`).get(id) as Row | undefined;
  return r ? rowToManus(r) : null;
}

/* -------------------------- context packages ----------------------- */

export function saveContextPackage(projectId: string, version: number, payload: unknown): void {
  getDb()
    .prepare(
      `INSERT OR REPLACE INTO context_packages (project_id, version, payload, created_at)
       VALUES (?, ?, ?, ?)`,
    )
    .run(projectId, version, JSON.stringify(payload), new Date().toISOString());
}

export function latestContextVersion(projectId: string): number {
  const r = getDb()
    .prepare(`SELECT MAX(version) AS v FROM context_packages WHERE project_id = ?`)
    .get(projectId) as Row | undefined;
  return Number(r?.v ?? 0);
}

/* ----------------------------- settings ---------------------------- */

export function getSetting(key: string): string | null {
  const r = getDb().prepare(`SELECT value FROM settings WHERE key = ?`).get(key) as Row | undefined;
  return r ? String(r.value) : null;
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`)
    .run(key, value);
}
