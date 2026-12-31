import crypto from "node:crypto";
import { CONFIG } from "../config.ts";
import {
  getProject,
  getTask,
  insertActivity,
  insertHandoff,
  latestContextVersion,
  upsertTask,
} from "../db.ts";
import { audit } from "../security/audit.ts";
import { getAdapter, listProviderStatuses } from "../providers/index.ts";
import { ProviderError } from "@shared/types";
import type {
  AgentActivity,
  AgentTask,
  HandoffReason,
  HandoffRecord,
  ProviderFailureKind,
  ProviderId,
} from "@shared/types";
import { buildContextPackage, renderContextPackage } from "./context.ts";
import { roleForTaskType } from "./roles.ts";
import { rankProviders, type CandidateScore } from "./selection.ts";

/**
 * The Intelligent AI Handoff engine.
 *
 * This is the heart of Omni Dev: run a task on the best available provider, and
 * when that provider cannot finish — rate limits, quota, auth, outage, timeout —
 * transfer the *structured* context to the next-best provider automatically, in
 * a way that is fully explainable and never silently lossy.
 */
export interface HandoffOutcome {
  taskId: string;
  status: "completed" | "failed" | "escalated";
  result?: string;
  completedBy?: ProviderId;
  handoffs: HandoffRecord[];
  attempts: Array<{ providerId: ProviderId; outcome: string; at: string }>;
  contextPackageVersion: number;
}

export interface RunTaskOptions {
  projectId: string;
  taskId: string;
  autoHandoff?: boolean; // default from project.autoHandoff
  onProgress?: (event: AgentActivity) => void;
  nextActionOverride?: string;
}

/** Transient failures worth retrying against the *same* provider. */
export function isRetryable(kind: ProviderFailureKind): boolean {
  return kind === "timeout" || kind === "outage";
}

/** Map a normalised provider failure to the handoff reason recorded on the switch. */
export function failureToHandoffReason(kind: ProviderFailureKind): HandoffReason {
  switch (kind) {
    case "rate_limited":
      return "rate_limit";
    case "quota_exceeded":
      return "quota_exceeded";
    case "auth_failed":
      return "auth_failed";
    case "timeout":
      return "timeout";
    case "outage":
      return "outage";
    case "unconfigured":
    default:
      return "unsuitable";
  }
}

/** Availability failures that trigger an automatic handoff when it is enabled. */
const AVAILABILITY: ReadonlySet<ProviderFailureKind> = new Set([
  "rate_limited",
  "quota_exceeded",
  "auth_failed",
  "timeout",
  "outage",
]);

const nowISO = (): string => new Date().toISOString();
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** A short human phrase describing a provider failure, for the handoff timeline. */
function describeFailure(kind: ProviderFailureKind): string {
  switch (kind) {
    case "rate_limited":
      return "returned HTTP 429 (rate limit)";
    case "quota_exceeded":
      return "is out of quota";
    case "auth_failed":
      return "rejected the credentials";
    case "timeout":
      return "timed out";
    case "outage":
      return "is reporting an outage";
    case "unconfigured":
      return "is not configured";
    default:
      return "failed";
  }
}

