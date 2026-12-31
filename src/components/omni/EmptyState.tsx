import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";

import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/**
 * A neutral, honest empty state. Used whenever a resource legitimately has no
 * data (as opposed to failing to load, which gets an error state instead).
 */
export function EmptyState({ icon: Icon = Inbox, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-omni-border/25 bg-omni-panel-alt/50 px-6 py-12 text-center",
        className,
      )}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-omni-border/25 bg-omni-violet/10 text-omni-lilac">
        <Icon className="h-5 w-5" />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-omni-text">{title}</p>
        {description ? <p className="mx-auto max-w-md text-xs leading-relaxed text-omni-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
