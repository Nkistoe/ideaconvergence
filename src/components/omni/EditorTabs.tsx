import { FileCode2, FileText, MoreHorizontal, Play, Columns2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { fileChipLabel } from "@/lib/omni";
import { cn } from "@/lib/utils";

export interface EditorTab {
  path: string;
  dirty: boolean;
}

interface EditorTabsProps {
  tabs: EditorTab[];
  activePath: string | null;
  diffMode: boolean;
  onSelect: (path: string) => void;
  onClose: (path: string) => void;
  onCloseOthers: (path: string) => void;
  onCloseAll: () => void;
  onSave: () => void;
  onRevert: () => void;
  onToggleDiff: () => void;
  onToggleTerminal: () => void;
  terminalOpen: boolean;
  className?: string;
}

/** Editor tab strip with per-tab dirty indicators and file actions. */
export function EditorTabs({
  tabs,
  activePath,
  diffMode,
  onSelect,
  onClose,
  onCloseOthers,
  onCloseAll,
  onSave,
  onRevert,
  onToggleDiff,
  onToggleTerminal,
  terminalOpen,
  className,
}: EditorTabsProps) {
  const hasActive = Boolean(activePath);

  return (
    <div
      className={cn(
        "flex items-center justify-between border-b border-omni-border/15 bg-omni-panel/40 pr-1.5",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-stretch overflow-x-auto no-scrollbar">
        {tabs.length === 0 ? (
          <div className="px-3 py-2 text-xs text-omni-muted">No file open</div>
        ) : (
          tabs.map((tab) => {
            const active = tab.path === activePath;
            const name = tab.path.split("/").pop() ?? tab.path;
            return (
              <div
                key={tab.path}
                className={cn(
                  "group flex shrink-0 items-center gap-2 border-r border-omni-border/15 px-3 py-2 text-xs",
                  active
                    ? "border-t-2 border-t-omni-violet bg-omni-panel-alt text-omni-text"
                    : "text-omni-muted hover:bg-omni-violet/5",
                )}
              >
                <button type="button" onClick={() => onSelect(tab.path)} className="flex items-center gap-2">
                  {tab.path.endsWith(".css") ? (
                    <FileText className="h-3.5 w-3.5 text-omni-muted/70" />
                  ) : (
                    <FileCode2 className={cn("h-3.5 w-3.5", active ? "text-omni-lilac" : "text-omni-muted/70")} />
                  )}
                  <span>{name}</span>
                  <span className="rounded bg-omni-violet/20 px-1 text-[9px] font-semibold uppercase text-omni-lilac">
                    {fileChipLabel(tab.path)}
                  </span>
                </button>
                {tab.dirty ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-omni-lilac" title="Unsaved changes" />
                ) : null}
                <button
                  type="button"
                  onClick={() => onClose(tab.path)}
                  aria-label={`Close ${name}`}
                  className="text-omni-muted/60 hover:text-omni-text"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleTerminal}
              aria-pressed={terminalOpen}
              className={cn(
                "h-8 w-8",
                terminalOpen ? "text-omni-lilac" : "text-omni-muted/70 hover:text-omni-lilac",
              )}
            >
              <Play className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs">
            Show / hide terminal
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              disabled={!hasActive}
              onClick={onToggleDiff}
              aria-pressed={diffMode}
              className={cn(
                "h-8 w-8",
                diffMode ? "text-omni-lilac" : "text-omni-muted/70 hover:text-omni-lilac",
              )}
            >
              <Columns2 className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs">
            {diffMode ? "Show editor" : "Show unified diff of this file"}
          </TooltipContent>
        </Tooltip>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-omni-muted/70 hover:text-omni-lilac">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44 border-omni-border/25 bg-omni-panel">
            <DropdownMenuItem disabled={!hasActive} onSelect={() => onSave()} className="focus:bg-omni-violet/15">
              Save <span className="ml-auto text-[10px] text-omni-muted">⌘S</span>
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!hasActive} onSelect={() => onRevert()} className="focus:bg-omni-violet/15">
              Revert changes
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-omni-border/20" />
            <DropdownMenuItem
              disabled={!hasActive}
              onSelect={() => onCloseOthers(activePath ?? "")}
              className="focus:bg-omni-violet/15"
            >
              Close others
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onCloseAll()} className="focus:bg-omni-violet/15">
              Close all
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
