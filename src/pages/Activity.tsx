import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Bot, Download, Layers, ListChecks, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ActivityTimeline } from "@/components/omni/ActivityTimeline";
import { EmptyState } from "@/components/omni/EmptyState";
import { HandoffTimeline } from "@/components/omni/HandoffTimeline";
import { OfflineBanner } from "@/components/omni/OfflineBanner";
import { OmniHeader } from "@/components/omni/OmniHeader";
import {
  ApiError,
  importManusTask,
  listActivities,
  listHandoffs,
  listManusTasks,
  refreshManusTask,
} from "@/lib/api";
import { useActiveProject } from "@/hooks/use-project";
import { useAsync } from "@/hooks/use-omni";
import { formatRelative } from "@/lib/omni";
import { cn } from "@/lib/utils";
import type { ManusTask, ManusTaskStatus, ProviderId } from "@shared/types";

const ALL = "__all__";

const MANUS_STATUS_META: Record<ManusTaskStatus, string> = {
  queued: "border-slate-500/30 bg-slate-500/10 text-slate-300",
  running: "border-omni-border/40 bg-omni-violet/15 text-omni-lilac",
  completed: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  failed: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  cancelled: "border-omni-border/25 bg-omni-violet/5 text-omni-muted",
  unknown: "border-omni-border/25 bg-omni-violet/5 text-omni-muted",
};

