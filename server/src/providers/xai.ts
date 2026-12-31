import type { ProviderMeta } from "@shared/types";
import { createOpenAICompatibleAdapter } from "./openaiCompatible.ts";

const meta: ProviderMeta = {
  id: "xai",
  name: "xAI Grok",
  vendor: "xAI",
  kind: "chat",
  defaultBaseUrl: "https://api.x.ai/v1",
  docsUrl: "https://docs.x.ai/docs/api-reference",
  authModes: ["apiKey"],
  models: [
    {
      id: "grok-4",
      label: "Grok 4",
      contextWindow: 256_000,
      maxOutputTokens: 16_384,
      capabilities: ["reasoning", "coding", "research", "long-context"],
      costPerMTokIn: 3,
      costPerMTokOut: 15,
    },
    {
      id: "grok-3",
      label: "Grok 3",
      contextWindow: 131_072,
      maxOutputTokens: 16_384,
      capabilities: ["reasoning", "coding", "long-context"],
      costPerMTokIn: 3,
      costPerMTokOut: 15,
    },
    {
      id: "grok-3-mini",
      label: "Grok 3 mini",
      contextWindow: 131_072,
      maxOutputTokens: 16_384,
      capabilities: ["reasoning", "coding", "documentation"],
      costPerMTokIn: 0.3,
      costPerMTokOut: 0.5,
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

export const xaiAdapter = createOpenAICompatibleAdapter(meta, {
  baseUrl: "https://api.x.ai/v1",
});
