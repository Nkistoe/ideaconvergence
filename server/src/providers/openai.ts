import type { ProviderMeta } from "@shared/types";
import { createOpenAICompatibleAdapter } from "./openaiCompatible.ts";

const meta: ProviderMeta = {
  id: "openai",
  name: "OpenAI",
  vendor: "OpenAI",
  kind: "chat",
  defaultBaseUrl: "https://api.openai.com/v1",
  docsUrl: "https://platform.openai.com/docs/api-reference/chat",
  authModes: ["apiKey"],
  models: [
    {
      id: "gpt-4o",
      label: "GPT-4o",
      contextWindow: 128_000,
      maxOutputTokens: 16_384,
      capabilities: ["reasoning", "coding", "vision", "long-context"],
      costPerMTokIn: 2.5,
      costPerMTokOut: 10,
    },
    {
      id: "gpt-4o-mini",
      label: "GPT-4o mini",
      contextWindow: 128_000,
      maxOutputTokens: 16_384,
      capabilities: ["coding", "research", "documentation", "long-context"],
      costPerMTokIn: 0.15,
      costPerMTokOut: 0.6,
    },
    {
      id: "o1",
      label: "o1",
      contextWindow: 200_000,
      maxOutputTokens: 100_000,
      capabilities: ["reasoning", "coding", "debugging"],
      costPerMTokIn: 15,
      costPerMTokOut: 60,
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

export const openaiAdapter = createOpenAICompatibleAdapter(meta, {
  baseUrl: "https://api.openai.com/v1",
});
