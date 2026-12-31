import type { ProviderMeta } from "@shared/types";
import { createOpenAICompatibleAdapter } from "./openaiCompatible.ts";

const meta: ProviderMeta = {
  id: "zai",
  name: "Z.ai",
  vendor: "Z.ai (Zhipu)",
  kind: "chat",
  defaultBaseUrl: "https://api.z.ai/api/paas/v4",
  docsUrl: "https://docs.z.ai/api-reference/llm/chat-completion",
  authModes: ["apiKey"],
  models: [
    {
      id: "glm-4.6",
      label: "GLM-4.6",
      contextWindow: 200_000,
      maxOutputTokens: 16_384,
      capabilities: ["reasoning", "coding", "agentic", "long-context"],
    },
    {
      id: "glm-4.5-air",
      label: "GLM-4.5 Air",
      contextWindow: 131_072,
      maxOutputTokens: 16_384,
      capabilities: ["coding", "research", "documentation"],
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

export const zaiAdapter = createOpenAICompatibleAdapter(meta, {
  baseUrl: "https://api.z.ai/api/paas/v4",
});
