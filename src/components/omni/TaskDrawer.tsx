import { ArrowLeftRight, CheckCircle2, GitBranch, ListChecks, ShieldAlert } from "lucide-react";

import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { TASK_STATUS_META, formatDate, handoffReasonLabel, roleLabel, titleCase } from "@/lib/omni";
import { cn } from "@/lib/utils";
import type { AgentTask, HandoffRecord } from "@shared/types";

interface TaskDrawerProps {
  task: AgentTask | null;
  tasks: AgentTask[];
  handoffs: HandoffRecord[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-omni-muted/70">{label}</p>
      <div className="text-xs text-omni-text">{children}</div>
    </div>
  );
}

/** Side drawer showing the full detail of a single agent task. */
export function TaskDrawer({ task, tasks, handoffs, open, onOpenChange }: TaskDrawerProps) {
  const statusMeta = task ? TASK_STATUS_META[task.status] : null;
  const taskHandoffs = task ? handoffs.filter((h) => h.taskId === task.id) : [];
  const titleFor = (id: string) => tasks.find((t) => t.id === id)?.title ?? id;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto border-omni-border/25 bg-omni-panel sm:max-w-lg">
        {task ? (
          <>
            <SheetHeader className="space-y-2">
              <div className="flex items-center gap-2">
                {statusMeta ? (
                  <>
                    <span className={cn("h-2 w-2 rounded-full", statusMeta.dot)} />
                    <span className={cn("text-[11px] font-medium", statusMeta.badge)}>{statusMeta.label}</span>
                  </>
                ) : null}
                <span className="rounded border border-omni-border/20 bg-omni-panel-alt px-1.5 py-0.5 text-[10px] text-omni-muted">
                  {titleCase(task.type)}
                </span>
              </div>
              <SheetTitle className="text-left text-base font-semibold text-white">{task.title}</SheetTitle>
              <SheetDescription className="text-left text-xs text-omni-muted">
                Created {formatDate(task.createdAt)}
              </SheetDescription>
            </SheetHeader>

            <div className="mt-5 space-y-5">
              <Field label="Description">
                <p className="leading-relaxed text-omni-text/90">{task.description || "No description."}</p>
              </Field>

              <Separator className="bg-omni-border/15" />

              <div className="grid grid-cols-2 gap-4">
                <Field label="Assigned role">{roleLabel(task.assignedAgent)}</Field>
                <Field label="Preferred provider">{task.preferredProvider ?? "—"}</Field>
                <Field label="Completed by">{task.completedBy ?? "—"}</Field>
                <Field label="Attempts">{task.attempts.length}</Field>
              </div>

              <Field label="Depends on">
                {task.dependsOn.length === 0 ? (
                  <span className="text-omni-muted">None — can start immediately.</span>
                ) : (
                  <ul className="space-y-1">
                    {task.dependsOn.map((dep) => (
                      <li key={dep} className="flex items-center gap-2">
                        <GitBranch className="h-3 w-3 text-omni-muted" />
                        {titleFor(dep)}
                      </li>
                    ))}
                  </ul>
                )}
              </Field>

              <Separator className="bg-omni-border/15" />

              <Field label="Provider attempts">
                {task.attempts.length === 0 ? (
                  <span className="text-omni-muted">No attempts yet.</span>
                ) : (
                  <ul className="space-y-1.5">
                    {task.attempts.map((attempt, index) => (
                      <li key={index} className="flex items-start gap-2 rounded-lg border border-omni-border/15 px-2.5 py-1.5">
                        <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-omni-violet" />
                        <div className="min-w-0">
                          <p className="font-medium text-omni-text">{attempt.providerId}</p>
                          <p className="text-[11px] text-omni-muted">{attempt.outcome}</p>
                        </div>
                        <span className="ml-auto shrink-0 text-[10px] text-omni-muted/60">{formatDate(attempt.at)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Field>

              <Field label="Handoffs">
                {taskHandoffs.length === 0 ? (
                  <span className="text-omni-muted">No handoffs recorded.</span>
                ) : (
                  <ul className="space-y-1.5">
                    {taskHandoffs.map((handoff) => (
                      <li key={handoff.id} className="rounded-lg border border-omni-border/15 px-2.5 py-1.5">
                        <div className="flex items-center gap-2 text-[11px]">
                          <ArrowLeftRight className="h-3 w-3 text-omni-lilac" />
                          <span className="text-omni-text">
                            {handoff.fromProvider ?? "—"} → {handoff.toProvider ?? "escalated"}
                          </span>
                          <span className="ml-auto rounded border border-omni-border/20 bg-omni-panel-alt px-1.5 py-0.5 text-omni-muted">
                            {handoffReasonLabel(handoff.reason)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-omni-muted">{handoff.rationale}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Field>

              {task.result ? (
                <>
                  <Separator className="bg-omni-border/15" />
                  <Field label="Result">
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <pre className="max-h-64 flex-1 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-omni-text/90">
                        {task.result}
                      </pre>
                    </div>
                  </Field>
                </>
              ) : null}

              {task.error ? (
                <>
                  <Separator className="bg-omni-border/15" />
                  <Field label="Error">
                    <div className="flex items-start gap-2">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                      <pre className="max-h-48 flex-1 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-rose-300">
                        {task.error}
                      </pre>
                    </div>
                  </Field>
                </>
              ) : null}

              <Separator className="bg-omni-border/15" />
              <div className="grid grid-cols-2 gap-4">
                <Field label="Started">{formatDate(task.startedAt)}</Field>
                <Field label="Finished">{formatDate(task.finishedAt)}</Field>
                <Field label="Updated">{formatDate(task.updatedAt)}</Field>
                <Field label="File locks">
                  {task.fileLocks && task.fileLocks.length > 0 ? (
                    <span className="flex items-center gap-1.5">
                      <ListChecks className="h-3 w-3 text-omni-muted" />
                      {task.fileLocks.length}
                    </span>
                  ) : (
                    "—"
                  )}
                </Field>
              </div>
            </div>
          </>
        ) : (
          <SheetHeader>
            <SheetTitle className="text-white">No task selected</SheetTitle>
            <SheetDescription className="text-omni-muted">
              Pick a card from the board to inspect its plan, attempts, and handoffs.
            </SheetDescription>
          </SheetHeader>
        )}
      </SheetContent>
    </Sheet>
  );
}
