import type { ProviderHealth } from "@shared/types";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { HEALTH_META } from "@/lib/omni";
import { cn } from "@/lib/utils";

interface HealthBadgeProps {
  health: ProviderHealth;
  detail?: string;
  retryAfterMs?: number;
  className?: string;
}

/** Small coloured badge for a provider health value, with an explanatory tooltip. */
export function HealthBadge({ health, detail, retryAfterMs, className }: HealthBadgeProps) {
  const meta = HEALTH_META[health] ?? HEALTH_META.unconfigured;
  const tooltipParts = [detail].filter(Boolean) as string[];
  if (retryAfterMs) tooltipParts.push(`Retry in ~${Math.ceil(retryAfterMs / 1000)}s`);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
            meta.badge,
            className,
          )}
        >
          <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
          {meta.label}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs text-xs">
        {tooltipParts.length > 0 ? tooltipParts.join(" — ") : meta.label}
      </TooltipContent>
    </Tooltip>
  );
}
