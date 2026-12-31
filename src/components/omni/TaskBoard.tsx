import { GitBranch, User } from "lucide-react";

import { FLOW_COLUMNS, TASK_STATUS_META, roleLabel, titleCase } from "@/lib/omni";
import { cn } from "@/lib/utils";
import type { AgentTask } from "@shared/types";

interface TaskBoardProps {
  tasks: AgentTask[];
  selectedTaskId?: string | null;
  onSelectTask: (id: string) => void;
  className?: string;
}

/** Kanban board grouped by `TaskStatus`, in lifecycle order. */
export function TaskBoard({ tasks, selectedTaskId, onSelectTask, className }: TaskBoardProps) {
  const byStatus = new Map<string, AgentTask[]>();
  for (const column of FLOW_COLUMNS) byStatus.set(column, []);
  for (const task of tasks) {
    const bucket = byStatus.get(task.status);
    if (bucket) bucket.push(task);
  }

  return (
    <div className={cn("flex min-h-0 flex-1 gap-3 overflow-x-auto pb-2", className)}>
      {FLOW_COLUMNS.map((status) => {
        const meta = TASK_STATUS_META[status];
        const columnTasks = byStatus.get(status) ?? [];
        return (
          <div key={status} className="flex w-72 shrink-0 flex-col">
            <div className="mb-2 flex items-center gap-2 px-1">
              <span className={cn("h-2 w-2 rounded-full", meta.dot)} />
              <span className="text-xs font-semibold text-omni-text">{meta.label}</span>
              <span className="ml-auto rounded-full border border-omni-border/20 bg-omni-panel-alt px-2 text-[10px] text-omni-muted">
                {columnTasks.length}
              </span>
            </div>

            <div className="flex min-h-[96px] flex-1 flex-col gap-2 rounded-2xl border border-omni-border/12 bg-omni-panel-alt/40 p-2">
              {columnTasks.length === 0 ? (
                <p className="px-1 py-6 text-center text-[11px] text-omni-muted/50">Empty</p>
              ) : (
                columnTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    selected={task.id === selectedTaskId}
                    onSelect={() => onSelectTask(task.id)}
                  />
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TaskCard({ task, selected, onSelect }: { task: AgentTask; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex flex-col gap-2 rounded-xl border p-3 text-left transition-colors",
        selected
          ? "border-omni-border/50 bg-omni-violet/[0.12] shadow-glow-sm"
          : "border-omni-border/20 bg-omni-panel hover:border-omni-border/40",
      )}
    >
      <p className="line-clamp-2 text-xs font-medium text-omni-text">{task.title}</p>

      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-omni-muted">
        <span className="rounded border border-omni-border/20 bg-omni-panel-alt px-1.5 py-0.5">{titleCase(task.type)}</span>
        {task.assignedAgent ? (
          <span className="flex items-center gap-1">
            <User className="h-3 w-3" />
            {roleLabel(task.assignedAgent)}
          </span>
        ) : null}
        {task.dependsOn.length > 0 ? (
          <span className="flex items-center gap-1">
            <GitBranch className="h-3 w-3" />
            {task.dependsOn.length}
          </span>
        ) : null}
        {task.handoffCount > 0 ? (
          <span className="rounded border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-amber-300">
            {task.handoffCount} handoff{task.handoffCount === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>
    </button>
  );
}
