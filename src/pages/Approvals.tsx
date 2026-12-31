import { useMemo, useState } from "react";
import { RefreshCw, ShieldCheck, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ApprovalCard } from "@/components/omni/ApprovalCard";
import { EmptyState } from "@/components/omni/EmptyState";
import { OfflineBanner } from "@/components/omni/OfflineBanner";
import { OmniHeader } from "@/components/omni/OmniHeader";
import { ApiError, decideApproval, getSettings, listApprovals } from "@/lib/api";
import { useAsync } from "@/hooks/use-omni";
import { APPROVAL_STATUS_META, isAutoApprovalEnabled } from "@/lib/omni";
import { cn } from "@/lib/utils";
import type { ApprovalStatus } from "@shared/types";

type Filter = ApprovalStatus | "all";

const FILTERS: Filter[] = ["pending", "all", "approved", "rejected", "changes_requested", "expired"];

export default function Approvals() {
  const approvals = useAsync((signal) => listApprovals(undefined, signal), [], { pollMs: 15_000 });
  const settings = useAsync((signal) => getSettings(signal), []);
  const [filter, setFilter] = useState<Filter>("pending");
  const [busyId, setBusyId] = useState<string | null>(null);

  const list = approvals.data ?? [];
  const filtered = useMemo(
    () => (filter === "all" ? list : list.filter((approval) => approval.status === filter)),
    [list, filter],
  );

  const pendingCount = list.filter((approval) => approval.status === "pending").length;
  const autoApproval = isAutoApprovalEnabled(settings.data);

  const decide = async (id: string, decision: "approved" | "rejected" | "changes_requested", note?: string) => {
    setBusyId(id);
    try {
      await decideApproval(id, decision, note);
      toast.success(
        decision === "approved" ? "Approved" : decision === "rejected" ? "Rejected" : "Changes requested",
      );
      approvals.reload();
    } catch (err) {
      toast.error("Could not record the decision", {
        description: err instanceof ApiError ? err.message : String(err),
      });
    } finally {
      setBusyId(null);
    }
  };

  const countFor = (value: Filter) =>
    value === "all" ? list.length : list.filter((approval) => approval.status === value).length;

  return (
    <div className="flex min-h-screen flex-col bg-omni-bg">
      <OmniHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-omni-lilac" />
              <h1 className="text-2xl font-bold text-white">Approval centre</h1>
            </div>
            <p className="max-w-2xl text-sm text-omni-muted">
              Every consequential action — writes, commands, installs, deploys — waits here for a human decision.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={approvals.reload}
            className="h-9 gap-1.5 border-omni-border/30 bg-transparent text-omni-text hover:bg-omni-violet/10 hover:text-omni-lilac"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>

        {autoApproval ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] p-4"
          >
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-amber-200">Blanket auto-approval is enabled</p>
              <p className="text-xs leading-relaxed text-amber-200/80">
                Consequential actions are being applied without review. Turn this off in Settings → Security to restore
                the human-in-the-loop guarantee.
              </p>
            </div>
          </div>
        ) : null}

        {approvals.error ? (
          <OfflineBanner error={approvals.error} onRetry={approvals.reload} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTERS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFilter(value)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    filter === value
                      ? "border-omni-border/50 bg-omni-violet/15 text-omni-lilac"
                      : "border-omni-border/20 bg-omni-panel text-omni-muted hover:text-omni-text",
                  )}
                >
                  {value === "all" ? "All" : APPROVAL_STATUS_META[value].label}
                  <span className="ml-1.5 text-omni-muted/70">{countFor(value)}</span>
                </button>
              ))}
              {pendingCount > 0 ? (
                <span className="ml-auto text-[11px] text-amber-300">{pendingCount} awaiting your decision</span>
              ) : null}
            </div>

            {approvals.loading ? (
              <p className="text-sm text-omni-muted">Loading requests…</p>
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title={filter === "pending" ? "Nothing awaiting approval" : "No requests in this state"}
                description={
                  filter === "pending"
                    ? "When an agent wants to take a consequential action, it will appear here for review."
                    : "Try a different filter."
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {filtered.map((approval) => (
                  <ApprovalCard
                    key={approval.id}
                    approval={approval}
                    onDecide={decide}
                    busy={busyId === approval.id}
                    defaultOpen={approval.status === "pending"}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
