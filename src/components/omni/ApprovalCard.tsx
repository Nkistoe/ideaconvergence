import { useState } from "react";
import { AlertOctagon, Check, ChevronDown, Eye, FileText, RotateCcw, ShieldAlert, Undo2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { APPROVAL_STATUS_META, approvalKindLabel, formatDate, roleLabel } from "@/lib/omni";
import { cn } from "@/lib/utils";
import type { ApprovalRequest } from "@shared/types";

interface ApprovalCardProps {
  approval: ApprovalRequest;
  onDecide: (id: string, decision: "approved" | "rejected" | "changes_requested", note?: string) => void;
  busy?: boolean;
  defaultOpen?: boolean;
  className?: string;
}

/** Renders one approval request with everything a human needs to decide. */
export function ApprovalCard({ approval, onDecide, busy = false, defaultOpen = false, className }: ApprovalCardProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [note, setNote] = useState("");
  const [requestingChanges, setRequestingChanges] = useState(false);
  const statusMeta = APPROVAL_STATUS_META[approval.status];
  const pending = approval.status === "pending";

  const decide = (decision: "approved" | "rejected" | "changes_requested") => {
    onDecide(approval.id, decision, note.trim() || undefined);
    setRequestingChanges(false);
    setNote("");
  };

  return (
    <div className={cn("omni-panel flex flex-col gap-4 p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-omni-border/25 bg-omni-violet/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-omni-lilac">
              {approvalKindLabel(approval.kind)}
            </span>
            <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-medium", statusMeta.badge)}>
              {statusMeta.label}
            </span>
            {approval.reversible ? (
              <span className="flex items-center gap-1 text-[10px] text-emerald-300">
                <RotateCcw className="h-3 w-3" />
                Reversible
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[10px] text-rose-300">
                <AlertOctagon className="h-3 w-3" />
                Irreversible
              </span>
            )}
          </div>
          <h3 className="text-sm font-semibold text-white">{approval.title}</h3>
          <p className="text-[11px] text-omni-muted">
            {approval.agentRole ? `${roleLabel(approval.agentRole)} · ` : ""}
            {approval.providerId ? `${approval.providerId} · ` : ""}
            requested {formatDate(approval.requestedAt)}
          </p>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setOpen((value) => !value)}
          className="h-8 gap-1.5 text-omni-muted hover:text-omni-lilac"
        >
          <Eye className="h-3.5 w-3.5" />
          {open ? "Hide details" : "View details"}
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
        </Button>
      </div>

      {/* What + why are always visible: they are the core of the decision. */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-omni-muted/70">What</p>
          <p className="text-xs leading-relaxed text-omni-text/90">{approval.what}</p>
        </div>
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-omni-muted/70">Why</p>
          <p className="text-xs leading-relaxed text-omni-text/90">{approval.why}</p>
        </div>
      </div>

      {open ? (
        <div className="space-y-4">
          <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-omni-muted/70">Affected</p>
            {approval.affected.length === 0 ? (
              <p className="text-xs text-omni-muted">No specific path reported.</p>
            ) : (
              <ul className="space-y-1">
                {approval.affected.map((item) => (
                  <li key={item} className="flex items-center gap-2 font-mono text-[11px] text-omni-text/90">
                    <FileText className="h-3 w-3 shrink-0 text-omni-muted" />
                    <span className="truncate">{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {approval.command ? (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-omni-muted/70">Exact command</p>
              <pre className="overflow-auto rounded-lg border border-omni-border/20 bg-[#0b0812] p-3 font-mono text-[11px] text-omni-lilac">
                {approval.command}
              </pre>
            </div>
          ) : null}

          {approval.diff ? (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-omni-muted/70">Proposed diff</p>
              <pre className="max-h-72 overflow-auto rounded-lg border border-omni-border/20 bg-[#0b0812] p-3 font-mono text-[11px] leading-relaxed">
                {approval.diff.split("\n").map((line, index) => (
                  <span
                    key={index}
                    className={cn(
                      "block",
                      line.startsWith("+") && !line.startsWith("+++")
                        ? "text-emerald-300"
                        : line.startsWith("-") && !line.startsWith("---")
                          ? "text-rose-300"
                          : "text-omni-text/80",
                    )}
                  >
                    {line || " "}
                  </span>
                ))}
              </pre>
            </div>
          ) : null}

          <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-omni-muted/70">Risks</p>
            {approval.risks.length === 0 ? (
              <p className="text-xs text-omni-muted">None reported.</p>
            ) : (
              <ul className="space-y-1">
                {approval.risks.map((risk, index) => (
                  <li key={index} className="flex items-start gap-2 text-xs text-amber-200/90">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {risk}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {approval.note ? (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-omni-muted/70">Decision note</p>
              <p className="text-xs text-omni-text/90">{approval.note}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {pending ? (
        <div className="space-y-3">
          {requestingChanges ? (
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Explain what needs to change before this can be approved…"
              className="min-h-[64px] resize-none border-omni-border/25 bg-omni-panel-alt/70 text-xs text-omni-text placeholder:text-omni-muted focus-visible:ring-omni-violet/60"
            />
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => decide("approved")}
              disabled={busy}
              className="h-8 gap-1.5 bg-emerald-600 text-white hover:bg-emerald-500"
            >
              <Check className="h-3.5 w-3.5" />
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => decide("rejected")}
              disabled={busy}
              className="h-8 gap-1.5 border-rose-500/30 bg-transparent text-rose-200 hover:bg-rose-500/10 hover:text-rose-100"
            >
              <X className="h-3.5 w-3.5" />
              Reject
            </Button>
            {requestingChanges ? (
              <>
                <Button
                  size="sm"
                  onClick={() => decide("changes_requested")}
                  disabled={busy}
                  className="h-8 gap-1.5 bg-sky-600 text-white hover:bg-sky-500"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Send request
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setRequestingChanges(false)}
                  className="h-8 text-omni-muted hover:text-omni-text"
                >
                  Cancel
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setRequestingChanges(true)}
                disabled={busy}
                className="h-8 gap-1.5 text-omni-muted hover:bg-omni-violet/10 hover:text-omni-lilac"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Request changes
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
