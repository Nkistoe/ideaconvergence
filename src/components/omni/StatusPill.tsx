import { Loader2 } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { BackendStatus } from "@/hooks/use-omni";
import { cn } from "@/lib/utils";

interface StatusPillProps {
  status: BackendStatus;
  latencyMs?: number | null;
  label?: string;
  onClick?: () => void;
  className?: string;
}

const STATUS_STYLE: Record<BackendStatus, { dot: string; text: string; ring: string; tip: string }> = {
  checking: {
    dot: "bg-omni-muted",
    text: "text-omni-muted",
    ring: "ring-omni-border/20",
    tip: "Contacting the local backend…",
  },
  reachable: {
    dot: "bg-emerald-400",
    text: "text-emerald-200",
    ring: "ring-emerald-500/25",
    tip: "Local backend reachable.",
  },
  degraded: {
    dot: "bg-amber-400",
    text: "text-amber-200",
    ring: "ring-amber-500/25",
    tip: "Backend responded slowly or with an error — some operations may fail.",
  },
  offline: {
    dot: "bg-rose-500",
    text: "text-rose-200",
    ring: "ring-rose-500/25",
    tip: "Local backend unreachable — start it with `npm run dev:api`.",
  },
};

/**
 * Header status pill: a green/amber/red dot reflecting real backend
 * reachability, plus the workspace label.
 */
export function StatusPill({ status, latencyMs, label = "LOCAL WORKSPACE", onClick, className }: StatusPillProps) {
  const style = STATUS_STYLE[status];
  const tip = latencyMs != null ? `${style.tip} (${latencyMs} ms)` : style.tip;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          className={cn(
            "inline-flex items-center gap-2 rounded-full border border-omni-border/25 bg-omni-panel/80 px-3.5 py-1.5 text-[11px] font-semibold tracking-wider ring-1 transition-colors hover:border-omni-border/40",
            style.ring,
            style.text,
            className,
          )}
        >
          {status === "checking" ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <span className={cn("h-2 w-2 rounded-full", style.dot, status !== "offline" && "animate-omni-pulse")} />
          )}
          {label}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">
        {tip}
      </TooltipContent>
    </Tooltip>
  );
}
