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
  id: "google",
  name: "Google Gemini",
  vendor: "Google",
  kind: "chat",
  defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
  docsUrl: "https://ai.google.dev/api/generate-content",
  authModes: ["apiKey"],
  models: [
    {
      id: "gemini-2.5-pro",
      label: "Gemini 2.5 Pro",
      contextWindow: 1_048_576,
      maxOutputTokens: 65_536,
      capabilities: ["reasoning", "coding", "vision", "long-context"],
    },
    {
      id: "gemini-2.5-flash",
      label: "Gemini 2.5 Flash",
      contextWindow: 1_048_576,
      maxOutputTokens: 65_536,
      capabilities: ["coding", "research", "vision", "long-context"],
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

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
}

function baseUrl(): string {
  const cred = getCredential("google");
  return (cred?.baseUrl?.trim() || meta.defaultBaseUrl!).replace(/\/+$/, "");
}

export const googleAdapter: ProviderAdapter = {
  meta,

  isConfigured: () => isConfigured("google"),

  configView: () => configViewFor(meta, meta.defaultBaseUrl!),

  configure: (options) => configureCredential("google", options),

  clear: () => deleteCredential("google"),

  async healthCheck(): Promise<ProviderStatus> {
    const checkedAt = new Date().toISOString();
    if (!isConfigured("google")) {
      return {
        id: "google",
        configured: false,
        health: "unconfigured",
        detail: "No credentials stored for this provider.",
        checkedAt,
      };
    }
    const cred = getCredential("google");
    const started = Date.now();
    try {
      const url = `${baseUrl()}/models?key=${encodeURIComponent(cred?.apiKey ?? "")}`;
      const res = await httpJson("google", url, { method: "GET", label: meta.name });
      assertOk("google", res, meta.name);
      return {
        id: "google",
        configured: true,
        health: "healthy",
        checkedAt,
        latencyMs: Date.now() - started,
        usage: readUsage("google"),
      };
    } catch (err) {
      return providerStatusFromError("google", err, checkedAt);
    }
  },

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const cred = getCredential("google");
    if (!cred?.apiKey) {
      throw new ProviderError("google", "auth_failed", `${meta.name}: no API key configured.`);
    }

    const model = request.model ?? cred.defaultModel ?? meta.models[0].id;
    const contents = request.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));
    const systemParts = request.messages.filter((m) => m.role === "system").map((m) => m.content);

    const body: Record<string, unknown> = { contents };
    if (systemParts.length > 0) {
      body.systemInstruction = { parts: [{ text: systemParts.join("\n\n") }] };
    }
    if (request.temperature !== undefined) {
      body.generationConfig = { temperature: request.temperature };
    }

    const url = `${baseUrl()}/models/${model}:generateContent?key=${encodeURIComponent(cred.apiKey)}`;
    const res = await httpJson("google", url, { method: "POST", body, label: meta.name });
    assertOk("google", res, meta.name);

    const data = res.data as GeminiResponse;
    const candidate = data?.candidates?.[0];
    const text = (candidate?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    const tokensIn = data?.usageMetadata?.promptTokenCount ?? 0;
    const tokensOut = data?.usageMetadata?.candidatesTokenCount ?? 0;
    recordUsage("google", tokensIn, tokensOut);

    return {
      providerId: "google",
      model,
      text,
      usage: { in: tokensIn, out: tokensOut },
      finishReason: candidate?.finishReason,
    };
  },

  usage: async () => readUsage("google"),
};
