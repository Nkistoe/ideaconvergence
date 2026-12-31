import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Layers, ListPlus, Play, Plus, RefreshCw, Sparkles, Workflow } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/omni/EmptyState";
import { HandoffTimeline } from "@/components/omni/HandoffTimeline";
import { OfflineBanner } from "@/components/omni/OfflineBanner";
import { OmniHeader } from "@/components/omni/OmniHeader";
import { TaskBoard } from "@/components/omni/TaskBoard";
import { TaskDrawer } from "@/components/omni/TaskDrawer";
import {
  ApiError,
  createTask,
  listAgentRoles,
  listHandoffs,
  listTasks,
  planFlow,
  runFlow,
  type AgentRoleDefinition,
} from "@/lib/api";
import { useActiveProject } from "@/hooks/use-project";
import { useAsync } from "@/hooks/use-omni";
import { roleLabel } from "@/lib/omni";
import type { AgentRole, TaskType } from "@shared/types";

const TASK_TYPES: TaskType[] = [
  "architecture",
  "coding",
  "research",
  "debugging",
  "testing",
  "documentation",
  "review",
];

const FALLBACK_ROLES: AgentRole[] = ["lead_architect", "developer", "research", "debugging", "testing", "reviewer"];

export default function OmniFlow() {
  const { projects, activeId, activeProject, setActiveId } = useActiveProject();
  const projectId = activeId;

  const tasks = useAsync((signal) => (projectId ? listTasks(projectId, signal) : Promise.resolve([])), [projectId], {
    enabled: Boolean(projectId),
  });
  const handoffs = useAsync(
    (signal) => (projectId ? listHandoffs(projectId, signal) : Promise.resolve([])),
    [projectId],
    { enabled: Boolean(projectId) },
  );
  const roles = useAsync<AgentRoleDefinition[]>((signal) => listAgentRoles(signal), []);

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [idea, setIdea] = useState("");
  const [planning, setPlanning] = useState(false);
  const [running, setRunning] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newType, setNewType] = useState<TaskType>("coding");
  const [newRole, setNewRole] = useState<AgentRole | "none">("none");
  const [creating, setCreating] = useState(false);

  const taskList = tasks.data ?? [];
  const selectedTask = taskList.find((task) => task.id === selectedTaskId) ?? null;
  const readyTasks = useMemo(() => taskList.filter((task) => task.status === "ready"), [taskList]);

  const roleOptions: AgentRole[] = useMemo(
    () => (roles.data && roles.data.length > 0 ? roles.data.map((r) => r.role) : FALLBACK_ROLES),
    [roles.data],
  );

  const reload = () => {
    tasks.reload();
    handoffs.reload();
  };

  const plan = async () => {
    const trimmed = idea.trim();
    if (!trimmed || !projectId) {
      toast.error("Describe what you want built first.");
      return;
    }
    setPlanning(true);
    try {
      const result = await planFlow(projectId, trimmed);
      toast.success("Plan created", { description: result.summary || `${result.tasks.length} tasks added.` });
      setIdea("");
      tasks.reload();
    } catch (err) {
      toast.error("Could not create a plan", {
        description: err instanceof ApiError ? err.message : String(err),
      });
    } finally {
      setPlanning(false);
    }
  };

  const runReady = async () => {
    if (!projectId || readyTasks.length === 0) return;
    setRunning(true);
    try {
      await runFlow(projectId, { taskIds: readyTasks.map((task) => task.id) });
      toast.success("Running ready tasks", { description: `${readyTasks.length} task(s) dispatched.` });
      tasks.reload();
    } catch (err) {
      toast.error("Could not run tasks", { description: err instanceof ApiError ? err.message : String(err) });
    } finally {
      setRunning(false);
    }
  };

  const addTask = async () => {
    if (!projectId || !newTitle.trim()) {
      toast.error("A task needs a title.");
      return;
    }
    setCreating(true);
    try {
      await createTask(projectId, {
        title: newTitle.trim(),
        description: newDescription.trim() || undefined,
        type: newType,
        assignedAgent: newRole === "none" ? undefined : newRole,
      });
      toast.success("Task added");
      setAddOpen(false);
      setNewTitle("");
      setNewDescription("");
      setNewType("coding");
      setNewRole("none");
      tasks.reload();
    } catch (err) {
      toast.error("Could not add the task", { description: err instanceof ApiError ? err.message : String(err) });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-omni-bg">
      <OmniHeader />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-omni-lilac/90">Module 03</p>
            <h1 className="text-2xl font-bold text-white">Omni Flow</h1>
            <p className="max-w-2xl text-sm text-omni-muted">
              Plan a project into tasks, then let the agent roles work through them. Tasks hand off between providers
              when one is rate-limited, unsuitable, or down.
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

        {tasks.error ? (
          <OfflineBanner error={tasks.error} onRetry={reload} />
        ) : !projectId ? (
          <EmptyState
            icon={Layers}
            title="No workspace selected"
            description="Create a project on the dashboard to plan and run tasks."
            action={
              <Button asChild className="bg-omni-violet text-white hover:bg-omni-violet/90">
                <Link to="/">Go to dashboard</Link>
              </Button>
            }
          />
        ) : (
          <>
            {/* Planning toolbar */}
            <div className="omni-panel flex flex-col gap-3 p-5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-omni-lilac" />
                <h2 className="text-sm font-semibold text-omni-text">Plan from an idea</h2>
                {activeProject ? (
                  <span className="ml-auto text-[11px] text-omni-muted">into “{activeProject.name}”</span>
                ) : null}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={idea}
                  onChange={(event) => setIdea(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void plan();
                  }}
                  placeholder="Describe the next slice of work to break into tasks…"
                  disabled={planning}
                  className="h-10 flex-1 border-omni-border/25 bg-omni-panel-alt/70 text-sm text-omni-text placeholder:text-omni-muted focus-visible:ring-omni-violet/60"
                />
                <Button
                  onClick={plan}
                  disabled={planning}
                  className="h-10 gap-1.5 bg-omni-violet text-white hover:bg-omni-violet/90"
                >
                  <Workflow className="h-4 w-4" />
                  {planning ? "Planning…" : "Plan"}
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={runReady}
                  disabled={running || readyTasks.length === 0}
                  className="h-8 gap-1.5 border-omni-border/30 bg-transparent text-omni-text hover:bg-omni-violet/10 hover:text-omni-lilac"
                >
                  <Play className="h-3.5 w-3.5" />
                  Run {readyTasks.length} ready task{readyTasks.length === 1 ? "" : "s"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setAddOpen(true)}
                  className="h-8 gap-1.5 border-omni-border/30 bg-transparent text-omni-text hover:bg-omni-violet/10 hover:text-omni-lilac"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add task
                </Button>
                <span className="text-[11px] text-omni-muted">
                  {taskList.length} task{taskList.length === 1 ? "" : "s"} total
                </span>
              </div>
            </div>

            {/* Board */}
            {tasks.loading ? (
              <p className="text-sm text-omni-muted">Loading tasks…</p>
            ) : taskList.length === 0 ? (
              <EmptyState
                icon={ListPlus}
                title="No tasks yet"
                description="Plan from an idea above, or add a task manually, to populate the board."
              />
            ) : (
              <TaskBoard tasks={taskList} selectedTaskId={selectedTaskId} onSelectTask={setSelectedTaskId} />
            )}

            {/* Handoffs */}
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-omni-text">Handoff history</h2>
              {handoffs.error ? (
                <OfflineBanner error={handoffs.error} onRetry={handoffs.reload} />
              ) : (
                <HandoffTimeline
                  handoffs={handoffs.data ?? []}
                  onSelectTask={(taskId) => setSelectedTaskId(taskId)}
                />
              )}
            </div>
          </>
        )}
      </main>

      <TaskDrawer
        task={selectedTask}
        tasks={taskList}
        handoffs={handoffs.data ?? []}
        open={Boolean(selectedTaskId)}
        onOpenChange={(open) => !open && setSelectedTaskId(null)}
      />

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="border-omni-border/25 bg-omni-panel">
          <DialogHeader>
            <DialogTitle className="text-white">Add a task</DialogTitle>
            <DialogDescription className="text-omni-muted">
              Tasks are stored on the backend and can be run through Omni Flow.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              placeholder="Task title"
              className="h-10 border-omni-border/25 bg-omni-panel-alt/70 text-sm text-omni-text placeholder:text-omni-muted focus-visible:ring-omni-violet/60"
            />
            <Textarea
              value={newDescription}
              onChange={(event) => setNewDescription(event.target.value)}
              placeholder="Description (optional)"
              className="min-h-[80px] resize-none border-omni-border/25 bg-omni-panel-alt/70 text-sm text-omni-text placeholder:text-omni-muted focus-visible:ring-omni-violet/60"
            />
            <div className="grid grid-cols-2 gap-3">
              <Select value={newType} onValueChange={(value) => setNewType(value as TaskType)}>
                <SelectTrigger className="h-9 border-omni-border/25 bg-omni-panel-alt/70 text-sm text-omni-text">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent className="border-omni-border/25 bg-omni-panel">
                  {TASK_TYPES.map((type) => (
                    <SelectItem key={type} value={type} className="text-sm">
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={newRole} onValueChange={(value) => setNewRole(value as AgentRole | "none")}>
                <SelectTrigger className="h-9 border-omni-border/25 bg-omni-panel-alt/70 text-sm text-omni-text">
                  <SelectValue placeholder="Role" />
                </SelectTrigger>
                <SelectContent className="border-omni-border/25 bg-omni-panel">
                  <SelectItem value="none" className="text-sm">
                    Unassigned
                  </SelectItem>
                  {roleOptions.map((role) => (
                    <SelectItem key={role} value={role} className="text-sm">
                      {roleLabel(role)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setAddOpen(false)}
              className="text-omni-muted hover:text-omni-text"
            >
              Cancel
            </Button>
            <Button
              onClick={addTask}
              disabled={creating}
              className="bg-omni-violet text-white hover:bg-omni-violet/90"
            >
              {creating ? "Adding…" : "Add task"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
