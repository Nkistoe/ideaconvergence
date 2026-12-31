/**
 * Omni Dev — typed REST client for the local backend.
 *
 * Every function maps 1:1 to a documented endpoint. Network/transport failures
 * surface as an `ApiError` with `status === 0` so the UI can render an explicit
 * offline state instead of pretending data exists.
 */
import type {
  AgentActivity,
  AgentRole,
  AgentTask,
  ApprovalKind,
  ApprovalRequest,
  ApprovalStatus,
  AuditEntry,
  Capability,
  ChatMessage,
  Checkpoint,
  CommandResult,
  CompletionResult,
  FileNode,
  FileReadResult,
  FileWriteResult,
  GitStatus,
  HandoffRecord,
  ManusTask,
  Project,
  ProjectContextPackage,
  ProviderConfigView,
  ProviderId,
  ProviderMeta,
  ProviderStatus,
  SearchHit,
  SystemInfo,
  TaskType,
} from "@shared/types";

export const API_BASE = (import.meta.env.VITE_API_BASE as string) || "http://127.0.0.1:4317";

const OFFLINE_MESSAGE = "Local backend unreachable — start it with `npm run dev:api`";

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly detail?: string;

  constructor(status: number, message: string, opts: { code?: string; detail?: string } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = opts.code;
    this.detail = opts.detail;
  }

  /** True when the request never reached the backend. */
  get isOffline(): boolean {
    return this.status === 0;
  }
}

/* ------------------------------------------------------------------ */
/* Transport                                                          */
/* ------------------------------------------------------------------ */

interface RequestOptions {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, signal } = options;
  const init: RequestInit = { method, signal };
  if (body !== undefined) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(body);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, OFFLINE_MESSAGE);
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let data: unknown;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const payload = (data ?? {}) as { error?: string; code?: string; detail?: string };
    const message =
      typeof payload === "string" ? payload : payload.error || `Request failed with status ${res.status}`;
    throw new ApiError(res.status, message, { code: payload.code, detail: payload.detail });
  }

  return data as T;
}

function queryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    sp.set(key, String(value));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

/* ------------------------------------------------------------------ */
/* Response shapes not fully pinned by the shared contract            */
/* (kept permissive; verified against the backend at runtime)         */
/* ------------------------------------------------------------------ */

/** `GET /api/providers` may include derived capability tags. */
export type ProviderWithConfig = ProviderMeta & { configured: boolean; capabilityTags?: Capability[] };

/** `GET /api/agents/roles` — role definition shape. */
export interface AgentRoleDefinition {
  role: AgentRole;
  name: string;
  description: string;
  preferredProviders?: ProviderId[];
  capabilities?: Capability[];
}

/** A write may be applied immediately or deferred to the approval engine. */
export type FileWriteResponse = FileWriteResult | { approval: ApprovalRequest };

/** A command may run or be deferred to the approval engine. */
export type ExecResponse = CommandResult | { approval: ApprovalRequest };

export interface PlanResult {
  tasks: AgentTask[];
  summary: string;
}

export interface RunFlowResult {
  outcomes: unknown[];
}

export interface CheckpointRestoreResult {
  restored: number;
  removed: string[];
}

export interface GitActionResult {
  ok: boolean;
  detail: string;
}

export interface DeleteFileResponse {
  approval?: ApprovalRequest;
  path?: string;
}

export interface RenameResult {
  from: string;
  to: string;
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  type?: TaskType;
  assignedAgent?: AgentRole;
  dependsOn?: string[];
  preferredProvider?: ProviderId;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
  preferredProvider?: ProviderId;
  autoHandoff?: boolean;
}

export interface ManusImportResult {
  ok?: boolean;
  imported?: number;
  detail?: string;
  [key: string]: unknown;
}

/** Narrow a write/exec response to the approval branch. */
export function isApproval<T extends object>(value: T | { approval: ApprovalRequest }): value is { approval: ApprovalRequest } {
  return typeof value === "object" && value !== null && "approval" in value;
}

/* ------------------------------------------------------------------ */
/* System                                                             */
/* ------------------------------------------------------------------ */

export function getSystemInfo(signal?: AbortSignal): Promise<SystemInfo> {
  return request<SystemInfo>("/api/system/info", { signal });
}

export function getAuditLog(limit = 200, signal?: AbortSignal): Promise<AuditEntry[]> {
  return request<AuditEntry[]>(`/api/system/audit${queryString({ limit })}`, { signal });
}

export function getSettings(signal?: AbortSignal): Promise<Record<string, string>> {
  return request<Record<string, string>>("/api/system/settings", { signal });
}

