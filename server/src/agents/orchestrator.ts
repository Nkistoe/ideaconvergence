import crypto from "node:crypto";
import {
  getProject,
  insertActivity,
  listTasks,
  setSetting,
  upsertTask,
} from "../db.ts";
import { audit } from "../security/audit.ts";
import { getAdapter, listProviderStatuses } from "../providers/index.ts";
import type {
  AgentActivity,
  AgentRole,
  AgentTask,
  HandoffRecord,
  ProviderId,
  TaskType,
} from "@shared/types";
import { AGENT_ROLES, roleForTaskType } from "./roles.ts";
import { selectProvider } from "./selection.ts";
import { executeTaskWithHandoff, type HandoffOutcome } from "./handoff.ts";

/**
 * Omni Flow orchestration: turning an idea into a dependency-aware task plan and
 * then driving that plan to completion across providers.
 */

const TASK_TYPES: TaskType[] = [
  "architecture",
  "coding",
  "research",
  "debugging",
  "testing",
  "documentation",
  "review",
];

export interface PlanInput {
  projectId: string;
  idea: string;
  providerId?: ProviderId;
}

export interface PlanResult {
  contextSummary: string;
  tasks: AgentTask[];
  providerUsed?: ProviderId;
  handoffs: HandoffRecord[];
}

/** Create and persist a task in the `pending` state. */
export function createTask(input: {
  projectId: string;
  title: string;
  description: string;
  type: TaskType;
  dependsOn?: string[];
  assignedAgent?: AgentRole;
  preferredProvider?: ProviderId;
}): AgentTask {
  const now = new Date().toISOString();
  const task: AgentTask = {
    id: crypto.randomUUID(),
    projectId: input.projectId,
    title: input.title,
    description: input.description,
    type: input.type,
    status: "pending",
    dependsOn: input.dependsOn ?? [],
    assignedAgent: input.assignedAgent ?? roleForTaskType(input.type),
    preferredProvider: input.preferredProvider,
    attempts: [],
    handoffCount: 0,
    fileLocks: [],
    createdAt: now,
    updatedAt: now,
  };
  upsertTask(task);
  return task;
}

const isValidType = (value: unknown): value is TaskType =>
  typeof value === "string" && (TASK_TYPES as string[]).includes(value);

const isValidRole = (value: unknown): value is AgentRole =>
  typeof value === "string" && value in AGENT_ROLES;

/** Defensive JSON extraction: strip fences, then take the outermost object. */
function parsePlanJson(raw: string): { summary?: unknown; tasks?: unknown } | null {
  let text = raw.trim();
  text = text.replace(/^```[a-zA-Z0-9]*\s*/, "").replace(/```\s*$/, "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as { summary?: unknown; tasks?: unknown };
  } catch {
    return null;
  }
}

/** A deterministic two-task plan used whenever the model output cannot be parsed. */
function fallbackPlan(projectId: string, idea: string): AgentTask[] {
  const architecture = createTask({
    projectId,
    title: "Design the architecture",
    description: `Define the architecture and task breakdown for: ${idea}`,
    type: "architecture",
  });
  const implementation = createTask({
    projectId,
    title: "Implement the project",
    description: `Implement the project described by: ${idea}`,
    type: "coding",
    dependsOn: [architecture.id],
  });
  return [architecture, implementation];
}

const PLAN_SYSTEM_PROMPT =
  "You are the Lead Architect of a software project. Respond with a single JSON object " +
  "and nothing else. The object must have the shape " +
  '{"summary": string, "tasks": [{"title": string, "description": string, "type": string, ' +
  '"dependsOn": number[], "assignedAgent": string}]}. ' +
  `"type" must be one of ${TASK_TYPES.join(", ")}. ` +
  `"assignedAgent" must be one of ${Object.keys(AGENT_ROLES).join(", ")}. ` +
  '"dependsOn" holds array indexes of earlier tasks in the same list that must finish first.';

