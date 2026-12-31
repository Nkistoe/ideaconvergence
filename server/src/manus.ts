import crypto from "node:crypto";
import {
  getManusTask,
  getSetting,
  insertActivity,
  latestContextVersion,
  listManusTasks,
  setSetting,
  upsertManusTask,
} from "./db.ts";
import { audit } from "./security/audit.ts";
import { manusAgentApi } from "./providers/index.ts";
import { ProviderError } from "@shared/types";
import type { ManusTask } from "@shared/types";

/**
 * Manus delegation service.
 *
 * Manus is an external agent that runs whole tasks. Omni Dev hands it a prompt,
 * tracks the resulting task, and imports the finished result back into the
 * project's context. This module *never* writes to the local filesystem.
 */

const MANUS_CREDENTIAL_HINT =
  "A Manus API key must be configured in Omni AI (Settings → Providers → Manus) before delegating work to Manus.";

function actionableManusError(err: unknown): Error {
  if (err instanceof ProviderError) {
    if (err.kind === "auth_failed" || /no api key|api key/i.test(err.message)) {
      return new Error(`Manus is not configured: ${MANUS_CREDENTIAL_HINT} (${err.message})`);
    }
    return new Error(`Manus delegation failed: ${err.message}`);
  }
  return err instanceof Error ? err : new Error(String(err));
}

export async function delegateToManus(input: {
  projectId?: string;
  taskId?: string;
  prompt: string;
}): Promise<ManusTask> {
  let created: ManusTask;
  try {
    created = await manusAgentApi.submitTask({ prompt: input.prompt, projectId: input.projectId });
  } catch (err) {
    throw actionableManusError(err);
  }

  const stored: ManusTask = {
    ...created,
    projectId: input.projectId,
    taskId: input.taskId,
  };
  upsertManusTask(stored);

  if (input.projectId) {
    insertActivity({
      id: crypto.randomUUID(),
      projectId: input.projectId,
      taskId: input.taskId,
      role: "research",
      providerId: "manus",
      type: "note",
      message: `Delegated research to Manus: ${input.prompt.slice(0, 160)}`,
      at: new Date().toISOString(),
    });
  }

  audit({
    actor: "omni-flow",
    action: "manus.delegate",
    target: stored.id,
    outcome: "info",
    detail: `externalId=${stored.externalId}`,
  });

  return stored;
}

export async function refreshManusTask(id: string): Promise<ManusTask> {
  const existing = getManusTask(id);
  if (!existing) throw new Error(`Manus task not found: ${id}`);

  let latest: ManusTask;
  try {
    latest = await manusAgentApi.getTask(existing.externalId);
  } catch (err) {
    throw actionableManusError(err);
  }

  const merged: ManusTask = {
    ...existing,
    status: latest.status,
    progress: latest.progress ?? existing.progress,
    result: latest.result ?? existing.result,
    artifacts: latest.artifacts.length > 0 ? latest.artifacts : existing.artifacts,
    updatedAt: new Date().toISOString(),
  };
  upsertManusTask(merged);
  return merged;
}

export async function listManusTasksForProject(projectId: string): Promise<ManusTask[]> {
  return listManusTasks(projectId);
}

export async function importManusResult(
  id: string,
  projectId: string,
): Promise<{ task: ManusTask; contextVersion: number }> {
  const task = getManusTask(id);
  if (!task) throw new Error(`Manus task not found: ${id}`);
  if (task.status !== "completed") {
    throw new Error(`Manus task ${id} is not completed (status: ${task.status}).`);
  }

  const findings = readStringArray("manusFindings");
  findings.push(task.result ?? summarizeManusResult(task));
  setSetting("manusFindings", JSON.stringify(findings));

  audit({
    actor: "omni-flow",
    action: "manus.import",
    target: id,
    outcome: "allowed",
    detail: `project=${projectId}`,
  });

  return { task, contextVersion: latestContextVersion(projectId) };
}

function readStringArray(key: string): string[] {
  const raw = getSetting(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.map((value) => String(value)) : [];
  } catch {
    return [];
  }
}

export function summarizeManusResult(task: ManusTask): string {
  const parts: string[] = [`Manus task ${task.externalId} finished with status "${task.status}".`];
  if (task.progress) parts.push(`Progress: ${task.progress}`);
  if (task.artifacts.length > 0) parts.push(`Artifacts: ${task.artifacts.map((a) => a.name).join(", ")}.`);
  if (task.result) {
    const trimmed = task.result.trim();
    parts.push(trimmed.length > 600 ? `${trimmed.slice(0, 600)}…` : trimmed);
  }
  return parts.join(" ");
}