export function putSetting(key: string, value: string, signal?: AbortSignal): Promise<Record<string, string> | void> {
  return request("/api/system/settings", { method: "PUT", body: { key, value }, signal });
}

/** Lightweight reachability probe used by the header status pill. */
export function checkHealth(signal?: AbortSignal): Promise<SystemInfo> {
  return getSystemInfo(signal);
}

/* ------------------------------------------------------------------ */
/* Projects                                                           */
/* ------------------------------------------------------------------ */

export function listProjects(signal?: AbortSignal): Promise<Project[]> {
  return request<Project[]>("/api/projects", { signal });
}

export function createProject(
  input: { name: string; description?: string; template?: string; preferredProvider?: ProviderId },
  signal?: AbortSignal,
): Promise<Project> {
  return request<Project>("/api/projects", { method: "POST", body: input, signal });
}

export function createProjectFromIdea(
  input: { idea: string; name?: string; template?: string },
  signal?: AbortSignal,
): Promise<{ project: Project; tasks: AgentTask[] }> {
  return request<{ project: Project; tasks: AgentTask[] }>("/api/projects/from-idea", {
    method: "POST",
    body: input,
    signal,
  });
}

export function getProject(id: string, signal?: AbortSignal): Promise<Project> {
  return request<Project>(`/api/projects/${encodeURIComponent(id)}`, { signal });
}

export function updateProject(id: string, input: UpdateProjectInput, signal?: AbortSignal): Promise<Project> {
  return request<Project>(`/api/projects/${encodeURIComponent(id)}`, { method: "PATCH", body: input, signal });
}

export function deleteProject(id: string, signal?: AbortSignal): Promise<void> {
  return request<void>(`/api/projects/${encodeURIComponent(id)}`, { method: "DELETE", signal });
}

/* ------------------------------------------------------------------ */
/* Files                                                              */
/* ------------------------------------------------------------------ */

export function getTree(id: string, signal?: AbortSignal): Promise<{ nodes: FileNode[] }> {
  return request<{ nodes: FileNode[] }>(`/api/projects/${encodeURIComponent(id)}/tree`, { signal });
}

export function readProjectFile(id: string, path: string, signal?: AbortSignal): Promise<FileReadResult> {
  return request<FileReadResult>(`/api/projects/${encodeURIComponent(id)}/file${queryString({ path })}`, {
    signal,
  });
}

export function writeProjectFile(
  id: string,
  input: { path: string; content: string; create?: boolean },
  signal?: AbortSignal,
): Promise<FileWriteResponse> {
  return request<FileWriteResponse>(`/api/projects/${encodeURIComponent(id)}/file`, {
    method: "PUT",
    body: input,
    signal,
  });
}

export function renameProjectFile(
  id: string,
  input: { from: string; to: string },
  signal?: AbortSignal,
): Promise<RenameResult> {
  return request<RenameResult>(`/api/projects/${encodeURIComponent(id)}/file/rename`, {
    method: "POST",
    body: input,
    signal,
  });
}

export function deleteProjectFile(
  id: string,
  path: string,
  signal?: AbortSignal,
): Promise<DeleteFileResponse> {
  return request<DeleteFileResponse>(`/api/projects/${encodeURIComponent(id)}/file/delete`, {
    method: "POST",
    body: { path },
    signal,
  });
}

export function createProjectFolder(
  id: string,
  path: string,
  signal?: AbortSignal,
): Promise<{ path: string }> {
  return request<{ path: string }>(`/api/projects/${encodeURIComponent(id)}/folder`, {
    method: "POST",
    body: { path },
    signal,
  });
}

export function searchProjectFiles(
  id: string,
  params: { q: string; regex?: boolean },
  signal?: AbortSignal,
): Promise<SearchHit[]> {
  return request<SearchHit[]>(
    `/api/projects/${encodeURIComponent(id)}/search${queryString({ q: params.q, regex: params.regex })}`,
    { signal },
  );
}

/* ------------------------------------------------------------------ */
/* Checkpoints                                                        */
/* ------------------------------------------------------------------ */

export function listCheckpoints(id: string, signal?: AbortSignal): Promise<Checkpoint[]> {
  return request<Checkpoint[]>(`/api/projects/${encodeURIComponent(id)}/checkpoints`, { signal });
}

export function createCheckpoint(id: string, label: string, signal?: AbortSignal): Promise<Checkpoint> {
  return request<Checkpoint>(`/api/projects/${encodeURIComponent(id)}/checkpoints`, {
    method: "POST",
    body: { label },
    signal,
  });
}