export async function planProject(input: PlanInput): Promise<PlanResult> {
  const project = getProject(input.projectId);
  if (!project) throw new Error(`Project not found: ${input.projectId}`);

  setSetting("objectives", input.idea);

  const statuses = await listProviderStatuses();
  const preferredOrder: ProviderId[] = input.providerId
    ? [input.providerId]
    : project.preferredProvider
      ? [project.preferredProvider]
      : [];

  const selected = selectProvider({
    taskType: "architecture",
    requiredContextTokens: Math.max(2_000, Math.ceil(input.idea.length / 4)),
    statuses,
    userPreferences: { preferredOrder },
  });

  let contextSummary = "";
  let providerUsed: ProviderId | undefined;
  let tasks: AgentTask[] = [];
  let handoffs: HandoffRecord[] = [];

  if (selected) {
    const adapter = getAdapter(selected.providerId);
    try {
      const result = await adapter.complete({
        model: selected.model,
        json: true,
        messages: [
          { role: "system", content: PLAN_SYSTEM_PROMPT },
          { role: "user", content: `Project: ${project.name}\n\nIdea:\n${input.idea}` },
        ],
      });
      const parsed = parsePlanJson(result.text);
      const rawTasks = parsed && Array.isArray(parsed.tasks) ? parsed.tasks : [];
      if (parsed && rawTasks.length > 0) {
        providerUsed = selected.providerId;
        contextSummary =
          typeof parsed.summary === "string" && parsed.summary.trim()
            ? parsed.summary
            : `Plan generated by ${selected.providerId}.`;
        tasks = materialiseTasks(input.projectId, rawTasks);
      } else {
        // Parsing failed — fall back deterministically but keep the raw output.
        contextSummary = result.text.trim() || "The model returned no usable plan.";
        tasks = fallbackPlan(input.projectId, input.idea);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      contextSummary = `Planning provider ${selected.providerId} failed (${message}); produced a deterministic fallback plan.`;
      tasks = fallbackPlan(input.projectId, input.idea);
    }
  } else {
    contextSummary = "No provider was available to plan; produced a deterministic fallback plan.";
    tasks = fallbackPlan(input.projectId, input.idea);
  }

  if (tasks.length === 0) tasks = fallbackPlan(input.projectId, input.idea);

  audit({
    actor: "omni-flow",
    action: "project.plan",
    target: input.projectId,
    outcome: "info",
    detail: `tasks=${tasks.length} provider=${providerUsed ?? "fallback"}`,
  });

  return { contextSummary, tasks, providerUsed, handoffs };
}

/** Convert raw parsed task descriptors into persisted tasks, mapping indexes to ids. */
function materialiseTasks(projectId: string, rawTasks: unknown[]): AgentTask[] {
  const created: AgentTask[] = [];
  const ids: string[] = [];

  rawTasks.forEach((raw, index) => {
    const record = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
    const type = isValidType(record.type) ? record.type : "coding";
    const assignedAgent = isValidRole(record.assignedAgent) ? record.assignedAgent : undefined;
    const dependsOn = Array.isArray(record.dependsOn)
      ? record.dependsOn
          .map((value) => (typeof value === "number" ? value : Number.parseInt(String(value), 10)))
          .filter((value) => Number.isInteger(value) && value >= 0 && value < index)
          .map((value) => ids[value])
          .filter((value): value is string => Boolean(value))
      : [];

    const task = createTask({
      projectId,
      title: String(record.title ?? `Task ${index + 1}`),
      description: String(record.description ?? ""),
      type,
      dependsOn,
      assignedAgent,
    });
    ids.push(task.id);
    created.push(task);
  });

  return created;
}

/** Tasks that are pending/blocked but whose dependencies are all complete. */
export function nextReadyTasks(projectId: string): AgentTask[] {
  const tasks = listTasks(projectId);
  const completed = new Set(tasks.filter((task) => task.status === "completed").map((task) => task.id));
  const ready: AgentTask[] = [];
  for (const task of tasks) {
    if (task.status !== "pending" && task.status !== "blocked") continue;
    if (task.dependsOn.every((id) => completed.has(id))) {
      task.status = "ready";
      task.updatedAt = new Date().toISOString();
      upsertTask(task);
      ready.push(task);
    }
  }
  return ready;
}

/**
 * Normalise pending/blocked/ready tasks against their dependencies and persist.
 * Tasks in a terminal or active state are left untouched.
 */
export function recalculateTaskStatuses(projectId: string): AgentTask[] {
  const tasks = listTasks(projectId);
  const completed = new Set(tasks.filter((task) => task.status === "completed").map((task) => task.id));
  const adjustable = new Set(["pending", "blocked", "ready"]);

  for (const task of tasks) {
    if (!adjustable.has(task.status)) continue;
    const depsMet = task.dependsOn.every((id) => completed.has(id));
    const next = depsMet ? "ready" : "blocked";
    if (task.status !== next) {
      task.status = next;
      task.updatedAt = new Date().toISOString();
      upsertTask(task);
    }
  }
  return listTasks(projectId);
}

/**
 * Drive a project's tasks to completion. Tasks are processed in dependency order;
 * a task that escalates blocks its dependents (with an explanation) while
 * independent tasks continue.
 */
export async function runProject(input: {
  projectId: string;
  taskIds?: string[];
  autoHandoff?: boolean;
  onProgress?: (e: AgentActivity) => void;
  maxConcurrent?: number;
}): Promise<HandoffOutcome[]> {
  const project = getProject(input.projectId);
  if (!project) throw new Error(`Project not found: ${input.projectId}`);
  const maxConcurrent = Math.max(1, input.maxConcurrent ?? 1);

  const outcomes: HandoffOutcome[] = [];
  const blocked = new Set<string>();
  const maxRounds = 10_000;

  for (let round = 0; round < maxRounds; round++) {
    recalculateTaskStatuses(input.projectId);
    const tasks = listTasks(input.projectId);
    let ready = tasks.filter((task) => task.status === "ready" && !blocked.has(task.id));
    if (input.taskIds) {
      const wanted = new Set(input.taskIds);
      ready = ready.filter((task) => wanted.has(task.id));
    }
    if (ready.length === 0) break;

    const batch = ready.slice(0, maxConcurrent);
    const results = await Promise.all(
      batch.map((task) =>
        executeTaskWithHandoff({
          projectId: input.projectId,
          taskId: task.id,
          autoHandoff: input.autoHandoff,
          onProgress: input.onProgress,
        }),
      ),
    );

    for (const outcome of results) {
      outcomes.push(outcome);
      if (outcome.status === "escalated") {
        blocked.add(outcome.taskId);
        const dependents = listTasks(input.projectId).filter((task) =>
          task.dependsOn.includes(outcome.taskId),
        );
        for (const dependent of dependents) {
          if (dependent.status === "completed") continue;
          dependent.status = "blocked";
          dependent.error =
            `Blocked: dependency task ${outcome.taskId} escalated and did not complete.`;
          dependent.updatedAt = new Date().toISOString();
          upsertTask(dependent);
          blocked.add(dependent.id);
        }
      }
    }
  }

  // Surface a note so the UI timeline shows the run finished.
  insertActivity({
    id: crypto.randomUUID(),
    projectId: input.projectId,
    role: "lead_architect",
    type: "note",
    message: `Omni Flow run finished: ${outcomes.filter((o) => o.status === "completed").length} completed, ` +
      `${outcomes.filter((o) => o.status === "escalated").length} escalated.`,
    at: new Date().toISOString(),
  });

  return outcomes;
}
