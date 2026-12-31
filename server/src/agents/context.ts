import path from "node:path";
import {
  getProject,
  getTask,
  getSetting,
  latestContextVersion,
  listActivities,
  listTasks,
  saveContextPackage,
} from "../db.ts";
import { readFile } from "../fs/explorer.ts";
import type {
  AgentActivity,
  AgentRole,
  ChatMessage,
  ProjectContextPackage,
  ProviderId,
} from "@shared/types";

/**
 * Structured project-context assembly.
 *
 * The context package is deliberately *not* a copy of a chat transcript: it is a
 * compact, deterministic snapshot of the project — objectives, prior decisions,
 * the files that matter, the current task and its acceptance criteria — that can
 * be handed to any provider so it can continue the work without redoing it.
 */

const DEFAULT_MAX_FILE_BYTES = 24_000;
const DEFAULT_MAX_TOTAL_FILE_BYTES = 120_000;

/** Rough token estimate — providers average about four characters per token. */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

function jsonArray(key: string): string[] {
  const raw = getSetting(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((value) => (typeof value === "string" ? value : JSON.stringify(value)));
  } catch {
    return [];
  }
}

function jsonTestResults(key: string): Array<{ name: string; status: "pass" | "fail"; detail?: string }> {
  const raw = getSetting(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null)
      .map((entry) => ({
        name: String(entry.name ?? "unnamed test"),
        status: entry.status === "fail" ? "fail" : "pass",
        detail: entry.detail === undefined ? undefined : String(entry.detail),
      }));
  } catch {
    return [];
  }
}

/** Truncate a string to a byte budget without splitting a UTF-8 sequence. */
function truncateToBytes(content: string, maxBytes: number): { content: string; truncated: boolean } {
  const bytes = Buffer.byteLength(content, "utf8");
  if (bytes <= maxBytes) return { content, truncated: false };
  const buffer = Buffer.from(content, "utf8").subarray(0, maxBytes);
  return { content: buffer.toString("utf8"), truncated: true };
}

/** Derive a checklist-style acceptance criterion from the task description. */
function acceptanceCriteria(task: { description: string; title: string }): string {
  const detail = task.description.trim() || task.title;
  return (
    `The task is complete when: ${detail}. ` +
    "Implement the change, preserve existing behaviour and public contracts, " +
    "and return every modification as a unified diff or fenced file blocks."
  );
}

export async function buildContextPackage(input: {
  projectId: string;
  currentTaskId: string;
  nextAction?: string;
  relevantPaths?: string[];
  maxFileBytes?: number;
  maxTotalFileBytes?: number;
}): Promise<ProjectContextPackage> {
  const project = getProject(input.projectId);
  if (!project) throw new Error(`Project not found: ${input.projectId}`);

  const maxFileBytes = input.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const maxTotalFileBytes = input.maxTotalFileBytes ?? DEFAULT_MAX_TOTAL_FILE_BYTES;

  const tasks = listTasks(input.projectId);
  const currentTask = getTask(input.currentTaskId);
  if (!currentTask) throw new Error(`Task not found: ${input.currentTaskId}`);

  const activities = listActivities(input.projectId, 500);
  const objectiveSetting = getSetting("objectives");
  const objectives = [project.description, objectiveSetting].filter(Boolean).join("\n\n");

  const userInstructions = jsonArray("userInstructions");

  const architectureDecisions = activities
    .filter((activity) => activity.type === "note" && activity.role === "lead_architect")
    .map((activity) => ({ decision: activity.message, rationale: "", at: activity.at }));

  const previousAgentDecisions = activities
    .filter(
      (activity): activity is AgentActivity & { providerId: ProviderId } =>
        activity.type === "task_completed" && activity.providerId !== undefined,
    )
    .map((activity) => ({
      role: activity.role as AgentRole,
      provider: activity.providerId,
      decision: activity.message,
      at: activity.at,
    }));

  // Files to include: explicit paths plus the files the task is locked to.
  const wantedPaths = [...(input.relevantPaths ?? []), ...(currentTask.fileLocks ?? [])];
  const seen = new Set<string>();
  const relevantFiles: ProjectContextPackage["relevantFiles"] = [];
  let totalBytes = 0;

  for (const relPath of wantedPaths) {
    const normalised = path.posix.normalize(relPath.replace(/\\/g, "/"));
    if (seen.has(normalised)) continue;
    seen.add(normalised);
    try {
      const read = await readFile(project.rootPath, normalised);
      if (read.encoding === "binary") continue;
      const budget = Math.min(maxFileBytes, Math.max(0, maxTotalFileBytes - totalBytes));
      const { content, truncated } = truncateToBytes(read.content, budget);
      totalBytes += Buffer.byteLength(content, "utf8");
      relevantFiles.push({ path: normalised, content, truncated: truncated || read.truncated });
    } catch {
      // Missing / unreadable file — skip it rather than failing the whole batch.
    }
  }

  const completedTasks = tasks
    .filter((task) => task.status === "completed")
    .map((task) => ({
      id: task.id,
      title: task.title,
      summary: (task.result ?? "").slice(0, 400),
    }));

  const outstandingTasks = tasks
    .filter((task) => task.status !== "completed" && task.status !== "cancelled")
    .map((task) => ({ id: task.id, title: task.title, type: task.type }));

  const knownBugs = jsonArray("knownBugs");
  const testResults = jsonTestResults("testResults");
  const constraints = jsonArray("constraints");

  const nextAction =
    input.nextAction ??
    `Complete task "${currentTask.title}" (${currentTask.type}) and return the resulting changes.`;

  const generatedAt = new Date().toISOString();

  const decisionText = [
    ...architectureDecisions.map((entry) => entry.decision),
    ...previousAgentDecisions.map((entry) => entry.decision),
  ].join("\n");

  const estimatedTokens = estimateTokens(
    [objectives, ...relevantFiles.map((file) => file.content), decisionText].join("\n"),
  );

  const version = latestContextVersion(project.id) + 1;

  const pkg: ProjectContextPackage = {
    projectId: project.id,
    projectName: project.name,
    objectives,
    userInstructions,
    architectureDecisions,
    relevantFiles,
    currentTask: {
      id: currentTask.id,
      title: currentTask.title,
      description: currentTask.description,
      type: currentTask.type,
      acceptanceCriteria: acceptanceCriteria(currentTask),
    },
    completedTasks,
    outstandingTasks,
    knownBugs,
    testResults,
    constraints,
    previousAgentDecisions,
    nextAction,
    version,
    generatedAt,
    estimatedTokens,
  };

  saveContextPackage(project.id, version, pkg);
  return pkg;
}