export function restoreCheckpoint(
  id: string,
  checkpointId: string,
  signal?: AbortSignal,
): Promise<CheckpointRestoreResult> {
  return request<CheckpointRestoreResult>(
    `/api/projects/${encodeURIComponent(id)}/checkpoints/${encodeURIComponent(checkpointId)}/restore`,
    { method: "POST", signal },
  );
}

/* ------------------------------------------------------------------ */
/* Git                                                                */
/* ------------------------------------------------------------------ */

export function getGitStatus(id: string, signal?: AbortSignal): Promise<GitStatus> {
  return request<GitStatus>(`/api/projects/${encodeURIComponent(id)}/git/status`, { signal });
}

export function getGitDiff(id: string, signal?: AbortSignal): Promise<{ diff: string }> {
  return request<{ diff: string }>(`/api/projects/${encodeURIComponent(id)}/git/diff`, { signal });
}

export function gitInit(id: string, signal?: AbortSignal): Promise<GitActionResult> {
  return request<GitActionResult>(`/api/projects/${encodeURIComponent(id)}/git/init`, {
    method: "POST",
    signal,
  });
}

export function gitCommit(id: string, message: string, signal?: AbortSignal): Promise<GitActionResult> {
  return request<GitActionResult>(`/api/projects/${encodeURIComponent(id)}/git/commit`, {
    method: "POST",
    body: { message },
    signal,
  });
}

/* ------------------------------------------------------------------ */
/* Terminal                                                           */
/* ------------------------------------------------------------------ */

export function execCommand(id: string, command: string, signal?: AbortSignal): Promise<ExecResponse> {
  return request<ExecResponse>(`/api/projects/${encodeURIComponent(id)}/exec`, {
    method: "POST",
    body: { command },
    signal,
  });
}

/* ------------------------------------------------------------------ */
/* Providers                                                          */
/* ------------------------------------------------------------------ */

export function listProviders(signal?: AbortSignal): Promise<ProviderWithConfig[]> {
  return request<ProviderWithConfig[]>("/api/providers", { signal });
}

export function listProviderStatuses(signal?: AbortSignal): Promise<ProviderStatus[]> {
  return request<ProviderStatus[]>("/api/providers/status", { signal });
}

export function getProviderConfigs(signal?: AbortSignal): Promise<ProviderConfigView[]> {
  return request<ProviderConfigView[]>("/api/providers/config", { signal });
}

export function putProviderConfig(
  pid: ProviderId,
  input: { apiKey?: string; baseUrl?: string; defaultModel?: string },
  signal?: AbortSignal,
): Promise<ProviderConfigView> {
  return request<ProviderConfigView>(`/api/providers/${encodeURIComponent(pid)}/config`, {
    method: "PUT",
    body: input,
    signal,
  });
}

export function deleteProviderConfig(pid: ProviderId, signal?: AbortSignal): Promise<void> {
  return request<void>(`/api/providers/${encodeURIComponent(pid)}/config`, { method: "DELETE", signal });
}

export function testProvider(pid: ProviderId, signal?: AbortSignal): Promise<ProviderStatus> {
  return request<ProviderStatus>(`/api/providers/${encodeURIComponent(pid)}/test`, { method: "POST", signal });
}

export function chatWithProvider(
  pid: ProviderId,
  input: { messages: ChatMessage[]; model?: string },
  signal?: AbortSignal,
): Promise<CompletionResult> {
  return request<CompletionResult>(`/api/providers/${encodeURIComponent(pid)}/chat`, {
    method: "POST",
    body: input,
    signal,
  });
}

/* ------------------------------------------------------------------ */
/* Agents / Omni Flow                                                 */
/* ------------------------------------------------------------------ */

export function listAgentRoles(signal?: AbortSignal): Promise<AgentRoleDefinition[]> {
  return request<AgentRoleDefinition[]>("/api/agents/roles", { signal });
}

export function listTasks(id: string, signal?: AbortSignal): Promise<AgentTask[]> {
  return request<AgentTask[]>(`/api/projects/${encodeURIComponent(id)}/tasks`, { signal });
}

export function createTask(id: string, input: CreateTaskInput, signal?: AbortSignal): Promise<AgentTask> {
  return request<AgentTask>(`/api/projects/${encodeURIComponent(id)}/tasks`, {
    method: "POST",
    body: input,
    signal,
  });
}

export function planFlow(id: string, idea: string, signal?: AbortSignal): Promise<PlanResult> {
  return request<PlanResult>(`/api/projects/${encodeURIComponent(id)}/flow/plan`, {
    method: "POST",
    body: { idea },
    signal,
  });
}

