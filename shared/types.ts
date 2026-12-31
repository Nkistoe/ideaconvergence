/**
 * Omni Dev — canonical domain contract.
 *
 * This file is the single source of truth shared by the local backend and the
 * web frontend. Both sides import it, so a change here is a breaking change for
 * the REST surface unless it is additive.
 */

/* ------------------------------------------------------------------ */
/* Providers                                                          */
/* ------------------------------------------------------------------ */

export type ProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "xai"
  | "moonshot"
  | "qwen"
  | "zai"
  | "manus";

/** What a model is actually good at. Used by the provider-selection scorer. */
export type Capability =
  | "reasoning"
  | "coding"
  | "research"
  | "debugging"
  | "testing"
  | "documentation"
  | "vision"
  | "long-context"
  | "agentic";

export interface ModelInfo {
  id: string;
  label: string;
  contextWindow: number;
  maxOutputTokens?: number;
  capabilities: Capability[];
  /** USD per million tokens, when the vendor publishes pricing. */
  costPerMTokIn?: number;
  costPerMTokOut?: number;
  deprecated?: boolean;
}

export interface ProviderMeta {
  id: ProviderId;
  name: string;
  vendor: string;
  /** `chat` = stateless completion API, `agent` = externally executed task API. */
  kind: "chat" | "agent";
  /** Official API base URL, or null when the vendor has no public chat API. */
  defaultBaseUrl: string | null;
  docsUrl: string;
  /** How the user is expected to authenticate. */
  authModes: Array<"apiKey" | "oauth" | "none">;
  /** True when the vendor offers no officially supported programmatic API. */
  officialApiUnavailable?: boolean;
  officialApiNote?: string;
  models: ModelInfo[];
  supports: {
    streaming: boolean;
    tools: boolean;
    vision: boolean;
    jsonMode: boolean;
    webSearch: boolean;
    usageReporting: boolean;
  };
}

export type ProviderHealth =
  | "healthy"
  | "degraded"
  | "rate_limited"
  | "quota_exceeded"
  | "auth_failed"
  | "timeout"
  | "outage"
  | "unconfigured";

export interface UsageInfo {
  requests?: number;
  tokensIn?: number;
  tokensOut?: number;
  costUsd?: number;
  quotaRemainingPct?: number;
  periodStart?: string;
  note?: string;
}

export interface ProviderStatus {
  id: ProviderId;
  configured: boolean;
  health: ProviderHealth;
  detail?: string;
  /** Milliseconds until the provider is expected to accept traffic again. */
  retryAfterMs?: number;
  checkedAt: string;
  latencyMs?: number;
  usage?: UsageInfo;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  name?: string;
}

export interface CompletionRequest {
  model?: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  /** Ask the provider for strict JSON output where supported. */
  json?: boolean;
}

export interface CompletionUsage {
  in: number;
  out: number;
}

export interface CompletionResult {
  providerId: ProviderId;
  model: string;
  text: string;
  usage?: CompletionUsage;
  finishReason?: string;
}

/** Normalised failure signal produced by every adapter. */
export type ProviderFailureKind = Exclude<ProviderHealth, "healthy" | "degraded">;

export class ProviderError extends Error {
  readonly providerId: ProviderId;
  readonly kind: ProviderFailureKind;
  readonly retryAfterMs?: number;
  readonly statusCode?: number;

  constructor(
    providerId: ProviderId,
    kind: ProviderFailureKind,
    message: string,
    opts: { retryAfterMs?: number; statusCode?: number } = {},
  ) {
    super(message);
    this.name = "ProviderError";
    this.providerId = providerId;
    this.kind = kind;
    this.retryAfterMs = opts.retryAfterMs;
    this.statusCode = opts.statusCode;
  }
}

/** Credentials are never returned to the frontend; only this masked shape is. */
export interface ProviderConfigView {
  id: ProviderId;
  configured: boolean;
  /** e.g. `sk-…4f2a` — never the full secret. */
  maskedKey?: string;
  baseUrl?: string;
  defaultModel?: string;
  /** True when the secret is held in the macOS Keychain rather than a file. */
  inKeychain: boolean;
}

