import { ProviderError, type ProviderFailureKind, type ProviderId } from "@shared/types";
import { CONFIG } from "../config.ts";

export interface HttpJsonOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  /** Vendor name used in error messages. */
  label: string;
}

export interface HttpJsonResult {
  status: number;
  ok: boolean;
  data: unknown;
  text: string;
  headers: Headers;
}

/**
 * Normalise an HTTP status plus vendor error body into one of the failure kinds
 * the handoff engine understands. Vendor APIs disagree wildly about wording, so
 * we check both the status code and a set of well-known message fragments.
 */
export function classifyFailure(
  status: number,
  body: string,
): { kind: ProviderFailureKind; retryAfterMs?: number; message: string } {
  const lower = body.toLowerCase();

  const retryMatch = body.match(/"retry_after"\s*:\s*(\d+(?:\.\d+)?)/i);
  const retryAfterMs = retryMatch ? Math.round(Number(retryMatch[1]) * 1000) : undefined;

  if (status === 401 || status === 403 || lower.includes("invalid_api_key") || lower.includes("unauthorized")) {
    return { kind: "auth_failed", message: "Authentication failed. Check the API key and its permissions." };
  }
  if (
    status === 402 ||
    lower.includes("insufficient_quota") ||
    lower.includes("quota") ||
    lower.includes("credit balance") ||
    lower.includes("billing")
  ) {
    return {
      kind: "quota_exceeded",
      message: "Usage quota exhausted or billing is not enabled for this account.",
      retryAfterMs,
    };
  }
  if (
    status === 429 ||
    lower.includes("rate_limit") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("overloaded")
  ) {
    return {
      kind: "rate_limited",
      message: "Rate limit reached.",
      retryAfterMs: retryAfterMs ?? 60_000,
    };
  }
  if (status === 408 || status === 504 || lower.includes("timeout") || lower.includes("timed out")) {
    return { kind: "timeout", message: "The provider did not respond in time." };
  }
  if (status >= 500) {
    return { kind: "outage", message: "The provider reported a server-side failure.", retryAfterMs: 30_000 };
  }
  return { kind: "outage", message: `Provider returned HTTP ${status}.` };
}

/** Thrown for transport-level failures (DNS, TLS, aborted request). */
export function networkError(providerId: ProviderId, label: string, err: unknown): ProviderError {
  const message = err instanceof Error ? err.message : String(err);
  const aborted = err instanceof Error && (err.name === "AbortError" || /abort/i.test(message));
  return new ProviderError(
    providerId,
    aborted ? "timeout" : "outage",
    `${label}: ${aborted ? "request timed out" : "network request failed"} — ${message}`,
  );
}

/** Perform a JSON HTTP request with a hard timeout, mapping failures to ProviderError. */
export async function httpJson(
  providerId: ProviderId,
  url: string,
  options: HttpJsonOptions,
): Promise<HttpJsonResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? CONFIG.providerTimeoutMs);
  try {
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...(options.headers ?? {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
    const text = await response.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    return { status: response.status, ok: response.ok, data, text, headers: response.headers };
  } catch (err) {
    throw networkError(providerId, options.label, err);
  } finally {
    clearTimeout(timeout);
  }
}

/** Throw a normalised ProviderError when a response indicates failure. */
export function assertOk(providerId: ProviderId, res: HttpJsonResult, label: string): void {
  if (res.ok) return;
  const { kind, message, retryAfterMs } = classifyFailure(res.status, res.text);
  throw new ProviderError(providerId, kind, `${label}: ${message}`, {
    retryAfterMs,
    statusCode: res.status,
  });
}
