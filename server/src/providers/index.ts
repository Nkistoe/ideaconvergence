/**
 * Public surface of the Omni AI provider layer.
 *
 * Everything the REST layer (and the frontend, via the shared contract) needs is
 * re-exported here so consumers import from `providers/index.ts` only.
 */

export * from "./registry.ts";

export {
  createOpenAICompatibleAdapter,
  recordUsage,
  readUsage,
  configureCredential,
  configViewFor,
  providerStatusFromError,
} from "./openaiCompatible.ts";
export type { OpenAICompatibleDefaults } from "./openaiCompatible.ts";

export { openaiAdapter } from "./openai.ts";
export { anthropicAdapter } from "./anthropic.ts";
export { googleAdapter } from "./google.ts";
export { xaiAdapter } from "./xai.ts";
export { moonshotAdapter } from "./moonshot.ts";
export { qwenAdapter } from "./qwen.ts";
export { zaiAdapter } from "./zai.ts";
export { manusAdapter, manusAgentApi, mapManusStatus, toManusTask } from "./manus.ts";
export type { ManusAgentApi } from "./manus.ts";

export type { ProviderAdapter } from "./types.ts";

export { ProviderError } from "@shared/types";
export type {
  Capability,
  CompletionRequest,
  CompletionResult,
  CompletionUsage,
  ModelInfo,
  ProviderConfigView,
  ProviderFailureKind,
  ProviderHealth,
  ProviderId,
  ProviderMeta,
  ProviderStatus,
  UsageInfo,
  ManusTask,
  ManusTaskStatus,
} from "@shared/types";
