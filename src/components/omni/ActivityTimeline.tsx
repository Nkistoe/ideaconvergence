import { useMemo, useState } from "react";
import {
  Activity,
  ArrowLeftRight,
  CheckCircle2,
  CircleDashed,
  Flag,
  GitCommitHorizontal,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatRelative, roleLabel } from "@/lib/omni";
import { cn } from "@/lib/utils";
import type { AgentActivity, AgentRole, ProviderId } from "@shared/types";

interface ActivityTimelineProps {
  activities: AgentActivity[];
  className?: string;
}

const ALL = "__all__";

const TYPE_META: Record<AgentActivity["type"], { icon: LucideIcon; className: string }> = {
  task_started: { icon: Activity, className: "text-sky-300" },
  task_completed: { icon: CheckCircle2, className: "text-emerald-300" },
  task_failed: { icon: XCircle, className: "text-rose-300" },
  handoff: { icon: ArrowLeftRight, className: "text-amber-300" },
  approval_requested: { icon: Flag, className: "text-amber-300" },
  approval_decided: { icon: ShieldCheck, className: "text-emerald-300" },
  checkpoint: { icon: GitCommitHorizontal, className: "text-omni-lilac" },
  note: { icon: CircleDashed, className: "text-omni-muted" },
};

/** Reverse-chronological agent activity feed, filterable by role and provider. */
export function ActivityTimeline({ activities, className }: ActivityTimelineProps) {
  const [role, setRole] = useState<string>(ALL);
  const [provider, setProvider] = useState<string>(ALL);

  const roles = useMemo(
    () => Array.from(new Set(activities.map((a) => a.role))).sort() as AgentRole[],
    [activities],
  );
  const providers = useMemo(
    () => Array.from(new Set(activities.map((a) => a.providerId).filter(Boolean))) as ProviderId[],
    [activities],
  );

  const filtered = useMemo(
    () =>
      [...activities]
        .filter((a) => (role === ALL ? true : a.role === role))
        .filter((a) => (provider === ALL ? true : a.providerId === provider))
        .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
    [activities, role, provider],
  );

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger className="h-8 w-44 border-omni-border/25 bg-omni-panel-alt/70 text-xs text-omni-text">
            <SelectValue placeholder="All roles" />
          </SelectTrigger>
          <SelectContent className="border-omni-border/25 bg-omni-panel">
            <SelectItem value={ALL} className="text-xs">
              All roles
            </SelectItem>
            {roles.map((item) => (
              <SelectItem key={item} value={item} className="text-xs">
                {roleLabel(item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={provider} onValueChange={setProvider}>
          <SelectTrigger className="h-8 w-44 border-omni-border/25 bg-omni-panel-alt/70 text-xs text-omni-text">
            <SelectValue placeholder="All providers" />
          </SelectTrigger>
          <SelectContent className="border-omni-border/25 bg-omni-panel">
            <SelectItem value={ALL} className="text-xs">
              All providers
            </SelectItem>
            {providers.map((item) => (
              <SelectItem key={item} value={item} className="text-xs">
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <span className="ml-auto text-[11px] text-omni-muted">
          {filtered.length} of {activities.length} events
        </span>
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-omni-border/25 px-4 py-8 text-center text-xs text-omni-muted">
          No activity matches these filters.
        </p>
      ) : (
        <ol className="relative space-y-2.5 border-l border-omni-border/20 pl-5">
          {filtered.map((event) => {
            const meta = TYPE_META[event.type] ?? TYPE_META.note;
            const Icon = meta.icon;
            return (
              <li key={event.id} className="relative">
                <span className="absolute -left-[26px] top-1 flex h-4 w-4 items-center justify-center rounded-full border border-omni-border/40 bg-omni-panel">
                  <Icon className={cn("h-2.5 w-2.5", meta.className)} />
                </span>
                <div className="rounded-xl border border-omni-border/12 bg-omni-panel/40 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-medium text-omni-text">{roleLabel(event.role)}</span>
                    {event.providerId ? (
                      <span className="rounded border border-omni-border/20 bg-omni-panel-alt px-1.5 py-0.5 text-[10px] text-omni-muted">
                        {event.providerId}
                      </span>
                    ) : null}
                    <span className="ml-auto text-[10px] text-omni-muted/60">{formatRelative(event.at)}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-omni-text/85">{event.message}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
