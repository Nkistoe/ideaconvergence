import { insertAudit, listAudit } from "../db.ts";
import type { AuditEntry } from "@shared/types";

/**
 * Append-only audit log. Every consequential operation — file writes, command
 * execution, approvals, provider handoffs — is recorded here so the user can
 * reconstruct who did what.
 */
export function audit(entry: {
  actor: string;
  action: string;
  target?: string;
  outcome?: AuditEntry["outcome"];
  detail?: string;
}): void {
  insertAudit({
    at: new Date().toISOString(),
    actor: entry.actor,
    action: entry.action,
    target: entry.target,
    outcome: entry.outcome ?? "info",
    detail: entry.detail,
  });
}

export function recentAudit(limit = 200): AuditEntry[] {
  return listAudit(limit);
}
