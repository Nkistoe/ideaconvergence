import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FolderTree, Layers, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import type { ImperativePanelHandle } from "react-resizable-panels";

import { Button } from "@/components/ui/button";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AiPanel } from "@/components/omni/AiPanel";
import { AgentStatusBar } from "@/components/omni/AgentStatusBar";
import { EditorTabs, type EditorTab } from "@/components/omni/EditorTabs";
import { EmptyState } from "@/components/omni/EmptyState";
import { FileExplorer } from "@/components/omni/FileExplorer";
import { IdeRail } from "@/components/omni/IdeRail";
import { MonacoPane } from "@/components/omni/MonacoPane";
import { OfflineBanner } from "@/components/omni/OfflineBanner";
import { OmniHeader } from "@/components/omni/OmniHeader";
import { TerminalPanel } from "@/components/omni/TerminalPanel";
import {
  ApiError,
  createProjectFolder,
  deleteProjectFile,
  getProject,
  getTree,
  isApproval,
  listActivities,
  readProjectFile,
  renameProjectFile,
  writeProjectFile,
} from "@/lib/api";
import { useActiveProject } from "@/hooks/use-project";
import { useAsync } from "@/hooks/use-omni";
import { languageFromPath } from "@/lib/omni";
import { cn } from "@/lib/utils";

interface OpenFile {
  path: string;
  content: string;
  savedContent: string;
  hash?: string;
  encoding: "utf8" | "binary";
  truncated: boolean;
  readOnly: boolean;
  loading: boolean;
  error?: string;
}

function toastError(title: string, err: unknown) {
  if (err instanceof ApiError) {
    toast.error(err.isOffline ? "Local backend unreachable" : title, {
      description: err.isOffline ? "Start it with `npm run dev:api`." : err.message,
    });
  } else {
    toast.error(title, { description: err instanceof Error ? err.message : String(err) });
  }
}

/** Route wrapper: resolves the project and delegates to a keyed workspace. */
export default function OmniIDE() {
  const { projectId: routeProjectId } = useParams<{ projectId: string }>();
  const { projects, activeId, setActiveId } = useActiveProject();

  useEffect(() => {
    if (routeProjectId) setActiveId(routeProjectId);
  }, [routeProjectId, setActiveId]);

  const projectId = routeProjectId ?? activeId;

  if (!projectId) {
    return (
      <div className="flex min-h-screen flex-col bg-omni-bg">
        <OmniHeader />
        <main className="mx-auto flex w-full max-w-3xl flex-1 items-center justify-center px-4 py-16">
          {projects.loading ? (
            <p className="text-sm text-omni-muted">Loading workspaces…</p>
          ) : projects.error ? (
            <OfflineBanner error={projects.error} onRetry={projects.reload} className="w-full" />
          ) : (
            <EmptyState
              icon={Layers}
              title="No workspace yet"
              description="Create a project from an idea on the dashboard, then come back to the IDE."
              action={
                <Button asChild className="bg-omni-violet text-white hover:bg-omni-violet/90">
                  <Link to="/">Go to dashboard</Link>
                </Button>
              }
            />
          )}
        </main>
      </div>
    );
  }

  return <IdeWorkspace key={projectId} projectId={projectId} />;
}

