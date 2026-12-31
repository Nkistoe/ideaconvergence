import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FilePlus2,
  Folder,
  FolderPlus,
  Pencil,
  Trash2,
} from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { FileNode } from "@shared/types";

interface FileExplorerProps {
  nodes: FileNode[];
  selectedPath: string | null;
  onOpenFile: (path: string) => void;
  onCreateFile: (path: string) => void;
  onCreateFolder: (path: string) => void;
  onRename: (from: string, to: string) => void;
  onDelete: (path: string) => void;
  busy?: boolean;
  className?: string;
}

function joinPath(parent: string, name: string): string {
  return parent ? `${parent}/${name}` : name;
}

/**
 * Real project tree. Files open in the editor; every structural change
 * (create / rename / delete) is routed through the caller so the backend — and
 * therefore the approval engine — stays the single source of truth.
 */
export function FileExplorer({
  nodes,
  selectedPath,
  onOpenFile,
  onCreateFile,
  onCreateFolder,
  onRename,
  onDelete,
  busy = false,
  className,
}: FileExplorerProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<{ parent: string; kind: "file" | "dir" } | null>(null);
  const [draftValue, setDraftValue] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{ path: string; name: string } | null>(null);

  // Expand all directories the first time we see the tree.
  useEffect(() => {
    setExpanded((prev) => {
      if (prev.size > 0) return prev;
      const next = new Set<string>();
      const walk = (list: FileNode[]) => {
        for (const node of list) {
          if (node.type === "directory") {
            next.add(node.path);
            if (node.children) walk(node.children);
          }
        }
      };
      walk(nodes);
      return next;
    });
  }, [nodes]);

  const toggle = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const startDraft = (parent: string, kind: "file" | "dir") => {
    if (parent) {
      setExpanded((prev) => new Set(prev).add(parent));
    }
    setDraft({ parent, kind });
    setDraftValue("");
  };

  const commitDraft = () => {
    if (!draft) return;
    const name = draftValue.trim();
    if (name) {
      const full = joinPath(draft.parent, name);
      if (draft.kind === "file") onCreateFile(full);
      else onCreateFolder(full);
    }
    setDraft(null);
    setDraftValue("");
  };

  const commitRename = () => {
    if (!renaming) return;
    const name = renameValue.trim();
    const parent = renaming.includes("/") ? renaming.slice(0, renaming.lastIndexOf("/")) : "";
    if (name) {
      const full = joinPath(parent, name);
      if (full !== renaming) onRename(renaming, full);
    }
    setRenaming(null);
    setRenameValue("");
  };

  const draftRow = (depth: number) => (
    <div className="flex items-center gap-1.5 rounded-md px-2 py-1" style={{ paddingLeft: `${depth * 12 + 20}px` }}>
      {draft?.kind === "dir" ? (
        <Folder className="h-3.5 w-3.5 shrink-0 text-omni-lilac/70" />
      ) : (
        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-omni-muted/70" />
      )}
      <input
        autoFocus
        value={draftValue}
        onChange={(event) => setDraftValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") commitDraft();
          if (event.key === "Escape") {
            setDraft(null);
            setDraftValue("");
          }
        }}
        onBlur={commitDraft}
        placeholder={draft?.kind === "dir" ? "folder name" : "file name"}
        className="min-w-0 flex-1 rounded border border-omni-border/40 bg-omni-panel-alt px-1.5 py-0.5 text-xs text-omni-text outline-none focus:border-omni-violet/60"
      />
    </div>
  );

  const renameRow = (node: FileNode, depth: number) => (
    <div className="flex items-center gap-1.5 rounded-md px-2 py-1" style={{ paddingLeft: `${depth * 12 + 20}px` }}>
      {node.type === "directory" ? (
        <Folder className="h-3.5 w-3.5 shrink-0 text-omni-lilac/70" />
      ) : (
        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-omni-muted/70" />
      )}
      <input
        autoFocus
        value={renameValue}
        onChange={(event) => setRenameValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") commitRename();
          if (event.key === "Escape") {
            setRenaming(null);
            setRenameValue("");
          }
        }}
        onBlur={commitRename}
        className="min-w-0 flex-1 rounded border border-omni-border/40 bg-omni-panel-alt px-1.5 py-0.5 text-xs text-omni-text outline-none focus:border-omni-violet/60"
      />
    </div>
  );

  const renderNodes = (list: FileNode[], depth: number): React.ReactNode =>
    list.map((node) => {
      const isDir = node.type === "directory";
      const isOpen = expanded.has(node.path);
      const isSelected = node.path === selectedPath;

      return (
        <div key={node.path}>
          <ContextMenu>
            <ContextMenuTrigger asChild>
              {renaming === node.path ? (
                renameRow(node, depth)
              ) : (
                <button
                  type="button"
                  onClick={() => (isDir ? toggle(node.path) : onOpenFile(node.path))}
                  disabled={busy}
                  className={cn(
                    "flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs transition-colors",
                    isSelected
                      ? "omni-row-active text-omni-text"
                      : "text-omni-muted hover:bg-omni-violet/10 hover:text-omni-text",
                  )}
                  style={{ paddingLeft: `${depth * 12 + 8}px` }}
                >
                  {isDir ? (
                    isOpen ? (
                      <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
                    ) : (
                      <ChevronRight className="h-3 w-3 shrink-0 opacity-70" />
                    )
                  ) : (
                    <span className="w-3 shrink-0" />
                  )}
                  {isDir ? (
                    <Folder className="h-3.5 w-3.5 shrink-0 text-omni-lilac/70" />
                  ) : (
                    <FileCode2
                      className={cn("h-3.5 w-3.5 shrink-0", isSelected ? "text-omni-lilac" : "text-omni-muted/70")}
                    />
                  )}
                  <span className="truncate">{node.name}</span>
                </button>
              )}
            </ContextMenuTrigger>
            <ContextMenuContent className="w-48 border-omni-border/25 bg-omni-panel">
              {isDir ? (
                <>
                  <ContextMenuItem onSelect={() => startDraft(node.path, "file")} className="focus:bg-omni-violet/15">
                    <FilePlus2 className="mr-2 h-4 w-4 text-omni-lilac" />
                    New file
                  </ContextMenuItem>
                  <ContextMenuItem onSelect={() => startDraft(node.path, "dir")} className="focus:bg-omni-violet/15">
                    <FolderPlus className="mr-2 h-4 w-4 text-omni-lilac" />
                    New folder
                  </ContextMenuItem>
                  <ContextMenuSeparator className="bg-omni-border/20" />
                </>
              ) : null}
              <ContextMenuItem
                onSelect={() => {
                  setRenaming(node.path);
                  setRenameValue(node.name);
                }}
                className="focus:bg-omni-violet/15"
              >
                <Pencil className="mr-2 h-4 w-4 text-omni-lilac" />
                Rename
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() => setDeleteTarget({ path: node.path, name: node.name })}
                className="text-rose-300 focus:bg-rose-500/15 focus:text-rose-200"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>

          {isDir && isOpen ? (
            <div>
              {draft && draft.parent === node.path ? draftRow(depth + 1) : null}
              {node.children && node.children.length > 0 ? (
                renderNodes(node.children, depth + 1)
              ) : !draft || draft.parent !== node.path ? (
                <p className="px-2 py-1 text-[11px] text-omni-muted/60" style={{ paddingLeft: `${(depth + 1) * 12 + 8}px` }}>
                  empty
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      );
    });

  const hasTree = nodes.length > 0;

  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)}>
      <div className="flex items-center justify-between border-b border-omni-border/15 px-3 py-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-omni-muted/70">Explorer</span>
        <div className="flex items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => startDraft("", "file")}
                aria-label="New file"
                className="flex h-6 w-6 items-center justify-center rounded text-omni-muted/70 hover:bg-omni-violet/10 hover:text-omni-lilac"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-xs">
              New file
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => startDraft("", "dir")}
                aria-label="New folder"
                className="flex h-6 w-6 items-center justify-center rounded text-omni-muted/70 hover:bg-omni-violet/10 hover:text-omni-lilac"
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-xs">
              New folder
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-2">
        {draft && draft.parent === "" ? draftRow(0) : null}
        {hasTree ? (
          renderNodes(nodes, 0)
        ) : !draft ? (
          <p className="px-2 py-6 text-center text-xs text-omni-muted">
            No files yet. Use the buttons above to add one.
          </p>
        ) : null}
      </div>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="border-omni-border/25 bg-omni-panel">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">Delete “{deleteTarget?.name}”?</AlertDialogTitle>
            <AlertDialogDescription className="text-omni-muted">
              This is submitted to the backend as a delete request. If policy requires approval, it will appear in the
              Approval centre before anything is removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-omni-border/25 bg-transparent text-omni-muted hover:bg-omni-violet/10 hover:text-omni-text">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTarget) onDelete(deleteTarget.path);
                setDeleteTarget(null);
              }}
              className="bg-rose-600 text-white hover:bg-rose-500"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