export async function executeTaskWithHandoff(options: RunTaskOptions): Promise<HandoffOutcome> {
  const project = getProject(options.projectId);
  if (!project) throw new Error(`Project not found: ${options.projectId}`);
  const task = getTask(options.taskId);
  if (!task) throw new Error(`Task not found: ${options.taskId}`);

  // Never redo finished work.
  if (task.status === "completed") {
    return {
      taskId: task.id,
      status: "completed",
      result: task.result,
      completedBy: task.completedBy,
      handoffs: [],
      attempts: task.attempts,
      contextPackageVersion: latestContextVersion(options.projectId),
    };
  }

  const autoHandoff = options.autoHandoff ?? project.autoHandoff;
  const role = roleForTaskType(task.type);
  const attempts: AgentTask["attempts"] = [];
  const handoffs: HandoffRecord[] = [];
  let lastFailureKind: ProviderFailureKind | undefined;

  const emit = (event: Omit<AgentActivity, "id" | "at">): AgentActivity => {
    const full: AgentActivity = { ...event, id: crypto.randomUUID(), at: nowISO() };
    insertActivity(full);
    options.onProgress?.(full);
    return full;
  };

  const persist = (): void => {
    task.attempts = attempts;
    task.handoffCount = handoffs.length;
    task.updatedAt = nowISO();
    upsertTask(task);
  };

  // 1. mark running and announce it.
  task.status = "running";
  task.startedAt = nowISO();
  task.updatedAt = nowISO();
  upsertTask(task);
  emit({
    projectId: options.projectId,
    taskId: task.id,
    role,
    type: "task_started",
    message: `Started task "${task.title}" (${task.type})`,
  });

  // 2. build the context package once for this attempt batch.
  const pkg = await buildContextPackage({
    projectId: options.projectId,
    currentTaskId: task.id,
    nextAction: options.nextActionOverride,
  });
  const messages = renderContextPackage(pkg);

  // 3. rank candidates against live health.
  const statuses = await listProviderStatuses();
  const preferredOrder: ProviderId[] = task.preferredProvider
    ? [task.preferredProvider]
    : project.preferredProvider
      ? [project.preferredProvider]
      : [];
  const ranked = rankProviders({
    taskType: task.type,
    requiredContextTokens: pkg.estimatedTokens,
    statuses,
    userPreferences: { preferredOrder },
  });

  const escalate = (reason: HandoffReason, rationale: string): HandoffOutcome => {
    const record: HandoffRecord = {
      id: crypto.randomUUID(),
      projectId: options.projectId,
      taskId: task.id,
      fromProvider: attempts.length > 0 ? attempts[attempts.length - 1].providerId : undefined,
      toProvider: undefined,
      reason,
      rationale,
      attempted: [...attempts],
      contextPackageVersion: pkg.version,
      escalated: true,
      createdAt: nowISO(),
    };
    insertHandoff(record);
    handoffs.push(record);
    task.status = "failed";
    task.error =
      `All providers were exhausted for task "${task.title}". ` +
      `Attempts: ${attempts.map((a) => `${a.providerId} — ${a.outcome}`).join("; ") || "none"}`;
    task.finishedAt = nowISO();
    persist();
    emit({
      projectId: options.projectId,
      taskId: task.id,
      role,
      type: "task_failed",
      message: `Escalated task "${task.title}": ${rationale}`,
    });
    audit({
      actor: "omni-flow",
      action: "task.escalated",
      target: task.id,
      outcome: "error",
      detail: rationale,
    });
    return {
      taskId: task.id,
      status: "escalated",
      handoffs,
      attempts: [...attempts],
      contextPackageVersion: pkg.version,
    };
  };

  // 4. Decide the candidate order.
  let candidates: CandidateScore[];
  if (autoHandoff) {
    candidates = ranked.filter((candidate) => candidate.excluded === undefined);
    candidates = candidates.slice(0, CONFIG.maxHandoffsPerTask);
  } else {
    // Locked mode: only the pinned provider may run; never silently switch.
    const lockedId = task.preferredProvider ?? project.preferredProvider;
    if (!lockedId) {
      return escalate("manual", "Auto-handoff is disabled but no provider was pinned for the task.");
    }
    const locked = ranked.find((candidate) => candidate.providerId === lockedId);
    if (!locked || locked.excluded) {
      attempts.push({
        providerId: lockedId,
        outcome: `skipped: not available (${locked?.excluded ?? "unknown provider"})`,
        at: nowISO(),
      });
      return escalate(
        "manual",
        `Auto-handoff is disabled and the pinned provider ${lockedId} is unavailable ` +
          `(${locked?.excluded ?? "not selectable"}); no other provider was tried.`,
      );
    }
    candidates = [locked];
  }

  if (candidates.length === 0) {
    return escalate("unsuitable", "No provider was available for this task.");
  }

  // 5. Walk the candidates.
  const used = new Set<ProviderId>();
  for (const candidate of candidates) {
    if (used.has(candidate.providerId)) continue;
    used.add(candidate.providerId);

    const adapter = getAdapter(candidate.providerId);
    let failedKind: ProviderFailureKind | undefined;

    for (let retry = 0; retry <= CONFIG.maxRetriesPerProvider; retry++) {
      try {
        const result = await adapter.complete({ messages, model: candidate.model });
        attempts.push({ providerId: candidate.providerId, outcome: "completed", at: nowISO() });

        const isResearchSummary = task.type === "research" && candidate.providerId === "manus";
        task.status = "completed";
        task.result = result.text;
        task.completedBy = candidate.providerId;
        task.error = undefined;
        task.finishedAt = nowISO();
        persist();
        emit({
          projectId: options.projectId,
          taskId: task.id,
          role,
          providerId: candidate.providerId,
          type: "task_completed",
          message: isResearchSummary
            ? `Research summary produced by Manus for "${task.title}"`
            : `Completed "${task.title}" with ${candidate.providerId}`,
        });
        audit({
          actor: "omni-flow",
          action: "task.completed",
          target: task.id,
          outcome: "allowed",
          detail: `provider=${candidate.providerId} model=${result.model}`,
        });
        return {
          taskId: task.id,
          status: "completed",
          result: result.text,
          completedBy: candidate.providerId,
          handoffs,
          attempts: [...attempts],
          contextPackageVersion: pkg.version,
        };
      } catch (err) {
        if (err instanceof ProviderError) {
          failedKind = err.kind;
          lastFailureKind = err.kind;
          attempts.push({
            providerId: candidate.providerId,
            outcome: `failed: ${err.kind} (${err.message})`,
            at: nowISO(),
          });
          if (isRetryable(err.kind) && retry < CONFIG.maxRetriesPerProvider) {
            await sleep(300 * (retry + 1));
            continue;
          }
          break;
        }
        // Unexpected, non-provider failure: record and move on.
        const message = err instanceof Error ? err.message : String(err);
        attempts.push({ providerId: candidate.providerId, outcome: `error: ${message}`, at: nowISO() });
        break;
      }
    }

    // The provider failed terminally. Hand off when allowed and a next provider exists.
    if (failedKind && AVAILABILITY.has(failedKind) && autoHandoff) {
      const next = candidates.find((candidate) => !used.has(candidate.providerId) && candidate.excluded === undefined);
      if (next) {
        const fromName = getAdapter(candidate.providerId).meta.name;
        const toName = getAdapter(next.providerId).meta.name;
        const rationale =
          `${fromName} ${describeFailure(failedKind)}; switched to ${toName} which scored ` +
          `${next.score.toFixed(1)} for ${task.type} tasks.`;
        const record: HandoffRecord = {
          id: crypto.randomUUID(),
          projectId: options.projectId,
          taskId: task.id,
          fromProvider: candidate.providerId,
          toProvider: next.providerId,
          reason: failureToHandoffReason(failedKind),
          rationale,
          attempted: [...attempts],
          contextPackageVersion: pkg.version,
          escalated: false,
          createdAt: nowISO(),
        };
        insertHandoff(record);
        handoffs.push(record);
        persist();
        emit({
          projectId: options.projectId,
          taskId: task.id,
          role,
          providerId: next.providerId,
          type: "handoff",
          message: rationale,
        });
        audit({
          actor: "omni-flow",
          action: "task.handoff",
          target: task.id,
          outcome: "info",
          detail: rationale,
        });
      }
    }
  }

  // 6. Everything failed.
  persist();
  return escalate(
    lastFailureKind ? failureToHandoffReason(lastFailureKind) : "outage",
    `Every available provider failed for task "${task.title}". ` +
      attempts.map((a) => `${a.providerId} ${a.outcome}`).join("; "),
  );
}
