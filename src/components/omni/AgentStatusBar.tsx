import { Activity, ArrowLeftRight, ShieldCheck, TerminalSquare } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatRelative, roleLabel } from "@/lib/omni";
import { cn } from "@/lib/utils";
import type { AgentActivity } from "@shared/types";

interface AgentStatusBarProps {
  activities: AgentActivity[];
  onToggleTerminal?: () => void;
  terminalOpen?: boolean;
  className?: string;
}

/**
 * Bottom status bar: a running read-out of the most recent agent activity plus
 * counters for handoffs and approval requests.
 */
export function AgentStatusBar({ activities, onToggleTerminal, terminalOpen, className }: AgentStatusBarProps) {
  const sorted = [...activities].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const latest = sorted[0] ?? null;
  const handoffs = activities.filter((a) => a.type === "handoff").length;
  const approvals = activities.filter((a) => a.type === "approval_requested").length;
  const running = activities.some(
    (a) => a.type === "task_started" && !activities.some((b) => b.taskId === a.taskId && b.type === "task_completed"),
  );

  return (
    <div
      className={cn(
        "flex h-7 shrink-0 items-center gap-3 border-t border-omni-border/15 bg-omni-panel-alt/80 px-3 text-[11px] text-omni-muted",
        className,
      )}
    >
      <span className="flex items-center gap-1.5">
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            running ? "animate-omni-pulse bg-omni-lilac" : "bg-omni-muted/60",
          )}
        />
        <Activity className="h-3 w-3" />
        {running ? "Agents active" : "Agents idle"}
      </span>

      {latest ? (
        <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate">
          <span className="text-omni-muted/50">·</span>
          <span className="truncate">
            <span className="text-omni-text/80">{roleLabel(latest.role)}</span>{" "}
            <span className="text-omni-muted">{latest.message}</span>
          </span>
          <span className="shrink-0 text-omni-muted/50">· {formatRelative(latest.at)}</span>
        </span>
      ) : (
        <span className="flex-1 truncate text-omni-muted/50">No agent activity recorded yet.</span>
      )}

      <span className="hidden shrink-0 items-center gap-3 sm:flex">
        <span className="flex items-center gap-1.5">
          <ArrowLeftRight className="h-3 w-3" />
          {handoffs} handoff{handoffs === 1 ? "" : "s"}
        </span>
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="h-3 w-3" />
          {approvals} request{approvals === 1 ? "" : "s"}
        </span>
      </span>

      {onToggleTerminal ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onToggleTerminal}
              aria-pressed={terminalOpen}
              aria-label="Toggle terminal"
              className={cn(
                "flex h-5 w-5 items-center justify-center rounded transition-colors",
                terminalOpen ? "text-omni-lilac" : "text-omni-muted/70 hover:text-omni-lilac",
              )}
            >
              <TerminalSquare className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs">
            Show / hide terminal
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}
