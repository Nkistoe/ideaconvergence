import { RefreshCw, ServerCrash } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

interface OfflineBannerProps {
  error?: ApiError | Error | null;
  title?: string;
  onRetry?: () => void;
  className?: string;
}

/**
 * Explicit offline / error banner. Rendered whenever a request fails so the
 * user is told the truth (backend down, or a real API error) rather than shown
 * placeholder data.
 */
export function OfflineBanner({ error, title, onRetry, className }: OfflineBannerProps) {
  const apiError = error instanceof ApiError ? error : null;
  const message = apiError?.message ?? (error instanceof Error ? error.message : null);

  const heading =
    title ?? (apiError?.isOffline ? "Local backend unreachable" : apiError ? "Something went wrong" : "Request failed");

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col gap-3 rounded-2xl border border-rose-500/25 bg-rose-500/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300">
          <ServerCrash className="h-4 w-4" />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-rose-200">{heading}</p>
          <p className="text-xs leading-relaxed text-rose-200/80">
            {message ?? "Start the backend with `npm run dev:api`."}
          </p>
          {apiError && apiError.status > 0 ? (
            <p className="font-mono text-[11px] text-rose-200/60">
              HTTP {apiError.status}
              {apiError.code ? ` · ${apiError.code}` : ""}
              {apiError.detail ? ` · ${apiError.detail}` : ""}
            </p>
          ) : null}
        </div>
      </div>
      {onRetry ? (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="shrink-0 border-rose-500/30 bg-transparent text-rose-200 hover:bg-rose-500/10 hover:text-rose-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </Button>
      ) : null}
    </div>
  );
}
