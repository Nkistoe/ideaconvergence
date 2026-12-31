import type { ProviderMeta } from "@shared/types";
import { createOpenAICompatibleAdapter } from "./openaiCompatible.ts";

const meta: ProviderMeta = {
  id: "qwen",
  name: "Alibaba Qwen",
  vendor: "Alibaba Cloud",
  kind: "chat",
  defaultBaseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
  docsUrl: "https://www.alibabacloud.com/help/en/model-studio/developer-reference/use-qwen-by-calling-api",
  authModes: ["apiKey"],
  models: [
    {
      id: "qwen3-max",
      label: "Qwen3 Max",
      contextWindow: 262_144,
      maxOutputTokens: 32_768,
      capabilities: ["reasoning", "coding", "research", "long-context"],
    },
    {
      id: "qwen3-coder-plus",
      label: "Qwen3 Coder Plus",
      contextWindow: 262_144,
      maxOutputTokens: 32_768,
      capabilities: ["coding", "debugging", "testing", "agentic"],
    },
    {
      id: "qwen-plus",
      label: "Qwen Plus",
      contextWindow: 131_072,
      maxOutputTokens: 8_192,
      capabilities: ["research", "documentation", "long-context"],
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

export const qwenAdapter = createOpenAICompatibleAdapter(meta, {
  baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
});