/** Render the context package as the messages handed to the receiving model. */
export function renderContextPackage(pkg: ProjectContextPackage): ChatMessage[] {
  const lines: string[] = [];
  lines.push(`OMNI DEV PROJECT CONTEXT (v${pkg.version})`);
  lines.push(`Project: ${pkg.projectName}`);
  lines.push("");
  lines.push("== OBJECTIVES ==");
  lines.push(pkg.objectives || "(none recorded)");

  if (pkg.userInstructions.length > 0) {
    lines.push("");
    lines.push("== USER INSTRUCTIONS ==");
    for (const instruction of pkg.userInstructions) lines.push(`- ${instruction}`);
  }

  if (pkg.architectureDecisions.length > 0) {
    lines.push("");
    lines.push("== ARCHITECTURE DECISIONS ==");
    for (const decision of pkg.architectureDecisions) {
      lines.push(`- ${decision.decision}${decision.rationale ? ` — ${decision.rationale}` : ""}`);
    }
  }

  if (pkg.constraints.length > 0) {
    lines.push("");
    lines.push("== CONSTRAINTS ==");
    for (const constraint of pkg.constraints) lines.push(`- ${constraint}`);
  }

  if (pkg.knownBugs.length > 0) {
    lines.push("");
    lines.push("== KNOWN BUGS ==");
    for (const bug of pkg.knownBugs) lines.push(`- ${bug}`);
  }

  if (pkg.testResults.length > 0) {
    lines.push("");
    lines.push("== TEST RESULTS ==");
    for (const result of pkg.testResults) {
      lines.push(`- [${result.status.toUpperCase()}] ${result.name}${result.detail ? `: ${result.detail}` : ""}`);
    }
  }

  if (pkg.completedTasks.length > 0) {
    lines.push("");
    lines.push("== COMPLETED TASKS (do NOT redo these) ==");
    for (const task of pkg.completedTasks) {
      lines.push(`- ${task.title}${task.summary ? `: ${task.summary}` : ""}`);
    }
  }

  if (pkg.outstandingTasks.length > 0) {
    lines.push("");
    lines.push("== OUTSTANDING TASKS ==");
    for (const task of pkg.outstandingTasks) {
      lines.push(`- [${task.type}] ${task.title}`);
    }
  }

  lines.push("");
  lines.push("== NEXT ACTION ==");
  lines.push(pkg.nextAction);

  if (pkg.relevantFiles.length > 0) {
    lines.push("");
    lines.push("== RELEVANT FILES ==");
    for (const file of pkg.relevantFiles) {
      lines.push(`--- ${file.path}${file.truncated ? " (truncated)" : ""} ---`);
      lines.push("```");
      lines.push(file.content);
      lines.push("```");
    }
  }

  lines.push("");
  lines.push("== CURRENT TASK ==");
  lines.push(`Title: ${pkg.currentTask.title}`);
  lines.push(`Type: ${pkg.currentTask.type}`);
  lines.push(`Description: ${pkg.currentTask.description}`);
  lines.push(`Acceptance criteria: ${pkg.currentTask.acceptanceCriteria}`);

  lines.push("");
  lines.push("== INSTRUCTIONS TO THE RECEIVING MODEL ==");
  lines.push(
    "You are continuing work that another model already started. Adopt the objectives, " +
      "architecture decisions and constraints above as authoritative. Do NOT redo or " +
      "rewrite the completed tasks; build on them. Produce only the work required for " +
      "the current task and return every change as a unified diff or as fenced file " +
      "blocks with their paths, so the changes can be applied without loss.",
  );

  const system: ChatMessage = { role: "system", content: lines.join("\n") };
  const user: ChatMessage = {
    role: "user",
    content: `${pkg.currentTask.title}\n\n${pkg.currentTask.description}`,
  };

  return [system, user];
}
