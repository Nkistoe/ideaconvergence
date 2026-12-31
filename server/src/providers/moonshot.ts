import type { ProviderMeta } from "@shared/types";
import { createOpenAICompatibleAdapter } from "./openaiCompatible.ts";

const meta: ProviderMeta = {
  id: "moonshot",
  name: "Moonshot Kimi",
  vendor: "Moonshot AI",
  kind: "chat",
  defaultBaseUrl: "https://api.moonshot.ai/v1",
  docsUrl: "https://platform.moonshot.ai/docs/api/chat",
  authModes: ["apiKey"],
  models: [
    {
      id: "kimi-k2-0905-preview",
      label: "Kimi K2 (0905)",
      contextWindow: 256_000,
      maxOutputTokens: 16_384,
      capabilities: ["coding", "reasoning", "agentic", "long-context"],
    },
    {
      id: "moonshot-v1-128k",
      label: "Moonshot v1 128k",
      contextWindow: 131_072,
      maxOutputTokens: 8_192,
      capabilities: ["research", "documentation", "long-context"],
    },
  ],
  supports: {
    streaming: true,
    tools: true,
    vision: false,
    jsonMode: true,
    webSearch: true,
    usageReporting: true,
  },
};

export const moonshotAdapter = createOpenAICompatibleAdapter(meta, {
  baseUrl: "https://api.moonshot.ai/v1",
});
