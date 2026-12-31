import type {
  CompletionRequest,
  CompletionResult,
  ProviderConfigView,
  ProviderHealth,
  ProviderId,
  ProviderMeta,
  ProviderStatus,
  UsageInfo,
} from "@shared/types";
import { ProviderError } from "@shared/types";
import type { CredentialRecord } from "../security/secrets.ts";
import {
  credentialStorageKind,
  deleteCredential,
  getCredential,
  isConfigured,
  mask,
  setCredential,
} from "../security/secrets.ts";
import { assertOk, httpJson } from "./http.ts";
import type { ProviderAdapter } from "./types.ts";

/* ------------------------------------------------------------------ */
/* Local usage counters                                               */
/* ------------------------------------------------------------------ */

interface UsageCounter {
  requests: number;
  tokensIn: number;
  tokensOut: number;
}

/**
 * Process-local usage counters. Vendors rarely expose a cheap usage endpoint,
 * so the adapter tracks what it has actually spent since app start.
 */
const usageCounters = new Map<ProviderId, UsageCounter>();

export function recordUsage(id: ProviderId, tokensIn: number, tokensOut: number): void {
  const counter = usageCounters.get(id) ?? { requests: 0, tokensIn: 0, tokensOut: 0 };
  counter.requests += 1;
  counter.tokensIn += tokensIn;
  counter.tokensOut += tokensOut;
  usageCounters.set(id, counter);
}

export function readUsage(id: ProviderId): UsageInfo {
  const counter = usageCounters.get(id) ?? { requests: 0, tokensIn: 0, tokensOut: 0 };
  return {
    requests: counter.requests,
    tokensIn: counter.tokensIn,
    tokensOut: counter.tokensOut,
    note: "Local counters since app start.",
  };
}

/* ------------------------------------------------------------------ */
/* Shared credential / status helpers                                 */
/* ------------------------------------------------------------------ */

/** Merge an update onto the stored credential record for a provider. */
export function configureCredential(
  providerId: ProviderId,
  options: {
    apiKey?: string | null;
    baseUrl?: string;
    defaultModel?: string;
    extra?: Record<string, string>;
  },
): void {
  const existing = getCredential(providerId) ?? {};
  const next: CredentialRecord = { ...existing };

  if (options.apiKey !== undefined) {
    if (options.apiKey === null) delete next.apiKey;
    else next.apiKey = options.apiKey;
  }
  if (options.baseUrl !== undefined) next.baseUrl = options.baseUrl;
  if (options.defaultModel !== undefined) next.defaultModel = options.defaultModel;
  if (options.extra !== undefined) next.extra = { ...(existing.extra ?? {}), ...options.extra };

  setCredential(providerId, next);
}

/** Non-secret configuration view for the settings screen. */
export function configViewFor(meta: ProviderMeta, fallbackBaseUrl: string): ProviderConfigView {
  const cred = getCredential(meta.id);
  return {
    id: meta.id,
    configured: isConfigured(meta.id),
    maskedKey: mask(cred?.apiKey),
    baseUrl: cred?.baseUrl ?? fallbackBaseUrl,
    defaultModel: cred?.defaultModel,
    inKeychain: credentialStorageKind() === "keychain",
  };
}

/** Turn any thrown value into a non-throwing ProviderStatus. */
export function providerStatusFromError(
  providerId: ProviderId,
  err: unknown,
  checkedAt: string,
): ProviderStatus {
  if (err instanceof ProviderError) {
    const health: ProviderHealth = err.kind;
    return {
      id: providerId,
      configured: true,
      health,
      detail: err.message,
      retryAfterMs: err.retryAfterMs,
      checkedAt,
    };
  }
  const message = err instanceof Error ? err.message : String(err);
  return { id: providerId, configured: true, health: "outage", detail: message, checkedAt };
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function stripUndefined(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

interface OpenAIChatResponse {
  choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

export interface OpenAICompatibleDefaults {
  baseUrl: string;
  modelsPath?: string;
  chatPath?: string;
  healthProbe?: (adapter: ProviderAdapter) => Promise<ProviderStatus>;
}

/**
 * Build a `ProviderAdapter` for any vendor that speaks the OpenAI
 * `/chat/completions` wire format. Most current vendors do, so this keeps each
 * adapter file down to a metadata block plus a handful of overrides.
 */
export function createOpenAICompatibleAdapter(
  meta: ProviderMeta,
  defaults: OpenAICompatibleDefaults,
): ProviderAdapter {
  function resolveBaseUrl(): string {
    const cred = getCredential(meta.id);
    return (cred?.baseUrl?.trim() || defaults.baseUrl).replace(/\/+$/, "");
  }

  const adapter: ProviderAdapter = {
    meta,

    isConfigured: () => isConfigured(meta.id),

    configView: () => configViewFor(meta, defaults.baseUrl),

    configure: (options) => configureCredential(meta.id, options),

    clear: () => deleteCredential(meta.id),

    async healthCheck(): Promise<ProviderStatus> {
      const checkedAt = new Date().toISOString();

      if (!isConfigured(meta.id)) {
        return {
          id: meta.id,
          configured: false,
          health: "unconfigured",
          detail: "No credentials stored for this provider.",
          checkedAt,
        };
      }

      if (defaults.healthProbe) {
        try {
          return await defaults.healthProbe(adapter);
        } catch (err) {
          return providerStatusFromError(meta.id, err, checkedAt);
        }
      }

      const cred = getCredential(meta.id);
      const started = Date.now();
      try {
        const res = await httpJson(meta.id, `${resolveBaseUrl()}${defaults.modelsPath ?? "/models"}`, {
          method: "GET",
          headers: { authorization: `Bearer ${cred?.apiKey ?? cred?.extra?.accessToken ?? ""}` },
          label: meta.name,
        });
        assertOk(meta.id, res, meta.name);
        return {
          id: meta.id,
          configured: true,
          health: "healthy",
          checkedAt,
          latencyMs: Date.now() - started,
          usage: await adapter.usage(),
        };
      } catch (err) {
        return providerStatusFromError(meta.id, err, checkedAt);
      }
    },

    async complete(request: CompletionRequest): Promise<CompletionResult> {
      const cred = getCredential(meta.id);
      if (!cred?.apiKey) {
        throw new ProviderError(meta.id, "auth_failed", `${meta.name}: no API key configured.`);
      }

      const model = request.model ?? cred.defaultModel ?? meta.models[0].id;
      const body = stripUndefined({
        model,
        messages: request.messages,
        temperature: request.temperature,
        max_tokens: request.maxTokens,
        response_format: request.json ? { type: "json_object" } : undefined,
      });

      const res = await httpJson(meta.id, `${resolveBaseUrl()}${defaults.chatPath ?? "/chat/completions"}`, {
        method: "POST",
        headers: { authorization: `Bearer ${cred.apiKey}` },
        body,
        label: meta.name,
      });
      assertOk(meta.id, res, meta.name);

      const data = res.data as OpenAIChatResponse;
      const choice = data?.choices?.[0];
      const tokensIn = data?.usage?.prompt_tokens ?? 0;
      const tokensOut = data?.usage?.completion_tokens ?? 0;
      recordUsage(meta.id, tokensIn, tokensOut);

      return {
        providerId: meta.id,
        model,
        text: choice?.message?.content ?? "",
        usage: { in: tokensIn, out: tokensOut },
        finishReason: choice?.finish_reason,
      };
    },

    usage: async () => readUsage(meta.id),
  };

  return adapter;
}
