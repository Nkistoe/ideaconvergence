import type {
  CompletionRequest,
  CompletionResult,
  ProviderMeta,
  ProviderStatus,
} from "@shared/types";
import { ProviderError } from "@shared/types";
import {
  configureCredential,
  configViewFor,
  providerStatusFromError,
  readUsage,
  recordUsage,
} from "./openaiCompatible.ts";
import { deleteCredential, getCredential, isConfigured } from "../security/secrets.ts";
import { assertOk, httpJson } from "./http.ts";
import type { ProviderAdapter } from "./types.ts";

const meta: ProviderMeta = {
  id: "anthropic",
  name: "Anthropic Claude",
  vendor: "Anthropic",
  kind: "chat",
  defaultBaseUrl: "https://api.anthropic.com/v1",
  docsUrl: "https://docs.anthropic.com/en/api/messages",
  authModes: ["apiKey"],
  models: [
    {
      id: "claude-sonnet-4-5",
      label: "Claude Sonnet 4.5",
      contextWindow: 200_000,
      maxOutputTokens: 64_000,
      capabilities: ["reasoning", "coding", "agentic", "long-context"],
    },
    {
      id: "claude-opus-4-1",
      label: "Claude Opus 4.1",
      contextWindow: 200_000,
      maxOutputTokens: 32_000,
      capabilities: ["reasoning", "research", "debugging", "long-context"],
    },
    {
      id: "claude-haiku-4-5",
      label: "Claude Haiku 4.5",
      contextWindow: 200_000,
      maxOutputTokens: 32_000,
      capabilities: ["coding", "documentation", "testing"],
    },
  ],
  supports: {
    streaming: true,
    tools: true,
    vision: true,
    jsonMode: true,
    webSearch: true,
    usageReporting: true,
  },
};

const ANTHROPIC_VERSION = "2023-06-01";

interface AnthropicResponse {
  content?: Array<{ text?: string }>;
  usage?: { input_tokens?: number; output_tokens?: number };
  stop_reason?: string;
}

function nativeHeaders(apiKey: string): Record<string, string> {
  return { "x-api-key": apiKey, "anthropic-version": ANTHROPIC_VERSION };
}

function baseUrl(): string {
  const cred = getCredential("anthropic");
  return (cred?.baseUrl?.trim() || meta.defaultBaseUrl!).replace(/\/+$/, "");
}

export const anthropicAdapter: ProviderAdapter = {
  meta,

  isConfigured: () => isConfigured("anthropic"),

  configView: () => configViewFor(meta, meta.defaultBaseUrl!),

  configure: (options) => configureCredential("anthropic", options),

  clear: () => deleteCredential("anthropic"),

  async healthCheck(): Promise<ProviderStatus> {
    const checkedAt = new Date().toISOString();
    if (!isConfigured("anthropic")) {
      return {
        id: "anthropic",
        configured: false,
        health: "unconfigured",
        detail: "No credentials stored for this provider.",
        checkedAt,
      };
    }
    const cred = getCredential("anthropic");
    const started = Date.now();
    try {
      const res = await httpJson("anthropic", `${baseUrl()}/models`, {
        method: "GET",
        headers: nativeHeaders(cred?.apiKey ?? ""),
        label: meta.name,
      });
      assertOk("anthropic", res, meta.name);
      return {
        id: "anthropic",
        configured: true,
        health: "healthy",
        checkedAt,
        latencyMs: Date.now() - started,
        usage: readUsage("anthropic"),
      };
    } catch (err) {
      return providerStatusFromError("anthropic", err, checkedAt);
    }
  },

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const cred = getCredential("anthropic");
    if (!cred?.apiKey) {
      throw new ProviderError("anthropic", "auth_failed", `${meta.name}: no API key configured.`);
    }

    const model = request.model ?? cred.defaultModel ?? meta.models[0].id;
    const systemParts = request.messages.filter((m) => m.role === "system").map((m) => m.content);
    const messages = request.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));

    const body: Record<string, unknown> = {
      model,
      max_tokens: request.maxTokens ?? 4_096,
      messages,
    };
    if (systemParts.length > 0) body.system = systemParts.join("\n\n");
    if (request.temperature !== undefined) body.temperature = request.temperature;

    const res = await httpJson("anthropic", `${baseUrl()}/messages`, {
      method: "POST",
      headers: nativeHeaders(cred.apiKey),
      body,
      label: meta.name,
    });
    assertOk("anthropic", res, meta.name);

    const data = res.data as AnthropicResponse;
    const tokensIn = data?.usage?.input_tokens ?? 0;
    const tokensOut = data?.usage?.output_tokens ?? 0;
    recordUsage("anthropic", tokensIn, tokensOut);

    return {
      providerId: "anthropic",
      model,
      text: data?.content?.[0]?.text ?? "",
      usage: { in: tokensIn, out: tokensOut },
      finishReason: data?.stop_reason,
    };
  },

  usage: async () => readUsage("anthropic"),
};
