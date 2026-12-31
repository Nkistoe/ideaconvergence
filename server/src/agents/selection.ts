import type {
  Capability,
  ModelInfo,
  ProviderId,
  ProviderStatus,
  TaskType,
} from "@shared/types";
import { getAdapter } from "../providers/index.ts";
import { AGENT_ROLES, roleForTaskType, taskTypeCapabilities } from "./roles.ts";

/**
 * Deterministic provider-selection scorer.
 *
 * The scorer answers a single question: *given this task and the live health of
 * every provider, which model should run it, and why?* Every step is explicit and
 * pure apart from reading provider metadata, so the result is reproducible and
 * can be surfaced verbatim in the handoff timeline.
 */
export interface CandidateScore {
  providerId: ProviderId;
  model: string;
  score: number;
  breakdown: {
    capability: number;
    capabilityDetail: Record<string, number>;
    health: number;
    context: number;
    cost: number;
    preference: number;
  };
  excluded?: string; // reason the provider was removed from consideration
}

export interface SelectionInput {
  taskType: TaskType;
  requiredContextTokens: number;
  statuses: ProviderStatus[];
  userPreferences?: {
    preferredOrder?: ProviderId[];
    blocklist?: ProviderId[];
    maxCostUsdPerMTok?: number;
    requireConfigured?: boolean;
  };
  estimatedInputTokens?: number;
  estimatedOutputTokens?: number;
}

/** Reference ceiling (USD / MTok) at which the cost score reaches zero. */
const COST_CAP_USD_PER_MTOK = 50;

/** Health values that make a provider unusable for automatic selection. */
const UNHEALTHY = new Set([
  "rate_limited",
  "quota_exceeded",
  "auth_failed",
  "outage",
  "timeout",
  "unconfigured",
]);

/** Combined USD per million tokens for a model (missing prices count as zero). */
function combinedCost(model: ModelInfo): number {
  return (model.costPerMTokIn ?? 0) + (model.costPerMTokOut ?? 0);
}

/** A task is "long-context" when its capability profile asks for it. */
function isLongContextTask(type: TaskType): boolean {
  return taskTypeCapabilities(type).includes("long-context");
}

/**
 * Capability score = sum over the model's capabilities of the task's per-capability
 * weight (default 1), doubled, plus a context-window bonus for long-context tasks.
 */
function capabilityScore(
  model: ModelInfo,
  weights: Partial<Record<Capability, number>>,
  longContext: boolean,
): { total: number; detail: Record<string, number> } {
  const detail: Record<string, number> = {};
  let sum = 0;
  for (const capability of model.capabilities) {
    const weight = weights[capability] ?? 1;
    detail[capability] = (detail[capability] ?? 0) + weight;
    sum += weight;
  }
  let total = sum * 2;
  if (longContext) total += model.contextWindow / 100_000;
  return { total, detail };
}

function pickBestModel(
  models: ModelInfo[],
  weights: Partial<Record<Capability, number>>,
  longContext: boolean,
  requiredContextTokens: number,
): { model: ModelInfo; capability: number; detail: Record<string, number>; fits: boolean } | null {
  const usable = models.filter((model) => !model.deprecated);
  const candidates = usable.length > 0 ? usable : models;
  if (candidates.length === 0) return null;

  const scored = candidates.map((model) => {
    const { total, detail } = capabilityScore(model, weights, longContext);
    return { model, capability: total, detail, fits: model.contextWindow >= requiredContextTokens };
  });

  // Prefer a model that fits the context requirement, then highest capability.
  const fitting = scored.filter((entry) => entry.fits);
  const pool = fitting.length > 0 ? fitting : scored;
  pool.sort((a, b) => {
    if (b.capability !== a.capability) return b.capability - a.capability;
    if (b.model.contextWindow !== a.model.contextWindow) return b.model.contextWindow - a.model.contextWindow;
    const costDelta = combinedCost(a.model) - combinedCost(b.model);
    if (costDelta !== 0) return costDelta;
    return a.model.id < b.model.id ? -1 : 1;
  });
  return pool[0];
}

/**
 * Rank every provider that appears in `statuses`.
 *
 * Rules (all deterministic):
 * - A provider is excluded (score -1, sorted last) when it is not configured, is
 *   blocklisted, is an `agent` provider used for a non-research task, or reports
 *   one of the unhealthy states.
 * - `capability`: sum of weighted model capabilities × 2 (+ context bonus).
 * - `health`: 3 when healthy, 1 when degraded.
 * - `context`: 2 when the required context fits, otherwise -10 and excluded.
 * - `cost`: 1.5 scaled down linearly by combined cost per MTok (free = 1.5).
 * - `preference`: up to +2 (minus 0.25 per position) for a preferred provider,
 *   plus +1 when it is the top preference (the task's preferred provider).
 */
