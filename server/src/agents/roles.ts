import type { AgentRole, Capability, ProviderId, TaskType } from "@shared/types";

/**
 * Agent role catalogue for Omni Flow.
 *
 * Each of the six orchestrator roles owns a set of task types and weights the
 * capabilities its provider should be strongest at. The provider-selection
 * scorer reads these weights so a "coding" task prefers a coding-strong model
 * while a "research" task can legitimately choose the agentic Manus provider.
 */
export interface AgentRoleDefinition {
  role: AgentRole;
  label: string;
  summary: string;
  responsibilities: string[];
  /** Task types this agent owns by default. */
  ownsTaskTypes: TaskType[];
  /** Capabilities the selection scorer must weigh most heavily. */
  weights: Partial<Record<Capability, number>>;
  /** Providers the user can pin for this role. */
  preferredOrder: ProviderId[];
}

export const AGENT_ROLES: Record<AgentRole, AgentRoleDefinition> = {
  lead_architect: {
    role: "lead_architect",
    label: "Lead Architect",
    summary: "Turns a product idea into a plan and owns the high-level design.",
    responsibilities: [
      "Decompose the idea into an ordered, dependency-aware task plan",
      "Own architecture and cross-cutting design decisions",
      "Hand the plan down to the developer and reviewer roles",
    ],
    ownsTaskTypes: ["architecture"],
    weights: { reasoning: 5, "long-context": 3 },
    preferredOrder: ["anthropic", "openai", "google", "xai"],
  },
  developer: {
    role: "developer",
    label: "Developer",
    summary: "Implements features as concrete, reviewable code changes.",
    responsibilities: [
      "Write and modify source files to satisfy the task",
      "Return changes as a unified diff or fenced file blocks",
      "Keep the existing behaviour and public contracts intact",
    ],
    ownsTaskTypes: ["coding"],
    weights: { coding: 5, reasoning: 3 },
    preferredOrder: ["anthropic", "openai", "google", "xai"],
  },
  research: {
    role: "research",
    label: "Research",
    summary: "Gathers external knowledge and produces synthesised findings.",
    responsibilities: [
      "Investigate APIs, libraries and prior art",
      "Summarise findings with citations back to the task",
      "Prefer the agentic research specialist when available",
    ],
    ownsTaskTypes: ["research"],
    // Manus is deliberately first: it is the research / agentic specialist.
    weights: { research: 5, "long-context": 3 },
    preferredOrder: ["manus", "google", "openai", "anthropic"],
  },
  debugging: {
    role: "debugging",
    label: "Debugging",
    summary: "Diagnoses failures and proposes targeted fixes.",
    responsibilities: [
      "Reproduce and root-cause the defect",
      "Propose the minimal fix with an explanation",
      "Note any follow-up risks or regressions",
    ],
    ownsTaskTypes: ["debugging"],
    weights: { debugging: 5, reasoning: 4 },
    preferredOrder: ["openai", "anthropic", "google", "xai"],
  },
  testing: {
    role: "testing",
    label: "Testing",
    summary: "Writes tests and validates the implementation.",
    responsibilities: [
      "Author unit and integration tests",
      "Report pass/fail results with details",
      "Flag untested or risky code paths",
    ],
    ownsTaskTypes: ["testing"],
    weights: { testing: 5, coding: 3 },
    preferredOrder: ["anthropic", "openai", "google", "xai"],
  },
  reviewer: {
    role: "reviewer",
    label: "Reviewer",
    summary: "Reviews changes for correctness, quality and documentation.",
    responsibilities: [
      "Review diffs for correctness, style and safety",
      "Request changes when the acceptance criteria are unmet",
      "Own user-facing documentation updates",
    ],
    ownsTaskTypes: ["review", "documentation"],
    weights: { reasoning: 4, documentation: 4 },
    preferredOrder: ["anthropic", "openai", "google", "xai"],
  },
};

/** The role that owns a given task type by default. */
export function roleForTaskType(type: TaskType): AgentRole {
  for (const definition of Object.values(AGENT_ROLES)) {
    if (definition.ownsTaskTypes.includes(type)) return definition.role;
  }
  return "developer";
}

/** The capabilities most relevant to a task type, used to weight the scorer. */
export function taskTypeCapabilities(type: TaskType): Capability[] {
  switch (type) {
    case "architecture":
      return ["reasoning", "long-context"];
    case "coding":
      return ["coding", "reasoning"];
    case "research":
      return ["research", "long-context"];
    case "debugging":
      return ["debugging", "reasoning"];
    case "testing":
      return ["testing", "coding"];
    case "documentation":
      return ["documentation", "reasoning"];
    case "review":
      return ["reasoning", "documentation"];
    default:
      return ["reasoning"];
  }
}

/** All role definitions, for the settings / role-picker UI. */
export function describeRoles(): AgentRoleDefinition[] {
  return Object.values(AGENT_ROLES);
}
