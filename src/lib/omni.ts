/**
 * Shared, presentational helpers for the Omni Dev UI: colour maps for the
 * domain enums, formatting utilities, and small parsers for the system
 * settings map. Pure functions and constant maps only.
 */
import type {
  AgentRole,
  ApprovalKind,
  ApprovalStatus,
  CommandResult,
  HandoffReason,
  ProviderHealth,
  TaskStatus,
} from "@shared/types";

/* ------------------------------------------------------------------ */
/* Provider health                                                    */
/* ------------------------------------------------------------------ */

export interface HealthMeta {
  label: string;
  /** Badge / pill classes. */
  badge: string;
  /** Small solid dot classes. */
  dot: string;
}

export const HEALTH_META: Record<ProviderHealth, HealthMeta> = {
  healthy: {
    label: "Healthy",
    badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
  },
  degraded: {
    label: "Degraded",
    badge: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
  rate_limited: {
    label: "Rate-limited",
    badge: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
  quota_exceeded: {
    label: "Quota exceeded",
    badge: "border-orange-500/30 bg-orange-500/10 text-orange-300",
    dot: "bg-orange-400",
  },
  auth_failed: {
    label: "Auth failed",
    badge: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
  },
  timeout: {
    label: "Timeout",
    badge: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
  },
  outage: {
    label: "Outage",
    badge: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
  },
  unconfigured: {
    label: "Unconfigured",
    badge: "border-omni-border/25 bg-omni-violet/5 text-omni-muted",
    dot: "bg-omni-muted",
  },
};

/* ------------------------------------------------------------------ */
/* Task status                                                        */
/* ------------------------------------------------------------------ */

export const TASK_STATUS_META: Record<TaskStatus, { label: string; dot: string; badge: string }> = {
  pending: { label: "Pending", dot: "bg-slate-400", badge: "text-slate-300" },
  blocked: { label: "Blocked", dot: "bg-rose-400", badge: "text-rose-300" },
  ready: { label: "Ready", dot: "bg-sky-400", badge: "text-sky-300" },
  running: { label: "Running", dot: "bg-omni-violet", badge: "text-omni-lilac" },
  awaiting_approval: { label: "Awaiting approval", dot: "bg-amber-400", badge: "text-amber-300" },
  completed: { label: "Completed", dot: "bg-emerald-400", badge: "text-emerald-300" },
  failed: { label: "Failed", dot: "bg-rose-500", badge: "text-rose-300" },
  cancelled: { label: "Cancelled", dot: "bg-slate-500", badge: "text-slate-400" },
};

/** Columns shown on the Omni Flow kanban board, in lifecycle order. */
export const FLOW_COLUMNS: TaskStatus[] = [
  "pending",
  "blocked",
  "ready",
  "running",
  "awaiting_approval",
  "completed",
  "failed",
];

/* ------------------------------------------------------------------ */
/* Approvals                                                          */
/* ------------------------------------------------------------------ */

export const APPROVAL_STATUS_META: Record<ApprovalStatus, { label: string; badge: string }> = {
  pending: { label: "Pending", badge: "border-amber-500/30 bg-amber-500/10 text-amber-300" },
  approved: { label: "Approved", badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" },
  rejected: { label: "Rejected", badge: "border-rose-500/30 bg-rose-500/10 text-rose-300" },
  changes_requested: {
    label: "Changes requested",
    badge: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  },
  expired: { label: "Expired", badge: "border-omni-border/25 bg-omni-violet/5 text-omni-muted" },
};

const APPROVAL_KIND_LABELS: Record<ApprovalKind, string> = {
  file_create: "File create",
  file_write: "File write",
  file_delete: "File delete",
  command: "Command",
  dependency_install: "Dependency install",
  git: "Git",
  deploy: "Deploy",
  network: "Network",
  credentials: "Credentials",
  paid_usage: "Paid usage",
  sensitive_path: "Sensitive path",
};

export function approvalKindLabel(kind: ApprovalKind): string {
  return APPROVAL_KIND_LABELS[kind] ?? kind;
}

/* ------------------------------------------------------------------ */
/* Handoffs                                                           */
/* ------------------------------------------------------------------ */

const HANDOFF_REASON_LABELS: Record<HandoffReason, string> = {
  rate_limit: "Rate limit",
  quota_exceeded: "Quota exceeded",
  auth_failed: "Auth failure",
  timeout: "Timeout",
  outage: "Outage",
  unsuitable: "Unsuitable",
  manual: "Manual",
  user_request: "User request",
};

export function handoffReasonLabel(reason: HandoffReason): string {
  return HANDOFF_REASON_LABELS[reason] ?? reason;
}

/* ------------------------------------------------------------------ */
/* Roles                                                              */
/* ------------------------------------------------------------------ */

export function roleLabel(role?: AgentRole): string {
  if (!role) return "Unassigned";
  return role
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/* ------------------------------------------------------------------ */
/* Formatting                                                         */
/* ------------------------------------------------------------------ */

export function titleCase(value: string): string {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatDate(iso?: string): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelative(iso?: string): string {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const diff = Date.now() - then;
  const abs = Math.abs(diff);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (abs < minute) return diff >= 0 ? "just now" : "in a moment";
  if (abs < hour) return `${Math.round(abs / minute)}m ${diff >= 0 ? "ago" : "from now"}`;
  if (abs < day) return `${Math.round(abs / hour)}h ${diff >= 0 ? "ago" : "from now"}`;
  if (abs < 30 * day) return `${Math.round(abs / day)}d ${diff >= 0 ? "ago" : "from now"}`;
  return formatDate(iso);
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes === null) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}

export function formatDuration(ms?: number): string {
  if (ms === undefined || ms === null) return "—";
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes}m ${seconds}s`;
}

export function formatNumber(value?: number): string {
  if (value === undefined || value === null) return "—";
  return value.toLocaleString();
}

export function formatUsd(value?: number): string {
  if (value === undefined || value === null) return "—";
  return `$${value.toFixed(value < 1 ? 4 : 2)}`;
}

/* ------------------------------------------------------------------ */
/* Editor helpers                                                     */
/* ------------------------------------------------------------------ */

const LANGUAGE_BY_EXT: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  json: "json",
  css: "css",
  scss: "scss",
  less: "less",
  html: "html",
  htm: "html",
  md: "markdown",
  mdx: "markdown",
  py: "python",
  rb: "ruby",
  go: "go",
  rs: "rust",
  java: "java",
  kt: "kotlin",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  hpp: "cpp",
  cs: "csharp",
  php: "php",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  yml: "yaml",
  yaml: "yaml",
  toml: "ini",
  ini: "ini",
  sql: "sql",
  xml: "xml",
  svg: "xml",
  dockerfile: "dockerfile",
  graphql: "graphql",
  gql: "graphql",
  txt: "plaintext",
};

export function languageFromPath(path: string): string {
  const name = path.split("/").pop() ?? path;
  if (name.toLowerCase() === "dockerfile") return "dockerfile";
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  return LANGUAGE_BY_EXT[ext] ?? "plaintext";
}

/** A compact tab label + chip label for the editor tabs. */
export function fileChipLabel(path: string): string {
  const ext = path.includes(".") ? path.split(".").pop()!.toUpperCase() : "FILE";
  return ext === "TS" ? "TS" : ext;
}

/* ------------------------------------------------------------------ */
/* Settings helpers                                                   */
/* ------------------------------------------------------------------ */

/** Candidate keys the backend might use to flag blanket auto-approval. */
const AUTO_APPROVE_KEYS = [
  "approval.autoApproveAll",
  "approval.auto_approve_all",
  "approval.autoApprove",
  "approval.auto_approve",
  "security.autoApproveAll",
  "security.autoApprove",
  "autoApproveAll",
  "autoApprove",
];

const TRUTHY = new Set(["1", "true", "yes", "on", "enabled"]);

export function isAutoApprovalEnabled(settings: Record<string, string> | null | undefined): boolean {
  if (!settings) return false;
  return AUTO_APPROVE_KEYS.some((key) => TRUTHY.has(String(settings[key] ?? "").toLowerCase()));
}

/** Candidate keys for the approval policy list. */
const POLICY_KEYS = [
  "approval.policy",
  "approval.policies",
  "approval.rules",
  "security.approvalPolicies",
  "security.approval_policy",
];

export interface ApprovalPolicy {
  id?: string;
  kind?: string;
  label?: string;
  description?: string;
  autoApprove?: boolean;
  requiresApproval?: boolean;
}

/** Best-effort parse of the approval policy list from the settings map. */
export function parseApprovalPolicies(settings: Record<string, string> | null | undefined): ApprovalPolicy[] | null {
  if (!settings) return null;
  for (const key of POLICY_KEYS) {
    const raw = settings[key];
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as ApprovalPolicy[];
    } catch {
      // Fall through to the next candidate key.
    }
  }
  return null;
}

/** True when the backend reports the secret store is an OS keychain. */
export function credentialStoreLabel(inKeychain: boolean, keychainAvailable: boolean): string {
  if (inKeychain) return "macOS Keychain";
  return keychainAvailable ? "macOS Keychain (available, unused)" : "Encrypted file (no OS keychain on this platform)";
}

/* ------------------------------------------------------------------ */
/* Command result helpers                                             */
/* ------------------------------------------------------------------ */

export function commandSucceeded(result: CommandResult): boolean {
  return !result.blocked && result.exitCode === 0 && !result.timedOut;
}
