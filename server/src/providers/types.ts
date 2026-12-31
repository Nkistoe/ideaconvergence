import type {
  CompletionRequest,
  CompletionResult,
  ProviderConfigView,
  ProviderId,
  ProviderMeta,
  ProviderStatus,
} from "@shared/types";

/**
 * The provider adapter contract.
 *
 * Every AI vendor is implemented as a self-contained adapter behind this
 * interface. Adding or removing a provider must never require changes outside
 * `server/src/providers/` plus one registry entry.
 */
export interface ProviderAdapter {
  readonly meta: ProviderMeta;

  /** True when credentials exist for this provider. */
  isConfigured(): boolean;

  /** Non-secret view of the stored configuration, for the settings screen. */
  configView(): ProviderConfigView;

  /** Persist credentials. Passing `null` for `apiKey` clears the key. */
  configure(options: {
    apiKey?: string | null;
    baseUrl?: string;
    defaultModel?: string;
    extra?: Record<string, string>;
  }): void;

  clear(): void;

  /**
   * Attempt a lightweight authenticated call to determine reachability.
   * Must never throw — failures are reported as a `ProviderStatus` with a
   * non-`healthy` health value.
   */
  healthCheck(): Promise<ProviderStatus>;

  /**
   * Run a completion. Implementations must translate vendor error payloads into
   * `ProviderError` with a normalised `kind` so the handoff engine can react.
   */
  complete(request: CompletionRequest): Promise<CompletionResult>;

  /** Local usage counters maintained by the adapter. */
  usage(): Promise<ProviderStatus["usage"]>;
}

export type { CompletionRequest, CompletionResult, ProviderId, ProviderMeta, ProviderStatus };