/* ------------------------------------------------------------------ */
/* Projects, filesystem, checkpoints                                  */
/* ------------------------------------------------------------------ */

export interface Project {
  id: string;
  name: string;
  /** Absolute path on disk. Validated to live inside the workspace root. */
  rootPath: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  /** Provider the Lead Architect prefers for this project. */
  preferredProvider?: ProviderId;
  autoHandoff: boolean;
}

export interface FileNode {
  name: string;
  /** Path relative to the project root, POSIX separators. */
  path: string;
  type: "file" | "directory";
  size?: number;
  children?: FileNode[];
}

export interface FileReadResult {
  path: string;
  content: string;
  encoding: "utf8" | "binary";
  size: number;
  truncated: boolean;
  hash: string;
}

export interface FileWriteResult {
  path: string;
  hash: string;
  bytes: number;
  /** Unified diff against the previous content, when the file existed. */
  diff?: string;
  created: boolean;
}

export interface Checkpoint {
  id: string;
  projectId: string;
  label: string;
  createdAt: string;
  createdBy: string;
  files: Array<{ path: string; hash: string }>;
  sizeBytes: number;
  gitRef?: string;
}

export interface SearchHit {
  path: string;
  line: number;
  column: number;
  preview: string;
}

/* ------------------------------------------------------------------ */
/* Git                                                                */
/* ------------------------------------------------------------------ */

export interface GitFileStatus {
  path: string;
  index: string;
  worktree: string;
}

export interface GitStatus {
  available: boolean;
  branch?: string;
  ahead?: number;
  behind?: number;
  files: GitFileStatus[];
  clean: boolean;
  detail?: string;
}

/* ------------------------------------------------------------------ */
/* Agents / Omni Flow                                                 */
/* ------------------------------------------------------------------ */

export type AgentRole =
  | "lead_architect"
  | "developer"
  | "research"
  | "debugging"
  | "testing"
  | "reviewer";

export type TaskType =
  | "architecture"
  | "coding"
  | "research"
  | "debugging"
  | "testing"
  | "documentation"
  | "review";

export type TaskStatus =
  | "pending"
  | "blocked"
  | "ready"
  | "running"
  | "awaiting_approval"
  | "completed"
  | "failed"
  | "cancelled";

export interface AgentTask {
  id: string;
  projectId: string;
  title: string;
  description: string;
  type: TaskType;
  status: TaskStatus;
  /** Task ids that must reach `completed` before this one becomes ready. */
  dependsOn: string[];
  assignedAgent?: AgentRole;
  preferredProvider?: ProviderId;
  /** The provider that actually produced the accepted result. */
  completedBy?: ProviderId;
  /** Providers tried, in order, including failures. */
  attempts: Array<{ providerId: ProviderId; outcome: string; at: string }>;
  handoffCount: number;
  result?: string;
  error?: string;
  /** File versions the task is allowed to touch, used for conflict detection. */
  fileLocks?: string[];
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  finishedAt?: string;
}

export type HandoffReason =
  | "rate_limit"
  | "quota_exceeded"
  | "auth_failed"
  | "timeout"
  | "outage"
  | "unsuitable"
  | "manual"
  | "user_request";

export interface HandoffRecord {
  id: string;
  projectId: string;
  taskId: string;
  fromProvider?: ProviderId;
  toProvider?: ProviderId;
  reason: HandoffReason;
  /** Human-readable justification, surfaced in the handoff timeline. */
  rationale: string;
  attempted: Array<{ providerId: ProviderId; outcome: string; at: string }>;
  contextPackageVersion: number;
  /** True when the engine gave up and escalated to the user. */
  escalated: boolean;
  createdAt: string;
  completedAt?: string;
  summary?: string;
}

/**
 * Structured project context transferred between providers.
 * This is deliberately *not* a copy of the previous chat transcript.
 */
