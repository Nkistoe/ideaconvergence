import type { Capability, ProviderId, ProviderMeta, ProviderStatus } from "@shared/types";
import type { ProviderAdapter } from "./types.ts";
import { openaiAdapter } from "./openai.ts";
import { anthropicAdapter } from "./anthropic.ts";
import { googleAdapter } from "./google.ts";
import { xaiAdapter } from "./xai.ts";
import { moonshotAdapter } from "./moonshot.ts";
import { qwenAdapter } from "./qwen.ts";
import { zaiAdapter } from "./zai.ts";
import { manusAdapter } from "./manus.ts";

/** Every configured adapter, keyed by its provider id. */
export const ADAPTERS: Record<ProviderId, ProviderAdapter> = {
  openai: openaiAdapter,
  anthropic: anthropicAdapter,
  google: googleAdapter,
  xai: xaiAdapter,
  moonshot: moonshotAdapter,
  qwen: qwenAdapter,
  zai: zaiAdapter,
  manus: manusAdapter,
};

export function getAdapter(id: ProviderId): ProviderAdapter {
  const adapter = ADAPTERS[id];
  if (!adapter) throw new Error(`Unknown provider: ${id}`);
  return adapter;
}

export function allAdapters(): ProviderAdapter[] {
  return Object.values(ADAPTERS);
}

export function listProviderMeta(): ProviderMeta[] {
  return allAdapters().map((adapter) => adapter.meta);
}

/* ------------------------------------------------------------------ */
/* Health cache                                                       */
/* ------------------------------------------------------------------ */

const HEALTH_TTL_MS = 30_000;

interface CachedHealth {
  status: ProviderStatus;
  at: number;
}

const healthCache = new Map<ProviderId, CachedHealth>();

/**
 * Read (and cache) a provider's health. `healthCheck()` never throws, but we
 * still guard so callers can never observe a rejection.
 */
export async function getProviderStatus(
  id: ProviderId,
  options: { force?: boolean } = {},
): Promise<ProviderStatus> {
  const now = Date.now();
  if (!options.force) {
    const cached = healthCache.get(id);
    if (cached && now - cached.at < HEALTH_TTL_MS) return cached.status;
  }

  const adapter = getAdapter(id);
  let status: ProviderStatus;
  try {
    status = await adapter.healthCheck();
  } catch (err) {
    status = {
      id,
      configured: adapter.isConfigured(),
      health: "outage",
      detail: err instanceof Error ? err.message : String(err),
      checkedAt: new Date().toISOString(),
    };
  }

  healthCache.set(id, { status, at: now });
  return status;
}

/** Probe every provider in parallel. Never rejects. */
export async function listProviderStatuses(): Promise<ProviderStatus[]> {
  const results = await Promise.allSettled(
    allAdapters().map((adapter) => getProviderStatus(adapter.meta.id)),
  );
  return results.map((result, index) => {
    if (result.status === "fulfilled") return result.value;
    const adapter = allAdapters()[index];
    return {
      id: adapter.meta.id,
      configured: adapter.isConfigured(),
      health: "outage" as const,
      detail: result.reason instanceof Error ? result.reason.message : String(result.reason),
      checkedAt: new Date().toISOString(),
    };
  });
}

/** Metadata plus the settings-facing `configured` flag and derived capabilities. */
export function describeProviders(): Array<
  ProviderMeta & { configured: boolean; capabilityTags: Capability[] }
> {
  return allAdapters().map((adapter) => ({
    ...adapter.meta,
    configured: adapter.isConfigured(),
    capabilityTags: Array.from(
      new Set(adapter.meta.models.flatMap((model) => model.capabilities)),
    ),
  }));
}