function IdeWorkspace({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const { projects, setActiveId } = useActiveProject();

  const project = useAsync((signal) => getProject(projectId, signal), [projectId]);
  const tree = useAsync((signal) => getTree(projectId, signal), [projectId]);
  const activities = useAsync((signal) => listActivities(projectId, signal), [projectId], { pollMs: 15_000 });

  const [explorerOpen, setExplorerOpen] = useState(true);
  const [aiOpen, setAiOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(true);

  const [tabs, setTabs] = useState<string[]>([]);
  const [files, setFiles] = useState<Record<string, OpenFile>>({});
  const [activePath, setActivePath] = useState<string | null>(null);
  const [diffMode, setDiffMode] = useState(false);

  const filesRef = useRef(files);
  filesRef.current = files;
  const terminalPanelRef = useRef<ImperativePanelHandle>(null);

  const openFile = useCallback(
    async (path: string) => {
      setActivePath(path);
      setDiffMode(false);
      setTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
      const existing = filesRef.current[path];
      if (existing && !existing.error) return;

      setFiles((prev) => ({
        ...prev,
        [path]: {
          path,
          content: "",
          savedContent: "",
          encoding: "utf8",
          truncated: false,
          readOnly: false,
          loading: true,
        },
      }));

      try {
        const result = await readProjectFile(projectId, path);
        setFiles((prev) => ({
          ...prev,
          [path]: {
            path,
            content: result.content,
            savedContent: result.content,
            hash: result.hash,
            encoding: result.encoding,
            truncated: result.truncated,
            readOnly: result.encoding === "binary",
            loading: false,
          },
        }));
      } catch (err) {
        setFiles((prev) => ({
          ...prev,
          [path]: { ...(prev[path] as OpenFile), loading: false, error: err instanceof Error ? err.message : String(err) },
        }));
        toastError(`Could not open ${path}`, err);
      }
    },
    [projectId],
  );

  const closeTab = useCallback((path: string) => {
    setTabs((prev) => {
      const next = prev.filter((p) => p !== path);
      setActivePath((current) => (current === path ? next[next.length - 1] ?? null : current));
      return next;
    });
    setFiles((prev) => {
      const copy = { ...prev };
      delete copy[path];
      return copy;
    });
  }, []);

  const closeOthers = useCallback((path: string) => {
    setTabs([path]);
    setActivePath(path);
    setFiles((prev) => (prev[path] ? { [path]: prev[path] } : {}));
  }, []);

  const closeAll = useCallback(() => {
    setTabs([]);
    setActivePath(null);
    setFiles({});
    setDiffMode(false);
  }, []);

  const updateContent = useCallback((path: string, content: string) => {
    setFiles((prev) => (prev[path] ? { ...prev, [path]: { ...prev[path], content } } : prev));
  }, []);

  const save = useCallback(
    async (path: string) => {
      const file = filesRef.current[path];
      if (!file || file.loading || file.readOnly) return;
      if (file.content === file.savedContent) {
        toast.info("No changes to save");
        return;
      }
      try {
        const result = await writeProjectFile(projectId, { path, content: file.content });
        if (isApproval(result)) {
          toast.warning("Approval required", {
            description: `"${result.approval.title}" — review it in the Approval centre.`,
          });
          return;
        }
        setFiles((prev) => (prev[path] ? { ...prev, [path]: { ...prev[path], savedContent: file.content, hash: result.hash } } : prev));
        toast.success(result.created ? "File created" : "Saved", { description: path });
        tree.reload();
      } catch (err) {
        toastError(`Could not save ${path}`, err);
      }
    },
    [projectId, tree],
  );

  const createFile = useCallback(
    async (path: string) => {
      try {
        const result = await writeProjectFile(projectId, { path, content: "", create: true });
        if (isApproval(result)) {
          toast.warning("Approval required", { description: `"${result.approval.title}" was not applied.` });
          return;
        }
        toast.success("File created", { description: path });
        tree.reload();
        void openFile(path);
      } catch (err) {
        toastError("Could not create file", err);
      }
    },
    [projectId, tree, openFile],
  );

  const createFolder = useCallback(
    async (path: string) => {
      try {
        await createProjectFolder(projectId, path);
        toast.success("Folder created", { description: path });
        tree.reload();
      } catch (err) {
        toastError("Could not create folder", err);
      }
    },
    [projectId, tree],
  );

  const rename = useCallback(
    async (from: string, to: string) => {
      try {
        await renameProjectFile(projectId, { from, to });
        toast.success("Renamed", { description: `${from} → ${to}` });
        setTabs((prev) => prev.map((p) => (p === from ? to : p)));
        setFiles((prev) => {
          if (!prev[from]) return prev;
          const copy = { ...prev };
          copy[to] = { ...copy[from], path: to };
          delete copy[from];
          return copy;
        });
        setActivePath((current) => (current === from ? to : current));
        tree.reload();
      } catch (err) {
        toastError("Could not rename", err);
      }
    },
    [projectId, tree],
  );

  const remove = useCallback(
    async (path: string) => {
      try {
        const result = await deleteProjectFile(projectId, path);
        if (result.approval) {
          toast.warning("Approval required", { description: `"${result.approval.title}" — review it in the Approval centre.` });
          return;
        }
        toast.success("Deleted", { description: path });
        closeTab(path);
        tree.reload();
      } catch (err) {
        toastError("Could not delete", err);
      }
    },
    [projectId, tree, closeTab],
  );

  const editorTabs: EditorTab[] = useMemo(
    () =>
      tabs.map((path) => ({
        path,
        dirty: files[path] ? files[path].content !== files[path].savedContent : false,
      })),
    [tabs, files],
  );

  const activeFile = activePath ? files[activePath] ?? null : null;
  const treeNodes = tree.data?.nodes ?? [];

  const onNavigate = useCallback((path: string) => navigate(path), [navigate]);

  const toggleTerminal = useCallback(() => {
    setTerminalOpen((open) => {
      const next = !open;
      if (next) terminalPanelRef.current?.expand();
      else terminalPanelRef.current?.collapse();
      return next;
    });
  }, []);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-omni-bg">
      <OmniHeader />

      {/* Workspace toolbar */}
      <div className="flex items-center gap-3 border-b border-omni-border/15 bg-omni-panel-alt/50 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <FolderTree className="h-3.5 w-3.5 shrink-0 text-omni-lilac" />
          <span className="truncate text-xs font-medium text-omni-text">
            {project.data?.name ?? "Workspace"}
          </span>
        </div>

        <Select
          value={projectId}
          onValueChange={(value) => {
            setActiveId(value);
            navigate(`/ide/${value}`);
          }}
        >
          <SelectTrigger className="h-7 w-48 border-omni-border/25 bg-omni-panel-alt/70 text-xs text-omni-muted">
            <SelectValue placeholder="Switch project" />
          </SelectTrigger>
          <SelectContent className="border-omni-border/25 bg-omni-panel">
            {(projects.data ?? []).map((item) => (
              <SelectItem key={item.id} value={item.id} className="text-xs">
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          variant="ghost"
          size="sm"
          onClick={tree.reload}
          className="h-7 gap-1.5 text-omni-muted hover:text-omni-lilac"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>

        <span className="ml-auto hidden truncate font-mono text-[10px] text-omni-muted/60 md:block">
          {project.data?.rootPath}
        </span>
      </div>

      {tree.error ? (
        <div className="border-b border-omni-border/15 p-3">
          <OfflineBanner error={tree.error} onRetry={tree.reload} />
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        <IdeRail
          explorerOpen={explorerOpen}
          aiOpen={aiOpen}
          onToggleExplorer={() => setExplorerOpen((value) => !value)}
          onToggleAi={() => setAiOpen((value) => !value)}
          onNavigate={onNavigate}
        />

        <ResizablePanelGroup direction="horizontal" className="min-h-0 flex-1">
          {explorerOpen ? (
            <>
              <ResizablePanel defaultSize={22} minSize={14} maxSize={42} className="min-h-0">
                <FileExplorer
                  nodes={treeNodes}
                  selectedPath={activePath}
                  onOpenFile={openFile}
                  onCreateFile={createFile}
                  onCreateFolder={createFolder}
                  onRename={rename}
                  onDelete={remove}
                  busy={tree.loading}
                  className="bg-omni-panel-alt/40"
                />
              </ResizablePanel>
              <ResizableHandle className="bg-omni-border/20" />
            </>
          ) : null}

          <ResizablePanel defaultSize={aiOpen ? 50 : 78} minSize={30} className="min-h-0">
            <ResizablePanelGroup direction="vertical" className="min-h-0">
              <ResizablePanel defaultSize={terminalOpen ? 72 : 100} minSize={25} className="min-h-0">
                <div className="flex h-full min-h-0 flex-col bg-omni-panel-alt/20">
                  <EditorTabs
                    tabs={editorTabs}
                    activePath={activePath}
                    diffMode={diffMode}
                    onSelect={setActivePath}
                    onClose={closeTab}
                    onCloseOthers={closeOthers}
                    onCloseAll={closeAll}
                    onSave={() => activePath && save(activePath)}
                    onRevert={() =>
                      activeFile &&
                      setFiles((prev) => ({
                        ...prev,
                        [activeFile.path]: { ...prev[activeFile.path], content: prev[activeFile.path].savedContent },
                      }))
                    }
                    onToggleDiff={() => setDiffMode((value) => !value)}
                    onToggleTerminal={toggleTerminal}
                    terminalOpen={terminalOpen}
                  />

                  <div className="min-h-0 flex-1">
                    {!activeFile ? (
                      <EmptyState
                        icon={Sparkles}
                        title="Open a file to start editing"
                        description="Pick a file from the explorer, or create a new one. Ctrl/Cmd+S saves; the diff view compares your working copy against the last saved version."
                        className="m-4"
                      />
                    ) : activeFile.loading ? (
                      <p className="p-4 font-mono text-xs text-omni-muted">Loading {activeFile.path}…</p>
                    ) : activeFile.error ? (
                      <div className="p-4">
                        <OfflineBanner error={new ApiError(-1, activeFile.error)} onRetry={() => openFile(activeFile.path)} />
                      </div>
                    ) : diffMode ? (
                      activeFile.content === activeFile.savedContent ? (
                        <p className="p-4 text-xs text-omni-muted">No unsaved changes — the working copy matches the last saved version.</p>
                      ) : (
                        <MonacoPane
                          value={activeFile.content}
                          original={activeFile.savedContent}
                          language={languageFromPath(activeFile.path)}
                          path={activeFile.path}
                        />
                      )
                    ) : (
                      <>
                        {activeFile.truncated ? (
                          <div className="flex items-center gap-2 border-b border-omni-border/15 bg-amber-500/[0.06] px-3 py-1.5 text-[11px] text-amber-200">
                            <TriangleAlert className="h-3.5 w-3.5" />
                            File truncated at the backend read limit — editing the tail is not possible here.
                          </div>
                        ) : null}
                        {activeFile.readOnly ? (
                          <div className="flex items-center gap-2 border-b border-omni-border/15 bg-omni-violet/[0.06] px-3 py-1.5 text-[11px] text-omni-lilac">
                            <TriangleAlert className="h-3.5 w-3.5" />
                            Binary file — shown read-only.
                          </div>
                        ) : null}
                        <MonacoPane
                          value={activeFile.content}
                          language={languageFromPath(activeFile.path)}
                          path={activeFile.path}
                          readOnly={activeFile.readOnly}
                          onChange={(value) => updateContent(activeFile.path, value)}
                          onSave={() => save(activeFile.path)}
                        />
                      </>
                    )}
                  </div>
                </div>
              </ResizablePanel>

              {terminalOpen ? (
                <>
                  <ResizableHandle className="bg-omni-border/20" />
                  <ResizablePanel ref={terminalPanelRef} defaultSize={28} minSize={12} collapsible className="min-h-0">
                    <TerminalPanel
                      projectId={projectId}
                      className="h-full"
                      onApproval={(approval) =>
                        toast.warning("Command needs approval", {
                          description: `"${approval.title}" — review it in the Approval centre.`,
                        })
                      }
                    />
                  </ResizablePanel>
                </>
              ) : null}
            </ResizablePanelGroup>
          </ResizablePanel>

          {aiOpen ? (
            <>
              <ResizableHandle className="bg-omni-border/20" />
              <ResizablePanel defaultSize={28} minSize={18} maxSize={46} className="min-h-0">
                <AiPanel projectId={projectId} className="h-full" />
              </ResizablePanel>
            </>
          ) : null}
        </ResizablePanelGroup>
      </div>

      <AgentStatusBar
        activities={activities.data ?? []}
        onToggleTerminal={toggleTerminal}
        terminalOpen={terminalOpen}
      />
    </div>
  );
}