export function runFlow(
  id: string,
  input: { taskIds?: string[]; autoHandoff?: boolean },
  signal?: AbortSignal,
): Promise<RunFlowResult> {
  return request<RunFlowResult>(`/api/projects/${encodeURIComponent(id)}/flow/run`, {
    method: "POST",
    body: input,
    signal,
  });
}

export function listHandoffs(id: string, signal?: AbortSignal): Promise<HandoffRecord[]> {
  return request<HandoffRecord[]>(`/api/projects/${encodeURIComponent(id)}/handoffs`, { signal });
}

export function listActivities(id: string, signal?: AbortSignal): Promise<AgentActivity[]> {
  return request<AgentActivity[]>(`/api/projects/${encodeURIComponent(id)}/activities`, { signal });
}

export function getProjectContext(id: string, signal?: AbortSignal): Promise<ProjectContextPackage> {
  return request<ProjectContextPackage>(`/api/projects/${encodeURIComponent(id)}/context`, { signal });
}

/* ------------------------------------------------------------------ */
/* Approvals                                                          */
/* ------------------------------------------------------------------ */

export function listApprovals(
  status?: ApprovalStatus,
  signal?: AbortSignal,
): Promise<ApprovalRequest[]> {
  return request<ApprovalRequest[]>(`/api/approvals${queryString({ status })}`, { signal });
}

export function getApproval(id: string, signal?: AbortSignal): Promise<ApprovalRequest> {
  return request<ApprovalRequest>(`/api/approvals/${encodeURIComponent(id)}`, { signal });
}

export function decideApproval(
  id: string,
  decision: "approved" | "rejected" | "changes_requested",
  note?: string,
  signal?: AbortSignal,
): Promise<ApprovalRequest> {
  return request<ApprovalRequest>(`/api/approvals/${encodeURIComponent(id)}/decide`, {
    method: "POST",
    body: { decision, note },
    signal,
  });
}

/* ------------------------------------------------------------------ */
/* Manus                                                              */
/* ------------------------------------------------------------------ */

export function createManusTask(
  input: { prompt: string; projectId?: string; taskId?: string },
  signal?: AbortSignal,
): Promise<ManusTask> {
  return request<ManusTask>("/api/manus/tasks", { method: "POST", body: input, signal });
}

export function listManusTasks(projectId?: string, signal?: AbortSignal): Promise<ManusTask[]> {
  return request<ManusTask[]>(`/api/manus/tasks${queryString({ projectId })}`, { signal });
}

export function refreshManusTask(id: string, signal?: AbortSignal): Promise<ManusTask> {
  return request<ManusTask>(`/api/manus/tasks/${encodeURIComponent(id)}/refresh`, { method: "POST", signal });
}

export function importManusTask(id: string, projectId: string, signal?: AbortSignal): Promise<ManusImportResult> {
  return request<ManusImportResult>(`/api/manus/tasks/${encodeURIComponent(id)}/import`, {
    method: "POST",
    body: { projectId },
    signal,
  });
}

/* ------------------------------------------------------------------ */
/* Polling helpers                                                    */
/* ------------------------------------------------------------------ */

export interface PollOptions {
  intervalMs?: number;
  /** Fetch immediately on start (default: true). */
  immediate?: boolean;
}

/**
 * Run `fetcher` on an interval until `stop()` is called or the signal aborts.
 * Errors are forwarded to `onError` and do not halt the loop.
 */
export function poll<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  onData: (data: T) => void,
  onError: (error: unknown) => void,
  options: PollOptions = {},
): () => void {
  const intervalMs = options.intervalMs ?? 15_000;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const tick = async () => {
    if (controller.signal.aborted) return;
    try {
      const data = await fetcher(controller.signal);
      if (!controller.signal.aborted) onData(data);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) onError(err);
    }
    if (!controller.signal.aborted) timer = setTimeout(tick, intervalMs);
  };

  if (options.immediate !== false) void tick();
  else timer = setTimeout(tick, intervalMs);

  return () => {
    controller.abort();
    if (timer) clearTimeout(timer);
  };
}

/** Poll `/api/system/info` to keep a reachability indicator up to date. */
export function pollHealth(
  onData: (info: SystemInfo) => void,
  onError: (error: unknown) => void,
  intervalMs = 15_000,
): () => void {
  return poll(checkHealth, onData, onError, { intervalMs, immediate: true });
}

export type { ApprovalKind, ApprovalStatus };