export interface ProjectContextPackage {
  projectId: string;
  projectName: string;
  objectives: string;
  userInstructions: string[];
  architectureDecisions: Array<{ decision: string; rationale: string; at: string }>;
  relevantFiles: Array<{ path: string; content: string; truncated: boolean }>;
  currentTask: {
    id: string;
    title: string;
    description: string;
    type: TaskType;
    acceptanceCriteria: string;
  };
  completedTasks: Array<{ id: string; title: string; summary: string }>;
  outstandingTasks: Array<{ id: string; title: string; type: TaskType }>;
  knownBugs: string[];
  testResults: Array<{ name: string; status: "pass" | "fail"; detail?: string }>;
  constraints: string[];
  previousAgentDecisions: Array<{
    role: AgentRole;
    provider: ProviderId;
    decision: string;
    at: string;
  }>;
  nextAction: string;
  version: number;
  generatedAt: string;
  /** Rough token estimate so the selector can respect context windows. */
  estimatedTokens: number;
}

export interface AgentActivity {
  id: string;
  projectId: string;
  taskId?: string;
  role: AgentRole;
  providerId?: ProviderId;
  type:
    | "task_started"
    | "task_completed"
    | "task_failed"
    | "handoff"
    | "approval_requested"
    | "approval_decided"
    | "checkpoint"
    | "note";
  message: string;
  at: string;
}

/* ------------------------------------------------------------------ */
/* Approvals                                                          */
/* ------------------------------------------------------------------ */

export type ApprovalKind =
  | "file_create"
  | "file_write"
  | "file_delete"
  | "command"
  | "dependency_install"
  | "git"
  | "deploy"
  | "network"
  | "credentials"
  | "paid_usage"
  | "sensitive_path";

export type ApprovalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "changes_requested"
  | "expired";

export interface ApprovalRequest {
  id: string;
  projectId?: string;
  taskId?: string;
  agentRole?: AgentRole;
  providerId?: ProviderId;
  kind: ApprovalKind;
  title: string;
  /** What the agent wants to do. */
  what: string;
  /** Why it wants to do it. */
  why: string;
  /** Files, directories or systems affected. */
  affected: string[];
  /** Exact command to be executed, when applicable. */
  command?: string;
  /** Unified diff of the proposed change, when applicable. */
  diff?: string;
  risks: string[];
  reversible: boolean;
  status: ApprovalStatus;
  requestedAt: string;
  decidedAt?: string;
  note?: string;
  /** Opaque payload returned to the caller once approved. */
  payload?: Record<string, unknown>;
}

export interface AuditEntry {
  id: number;
  at: string;
  actor: string;
  action: string;
  target?: string;
  outcome: "allowed" | "denied" | "info" | "error";
  detail?: string;
}

/* ------------------------------------------------------------------ */
/* Manus                                                              */
/* ------------------------------------------------------------------ */

export type ManusTaskStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "unknown";

export interface ManusTask {
  id: string;
  externalId: string;
  projectId?: string;
  taskId?: string;
  prompt: string;
  status: ManusTaskStatus;
  progress?: string;
  result?: string;
  artifacts: Array<{ name: string; url?: string; content?: string }>;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Terminal                                                           */
/* ------------------------------------------------------------------ */

export interface CommandResult {
  id: string;
  command: string;
  cwd: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  timedOut: boolean;
  /** True when the command was blocked by policy rather than executed. */
  blocked?: boolean;
}

/* ------------------------------------------------------------------ */
/* System                                                             */
/* ------------------------------------------------------------------ */

export interface SystemInfo {
  appVersion: string;
  platform: string;
  platformRelease: string;
  nodeVersion: string;
  isMacOS: boolean;
  keychainAvailable: boolean;
  workspaceRoot: string;
  uptimeSec: number;
  /** Populated when running on a host that cannot build macOS artifacts. */
  packagingNotice?: string;
}

export interface ApiError {
  error: string;
  code?: string;
  detail?: string;
}
