import { Files, Network, Settings, ShieldCheck, Sparkles } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface RailButton {
  key: string;
  label: string;
  icon: LucideIcon;
  active?: boolean;
  onClick: () => void;
}

interface IdeRailProps {
  explorerOpen: boolean;
  aiOpen: boolean;
  onToggleExplorer: () => void;
  onToggleAi: () => void;
  onNavigate: (path: string) => void;
  className?: string;
}

/** Narrow vertical icon rail on the left edge of the workspace. */
export function IdeRail({ explorerOpen, aiOpen, onToggleExplorer, onToggleAi, onNavigate, className }: IdeRailProps) {
  const buttons: RailButton[] = [
    { key: "explorer", label: "Explorer", icon: Files, active: explorerOpen, onClick: onToggleExplorer },
    { key: "ai", label: "Omni AI assistant", icon: Sparkles, active: aiOpen, onClick: onToggleAi },
    { key: "flow", label: "Omni Flow", icon: Network, onClick: () => onNavigate("/flow") },
    { key: "approvals", label: "Approval centre", icon: ShieldCheck, onClick: () => onNavigate("/approvals") },
    { key: "settings", label: "Settings", icon: Settings, onClick: () => onNavigate("/settings") },
  ];

  return (
    <nav
      className={cn(
        "flex w-12 shrink-0 flex-col items-center gap-1 border-r border-omni-border/15 bg-omni-panel-alt/60 py-2",
        className,
      )}
      aria-label="Workspace"
    >
      {buttons.map((button) => {
        const Icon = button.icon;
        return (
          <Tooltip key={button.key}>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={button.onClick}
                aria-label={button.label}
                aria-pressed={button.active}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-lg transition-colors",
                  button.active
                    ? "bg-omni-violet/15 text-omni-lilac"
                    : "text-omni-muted/60 hover:bg-omni-violet/10 hover:text-omni-lilac",
                )}
              >
                <Icon className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" className="text-xs">
              {button.label}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}