export default function ActivityPage() {
  const { projects, activeId, activeProject, setActiveId } = useActiveProject();
  const projectId = activeId;

  const activities = useAsync(
    (signal) => (projectId ? listActivities(projectId, signal) : Promise.resolve([])),
    [projectId],
    { enabled: Boolean(projectId), pollMs: 15_000 },
  );
  const handoffs = useAsync(
    (signal) => (projectId ? listHandoffs(projectId, signal) : Promise.resolve([])),
    [projectId],
    { enabled: Boolean(projectId) },
  );
  const manus = useAsync(
    (signal) => (projectId ? listManusTasks(projectId, signal) : Promise.resolve([])),
    [projectId],
    { enabled: Boolean(projectId) },
  );

  const [handoffProvider, setHandoffProvider] = useState<string>(ALL);
  const [busyManus, setBusyManus] = useState<string | null>(null);
  const [refreshingManus, setRefreshingManus] = useState(false);

  const handoffProviders = useMemo(() => {
    const set = new Set<string>();
    for (const handoff of handoffs.data ?? []) {
      if (handoff.fromProvider) set.add(handoff.fromProvider);
      if (handoff.toProvider) set.add(handoff.toProvider);
    }
    return Array.from(set) as ProviderId[];
  }, [handoffs.data]);

  const filteredHandoffs = useMemo(() => {
    const list = handoffs.data ?? [];
    if (handoffProvider === ALL) return list;
    return list.filter(
      (handoff) => handoff.fromProvider === handoffProvider || handoff.toProvider === handoffProvider,
    );
  }, [handoffs.data, handoffProvider]);

  const reload = () => {
    activities.reload();
    handoffs.reload();
    manus.reload();
  };

  const refreshManus = async () => {
    const list = manus.data ?? [];
    if (list.length === 0) return;
    setRefreshingManus(true);
    try {
      for (const task of list) {
        await refreshManusTask(task.id).catch(() => undefined);
      }
      manus.reload();
      toast.success("Manus tasks refreshed");
    } finally {
      setRefreshingManus(false);
    }
  };

  const importTask = async (task: ManusTask) => {
    if (!projectId) return;
    setBusyManus(task.id);
    try {
      const result = await importManusTask(task.id, projectId);
      toast.success("Imported", {
        description: result.detail ?? (result.imported != null ? `${result.imported} item(s) imported.` : task.externalId),
      });
      manus.reload();
    } catch (err) {
      toast.error("Could not import the task", { description: err instanceof ApiError ? err.message : String(err) });
    } finally {
      setBusyManus(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-omni-bg">
      <OmniHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-omni-lilac" />
              <h1 className="text-2xl font-bold text-white">Agent activity</h1>
            </div>
            <p className="max-w-2xl text-sm text-omni-muted">
              A full record of what every agent role did, in order — plus the provider handoffs that happened along the
              way.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Select value={activeId ?? ""} onValueChange={(value) => setActiveId(value)}>
              <SelectTrigger className="h-9 w-52 border-omni-border/25 bg-omni-panel-alt/70 text-sm text-omni-text">
                <SelectValue placeholder="Select project" />
              </SelectTrigger>
              <SelectContent className="border-omni-border/25 bg-omni-panel">
                {(projects.data ?? []).map((project) => (
                  <SelectItem key={project.id} value={project.id} className="text-sm">
                    {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={reload}
              className="h-9 gap-1.5 border-omni-border/30 bg-transparent text-omni-text hover:bg-omni-violet/10 hover:text-omni-lilac"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </div>
        </div>

        {activities.error ? (
          <OfflineBanner error={activities.error} onRetry={reload} />
        ) : !projectId ? (
          <EmptyState
            icon={Layers}
            title="No workspace selected"
            description="Create a project to start recording agent activity."
            action={
              <Button asChild className="bg-omni-violet text-white hover:bg-omni-violet/90">
                <Link to="/">Go to dashboard</Link>
              </Button>
            }
          />
        ) : (
          <>
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-omni-text">Timeline</h2>
              {activities.loading ? (
                <p className="text-sm text-omni-muted">Loading activity…</p>
              ) : (activities.data ?? []).length === 0 ? (
                <EmptyState icon={Activity} title="No activity yet" description="Agent actions will show up here as they happen." />
              ) : (
                <ActivityTimeline activities={activities.data ?? []} />
              )}
            </section>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-omni-text">Handoffs</h2>
                <Select value={handoffProvider} onValueChange={setHandoffProvider}>
                  <SelectTrigger className="h-8 w-48 border-omni-border/25 bg-omni-panel-alt/70 text-xs text-omni-text">
                    <SelectValue placeholder="All providers" />
                  </SelectTrigger>
                  <SelectContent className="border-omni-border/25 bg-omni-panel">
                    <SelectItem value={ALL} className="text-xs">
                      All providers
                    </SelectItem>
                    {handoffProviders.map((provider) => (
                      <SelectItem key={provider} value={provider} className="text-xs">
                        {provider}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {handoffs.error ? (
                <OfflineBanner error={handoffs.error} onRetry={handoffs.reload} />
              ) : (
                <HandoffTimeline handoffs={filteredHandoffs} />
              )}
            </section>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-omni-lilac" />
                  <h2 className="text-sm font-semibold text-omni-text">Manus tasks</h2>
                  {activeProject ? <span className="text-[11px] text-omni-muted">· {activeProject.name}</span> : null}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={refreshManus}
                  disabled={refreshingManus || (manus.data ?? []).length === 0}
                  className="h-8 gap-1.5 border-omni-border/30 bg-transparent text-omni-text hover:bg-omni-violet/10 hover:text-omni-lilac"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", refreshingManus && "animate-spin")} />
                  Refresh all
                </Button>
              </div>

              {manus.error ? (
                <OfflineBanner error={manus.error} onRetry={manus.reload} />
              ) : (manus.data ?? []).length === 0 ? (
                <EmptyState
                  icon={Bot}
                  title="No Manus tasks"
                  description="Manus tasks submitted for this project will appear here, ready to be refreshed and imported."
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {(manus.data ?? []).map((task) => (
                    <div key={task.id} className="omni-panel flex flex-col gap-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <p className="line-clamp-2 text-xs font-medium text-omni-text">{task.prompt}</p>
                        <span
                          className={cn(
                            "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize",
                            MANUS_STATUS_META[task.status],
                          )}
                        >
                          {task.status}
                        </span>
                      </div>
                      {task.progress ? <p className="text-[11px] text-omni-muted">{task.progress}</p> : null}
                      {task.result ? (
                        <pre className="max-h-28 overflow-auto whitespace-pre-wrap rounded-lg border border-omni-border/15 bg-[#0b0812] p-2 font-mono text-[10px] text-omni-text/85">
                          {task.result}
                        </pre>
                      ) : null}
                      <div className="flex items-center gap-3 text-[10px] text-omni-muted">
                        <span className="truncate font-mono">{task.externalId}</span>
                        <span className="ml-auto shrink-0">{formatRelative(task.updatedAt)}</span>
                        {task.artifacts.length > 0 ? (
                          <span className="flex shrink-0 items-center gap-1">
                            <ListChecks className="h-3 w-3" />
                            {task.artifacts.length}
                          </span>
                        ) : null}
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => importTask(task)}
                        disabled={busyManus === task.id}
                        className="h-8 w-fit gap-1.5 border-omni-border/30 bg-transparent text-omni-text hover:bg-omni-violet/10 hover:text-omni-lilac"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Import into project
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
