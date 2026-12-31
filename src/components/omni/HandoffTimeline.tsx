import { ArrowLeftRight, ArrowRight, Flag, TriangleAlert } from "lucide-react";

import { formatDate, handoffReasonLabel } from "@/lib/omni";
import { cn } from "@/lib/utils";
import type { HandoffRecord } from "@shared/types";

interface HandoffTimelineProps {
  handoffs: HandoffRecord[];
  onSelectTask?: (taskId: string) => void;
  className?: string;
}

/** Chronological list of provider handoffs, newest first. */
export function HandoffTimeline({ handoffs, onSelectTask, className }: HandoffTimelineProps) {
  const sorted = [...handoffs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  if (sorted.length === 0) {
    return (
      <p className={cn("rounded-2xl border border-dashed border-omni-border/25 px-4 py-8 text-center text-xs text-omni-muted", className)}>
        No handoffs recorded. Tasks were completed by their first provider.
      </p>
    );
  }

  return (
    <ol className={cn("relative space-y-3 border-l border-omni-border/20 pl-5", className)}>
      {sorted.map((handoff) => (
        <li key={handoff.id} className="relative">
          <span className="absolute -left-[26px] top-1 flex h-4 w-4 items-center justify-center rounded-full border border-omni-border/40 bg-omni-panel">
            <ArrowLeftRight className="h-2.5 w-2.5 text-omni-lilac" />
          </span>

          <div className="rounded-2xl border border-omni-border/15 bg-omni-panel/50 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-xs text-omni-text">
                <span className="font-medium">{handoff.fromProvider ?? "—"}</span>
                <ArrowRight className="h-3 w-3 text-omni-muted" />
                <span className="font-medium">{handoff.toProvider ?? "escalated to user"}</span>
              </span>
              <span className="rounded border border-omni-border/25 bg-omni-panel-alt px-1.5 py-0.5 text-[10px] text-omni-lilac">
                {handoffReasonLabel(handoff.reason)}
              </span>
              {handoff.escalated ? (
                <span className="flex items-center gap-1 rounded border border-rose-500/25 bg-rose-500/10 px-1.5 py-0.5 text-[10px] text-rose-300">
                  <TriangleAlert className="h-3 w-3" />
                  Escalated
                </span>
              ) : null}
              <span className="ml-auto text-[10px] text-omni-muted/60">{formatDate(handoff.createdAt)}</span>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-omni-text/90">{handoff.rationale}</p>

            {handoff.attempted.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {handoff.attempted.map((attempt, index) => (
                  <span
                    key={index}
                    title={attempt.outcome}
                    className="rounded border border-omni-border/20 bg-omni-panel-alt px-1.5 py-0.5 text-[10px] text-omni-muted"
                  >
                    {attempt.providerId}: {attempt.outcome}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="mt-2 flex items-center gap-3 text-[10px] text-omni-muted/70">
              <span>Context v{handoff.contextPackageVersion}</span>
              {onSelectTask ? (
                <button
                  type="button"
                  onClick={() => onSelectTask(handoff.taskId)}
                  className="flex items-center gap-1 text-omni-lilac hover:underline"
                >
                  <Flag className="h-3 w-3" />
                  View task
                </button>
              ) : null}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
