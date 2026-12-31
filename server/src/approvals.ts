import crypto from "node:crypto";
import {
  getApproval,
  getSetting,
  insertApproval,
  listApprovals,
  updateApprovalStatus,
} from "./db.ts";
import { audit } from "./security/audit.ts";
import type { ApprovalKind, ApprovalRequest } from "@shared/types";

/**
 * Approval engine.
 *
 * Any consequential action — writing or deleting files, running commands,
 * installing dependencies, touching git, deploying, spending money — must be
 * approved by the user before it happens. Approvals are persisted so the
 * decision survives a restart, and every decision is audited.
 */

/** Kinds that can be undone without external consequences. */
const REVERSIBLE: ReadonlySet<ApprovalKind> = new Set<ApprovalKind>([
  "file_create",
  "file_write",
  "git",
  "dependency_install",
]);

/** Read-only kinds would return false here; none of the current kinds are read-only. */
export function requiresApproval(_kind: ApprovalKind): boolean {
  return true;
}

/** Blanket auto-approval is off unless the user explicitly opts in. */
export function autoApproveEnabled(): boolean {
  const raw = getSetting("autoApprove");
  return raw === "true" || raw === "1";
}

export function isReversible(kind: ApprovalKind): boolean {
  return REVERSIBLE.has(kind);
}

/** Genuinely useful risk descriptions shown in the approval prompt. */
export function describeRisk(
  kind: ApprovalKind,
  detail: { command?: string; paths?: string[] } = {},
): string[] {
  const paths = detail.paths ?? [];
  const pathList = paths.length > 0 ? paths.join(", ") : "(no paths specified)";
  switch (kind) {
    case "file_create":
      return [`Creates new files: ${pathList}`, "New files become part of the project and are tracked as changes"];
    case "file_write":
      return [
        `Overwrites existing content in: ${pathList}`,
        "Any uncommitted work in these files is replaced (recoverable from a checkpoint)",
      ];
    case "file_delete":
      return [
        "This permanently removes files and cannot be undone without a checkpoint",
        "Any uncommitted work in these files is lost",
      ];
    case "command":
      return [
        `Runs the command with your user's privileges: ${detail.command ?? "(unknown command)"}`,
        "The command can read, modify or delete anything your user can access",
      ];
    case "dependency_install":
      return [
        "Downloads third-party packages from the network",
        "Install scripts from these packages run automatically and may execute arbitrary code",
      ];
    case "git":
      return [
        "May commit, amend or push your work",
        "A push publishes the changes to a remote others may see",
      ];
    case "deploy":
      return [
        "Publishes the project to an external environment",
        "Changes may become visible to real users immediately",
      ];
    case "network":
      return [
        "Sends data to an external service",
        "Data leaving your machine cannot be recalled and may be logged remotely",
      ];
    case "credentials":
      return [
        "Changes stored authentication credentials",
        "A wrong value can lock you out until it is corrected",
      ];
    case "paid_usage":
      return [
        "This action consumes a metered, paid resource",
        "It may incur real cost against your account balance",
      ];
    case "sensitive_path":
      return [
        `Touches a sensitive path: ${pathList}`,
        "Sensitive paths often contain secrets or machine-level configuration; changes can be hard to reverse",
      ];
    default:
      return ["This action has side effects that may be difficult to reverse"];
  }
}

export function requestApproval(
  input: Omit<ApprovalRequest, "id" | "status" | "requestedAt">,
): ApprovalRequest {
  const request: ApprovalRequest = {
    ...input,
    id: crypto.randomUUID(),
    status: "pending",
    requestedAt: new Date().toISOString(),
    risks:
      input.risks && input.risks.length > 0
        ? input.risks
        : describeRisk(input.kind, { command: input.command, paths: input.affected }),
    reversible: input.reversible ?? isReversible(input.kind),
  };
  insertApproval(request);
  audit({
    actor: "omni-flow",
    action: "approval.requested",
    target: request.id,
    outcome: "info",
    detail: `${request.kind}: ${request.title}`,
  });
  return request;
}

export function decideApproval(
  id: string,
  decision: "approved" | "rejected" | "changes_requested",
  note?: string,
): ApprovalRequest {
  const existing = getApproval(id);
  if (!existing) throw new Error(`Approval not found: ${id}`);
  const decidedAt = new Date().toISOString();
  updateApprovalStatus(id, decision, decidedAt, note);
  audit({
    actor: "user",
    action: `approval.${decision}`,
    target: id,
    outcome: decision === "approved" ? "allowed" : "denied",
    detail: note,
  });
  const updated = getApproval(id);
  if (!updated) throw new Error(`Approval disappeared after update: ${id}`);
  return updated;
}

export function pendingApprovals(): ApprovalRequest[] {
  return listApprovals("pending");
}

/**
 * Poll for a decision, marking the request expired if the timeout elapses.
 * Defaults to a ten minute wait.
 */
export async function awaitApproval(id: string, timeoutMs = 10 * 60 * 1000): Promise<ApprovalRequest> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const current = getApproval(id);
    if (!current) throw new Error(`Approval not found: ${id}`);
    if (current.status !== "pending") return current;
    if (Date.now() >= deadline) {
      updateApprovalStatus(id, "expired", new Date().toISOString());
      const expired = getApproval(id);
      if (!expired) throw new Error(`Approval disappeared after expiry: ${id}`);
      return expired;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