export function rankProviders(input: SelectionInput): CandidateScore[] {
  const { statuses, taskType, requiredContextTokens } = input;
  const prefs = input.userPreferences ?? {};
  const role = roleForTaskType(taskType);
  const weights = AGENT_ROLES[role].weights;
  const longContext = isLongContextTask(taskType);
  const blocklist = new Set(prefs.blocklist ?? []);
  const preferredOrder = prefs.preferredOrder ?? [];

  const results: CandidateScore[] = [];

  for (const status of statuses) {
    let meta: ReturnType<typeof getAdapter>["meta"];
    try {
      meta = getAdapter(status.id).meta;
    } catch {
      continue; // unknown provider id — not selectable
    }

    const base: CandidateScore = {
      providerId: status.id,
      model: "",
      score: -1,
      breakdown: { capability: 0, capabilityDetail: {}, health: 0, context: 0, cost: 0, preference: 0 },
    };

    const excluded = (reason: string): CandidateScore => ({ ...base, excluded: reason });

    // 1. blocklist
    if (blocklist.has(status.id)) {
      results.push(excluded("blocklisted by user preference"));
      continue;
    }
    // 2. agent providers only make sense for research
    if (meta.kind === "agent" && taskType !== "research") {
      results.push(excluded("agent provider is only applicable to research tasks"));
      continue;
    }
    // 3. configuration / health
    if (!status.configured || status.health === "unconfigured") {
      results.push(excluded("not configured"));
      continue;
    }
    if (UNHEALTHY.has(status.health)) {
      results.push(excluded(`unavailable (${status.health})`));
      continue;
    }

    const best = pickBestModel(meta.models, weights, longContext, requiredContextTokens);
    if (!best) {
      results.push(excluded("no models available"));
      continue;
    }

    // 4. context window.
    let context = 2;
    if (!best.fits) {
      results.push(
        ({ ...base, model: best.model.id, excluded: "context window too small" }) as CandidateScore,
      );
      continue;
    }

    // 5. cost.
    const cost = combinedCost(best.model);
    if (prefs.maxCostUsdPerMTok !== undefined && cost > prefs.maxCostUsdPerMTok) {
      results.push(
        ({ ...base, model: best.model.id, excluded: "exceeds maximum cost preference" }) as CandidateScore,
      );
      continue;
    }
    const costScore = cost <= 0 ? 1.5 : 1.5 * Math.max(0, 1 - cost / COST_CAP_USD_PER_MTOK);

    // 6. health.
    const health = status.health === "healthy" ? 3 : 1;

    // 7. preference.
    let preference = 0;
    const index = preferredOrder.indexOf(status.id);
    if (index >= 0) preference += 2 - index * 0.25;
    if (preferredOrder[0] === status.id) preference += 1;

    const score = best.capability + health + context + costScore + preference;

    results.push({
      providerId: status.id,
      model: best.model.id,
      score,
      breakdown: {
        capability: best.capability,
        capabilityDetail: best.detail,
        health,
        context,
        cost: costScore,
        preference,
      },
    });
  }

  results.sort((a, b) => {
    const aExcluded = a.excluded !== undefined;
    const bExcluded = b.excluded !== undefined;
    if (aExcluded !== bExcluded) return aExcluded ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    return a.providerId < b.providerId ? -1 : 1;
  });

  return results;
}

/** The highest-scoring non-excluded candidate, or null when none are viable. */
export function selectProvider(input: SelectionInput): CandidateScore | null {
  const ranked = rankProviders(input);
  return ranked.find((candidate) => candidate.excluded === undefined) ?? null;
}

/** Human-readable justification for a candidate, surfaced in the timeline. */
export function explainSelection(candidate: CandidateScore): string {
  const { breakdown } = candidate;
  if (candidate.excluded) {
    return `${candidate.providerId} was excluded: ${candidate.excluded}`;
  }
  const parts = [
    `capability ${breakdown.capability.toFixed(2)}`,
    `health ${breakdown.health}`,
    `context ${breakdown.context}`,
    `cost ${breakdown.cost.toFixed(2)}`,
    `preference ${breakdown.preference.toFixed(2)}`,
  ];
  return `${candidate.providerId} (${candidate.model}) scored ${candidate.score.toFixed(2)} [${parts.join(", ")}]`;
}
