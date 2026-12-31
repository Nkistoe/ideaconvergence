/**
 * Shared data-loading hooks for the Omni Dev UI.
 *
 * These wrap the typed API client with abortable requests, optional polling
 * and a uniform `{ data, error, loading, reload }` shape so pages render an
 * explicit loading / offline / error state instead of fabricating data.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, checkHealth } from "@/lib/api";
import type { SystemInfo } from "@shared/types";

export interface AsyncState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  /** Re-run the request now. */
  reload: () => void;
  /** Apply a local optimistic update without refetching. */
  setData: (updater: T | ((prev: T | null) => T | null)) => void;
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof Error) return new ApiError(-1, error.message);
  return new ApiError(-1, String(error));
}

/**
 * Load a resource, re-running whenever `deps` change. Pass `pollMs` to keep it
 * fresh on an interval.
 */
export function useAsync<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  deps: unknown[] = [],
  options: { pollMs?: number; enabled?: boolean } = {},
): AsyncState<T> {
  const enabled = options.enabled !== false;
  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [nonce, setNonce] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const run = async () => {
      try {
        const result = await fetcherRef.current(controller.signal);
        if (!active) return;
        setDataState(result);
        setError(null);
      } catch (err) {
        if (!active) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(toApiError(err));
      } finally {
        if (active) setLoading(false);
      }
      if (active && options.pollMs) timer = setTimeout(run, options.pollMs);
    };

    setLoading(true);
    void run();

    return () => {
      active = false;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, nonce, ...deps]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((updater: T | ((prev: T | null) => T | null)) => {
    setDataState((prev) => (typeof updater === "function" ? (updater as (p: T | null) => T | null)(prev) : updater));
  }, []);

  return { data, error, loading, reload, setData };
}

export type BackendStatus = "checking" | "reachable" | "degraded" | "offline";

export interface HealthState {
  status: BackendStatus;
  info: SystemInfo | null;
  error: ApiError | null;
  latencyMs: number | null;
  /** Timestamp of the last successful probe. */
  lastChecked: number | null;
  refresh: () => void;
}

const DEGRADED_LATENCY_MS = 1500;

/** Poll `/api/system/info` and derive a tri-state reachability. */
export function useHealth(intervalMs = 15_000): HealthState {
  const [status, setStatus] = useState<BackendStatus>("checking");
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [lastChecked, setLastChecked] = useState<number | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const controller = new AbortController();

    const probe = async () => {
      const started = performance.now();
      try {
        const result = await checkHealth(controller.signal);
        if (!active) return;
        const latency = Math.round(performance.now() - started);
        setInfo(result);
        setError(null);
        setLatencyMs(latency);
        setLastChecked(Date.now());
        setStatus(latency >= DEGRADED_LATENCY_MS ? "degraded" : "reachable");
      } catch (err) {
        if (!active) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        const apiError = toApiError(err);
        setError(apiError);
        setLatencyMs(null);
        setLastChecked(Date.now());
        setStatus(apiError.isOffline ? "offline" : "degraded");
      }
      if (active) timer = setTimeout(probe, intervalMs);
    };

    void probe();
    return () => {
      active = false;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [intervalMs, nonce]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  return { status, info, error, latencyMs, lastChecked, refresh };
}
