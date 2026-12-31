import crypto from "node:crypto";
import type {
  CompletionRequest,
  CompletionResult,
  ManusTask,
  ManusTaskStatus,
  ProviderMeta,
  ProviderStatus,
} from "@shared/types";
import { ProviderError } from "@shared/types";
import {
  configureCredential,
  configViewFor,
  providerStatusFromError,
  readUsage,
} from "./openaiCompatible.ts";
import { deleteCredential, getCredential, isConfigured } from "../security/secrets.ts";
import type { CredentialRecord } from "../security/secrets.ts";
import { assertOk, httpJson } from "./http.ts";
import type { ProviderAdapter } from "./types.ts";

/**
 * Manus does not expose a chat completion endpoint — it is an external *agent*
 * that executes whole tasks. It therefore implements the normal `ProviderAdapter`
 * surface (so it shows up in status lists and settings) plus a dedicated task
 * API. `complete()` is intentionally unsupported.
 */

export interface ManusAgentApi {
  submitTask(input: {
    prompt: string;
    projectId?: string;
    attachments?: Array<{ name: string; content: string }>;
  }): Promise<ManusTask>;
  getTask(externalId: string): Promise<ManusTask>;
  cancelTask(externalId: string): Promise<ManusTask>;
}

const meta: ProviderMeta = {
  id: "manus",
  name: "Manus",
  vendor: "Manus",
  kind: "agent",
  defaultBaseUrl: "https://api.manus.im/v1",
  docsUrl: "https://manus.im",
  authModes: ["apiKey"],
  officialApiNote:
    "Manus is an agent product without a documented, stable public task API. The base URL below is a placeholder: the exact endpoint and paths must be confirmed against your Manus account or plan before use. Set a custom base URL in settings once the correct endpoint is known.",
  models: [
    {
      id: "manus-agent",
      label: "Manus Agent",
      contextWindow: 200_000,
      capabilities: ["agentic", "research", "long-context", "documentation"],
    },
  ],
  supports: {
    streaming: false,
    tools: true,
    vision: true,
    jsonMode: false,
    webSearch: true,
    usageReporting: false,
  },
};

/** Normalise a vendor status string into our ManusTaskStatus union. */
export function mapManusStatus(raw: string): ManusTaskStatus {
  switch (raw.toLowerCase().trim()) {
    case "queued":
    case "pending":
    case "created":
    case "waiting":
      return "queued";
    case "running":
    case "in_progress":
    case "in-progress":
    case "processing":
    case "working":
      return "running";
    case "succeeded":
    case "completed":
    case "complete":
    case "success":
    case "finished":
    case "done":
      return "completed";
    case "error":
    case "failed":
    case "failure":
      return "failed";
    case "cancelled":
    case "canceled":
      return "cancelled";
    default:
      return "unknown";
  }
}

interface RawManusTask {
  id?: string;
  task_id?: string;
  externalId?: string;
  prompt?: string;
  status?: string;
  progress?: string;
  result?: string | { output?: string };
  artifacts?: Array<{ name: string; url?: string; content?: string }>;
  createdAt?: string;
  created_at?: string;
  updatedAt?: string;
  updated_at?: string;
}

/** Pure mapping from a raw vendor payload to our ManusTask shape. */
export function toManusTask(raw: RawManusTask, fallback: { id?: string; prompt?: string } = {}): ManusTask {
  const now = new Date().toISOString();
  const result = typeof raw?.result === "string" ? raw.result : raw?.result?.output;
  return {
    id: fallback.id ?? crypto.randomUUID(),
    externalId: String(raw?.id ?? raw?.task_id ?? raw?.externalId ?? fallback.id ?? ""),
    prompt: String(raw?.prompt ?? fallback.prompt ?? ""),
    status: mapManusStatus(String(raw?.status ?? "")),
    progress: raw?.progress ?? undefined,
    result: result ?? undefined,
    artifacts: Array.isArray(raw?.artifacts) ? raw.artifacts : [],
    createdAt: raw?.createdAt ?? raw?.created_at ?? now,
    updatedAt: raw?.updatedAt ?? raw?.updated_at ?? now,
  };
}

function baseUrl(cred: CredentialRecord | null): string {
  return (cred?.baseUrl?.trim() || meta.defaultBaseUrl!).replace(/\/+$/, "");
}

function requireCredential(): CredentialRecord {
  const cred = getCredential("manus");
  if (!cred?.apiKey) {
    throw new ProviderError("manus", "auth_failed", `${meta.name}: no API key configured.`);
  }
  return cred;
}

function raiseIfEndpointMissing(res: { status: number; text: string }): void {
  if (res.status === 404 || res.status === 501) {
    throw new ProviderError(
      "manus",
      "outage",
      `Manus: task endpoint unavailable (HTTP ${res.status}). The Manus task API endpoint must be configured for your plan.`,
      { statusCode: res.status },
    );
  }
}

function authHeaders(apiKey: string): Record<string, string> {
  return { authorization: `Bearer ${apiKey}` };
}

const manusProvider: ProviderAdapter & ManusAgentApi = {
  meta,

  isConfigured: () => isConfigured("manus"),

  configView: () => configViewFor(meta, meta.defaultBaseUrl!),

  configure: (options) => configureCredential("manus", options),

  clear: () => deleteCredential("manus"),

  async healthCheck(): Promise<ProviderStatus> {
    const checkedAt = new Date().toISOString();
    if (!isConfigured("manus")) {
      return {
        id: "manus",
        configured: false,
        health: "unconfigured",
        detail: "No credentials stored for this provider.",
        checkedAt,
      };
    }
    const cred = getCredential("manus");
    const started = Date.now();
    try {
      const res = await httpJson("manus", `${baseUrl(cred)}/tasks`, {
        method: "GET",
        headers: authHeaders(cred?.apiKey ?? ""),
        label: meta.name,
      });
      raiseIfEndpointMissing(res);
      assertOk("manus", res, meta.name);
      return {
        id: "manus",
        configured: true,
        health: "healthy",
        checkedAt,
        latencyMs: Date.now() - started,
        usage: readUsage("manus"),
      };
    } catch (err) {
      return providerStatusFromError("manus", err, checkedAt);
    }
  },

  async complete(_request: CompletionRequest): Promise<CompletionResult> {
    throw new ProviderError(
      "manus",
      "outage",
      "Manus is an agent provider. It runs through the Manus task API (manusAgentApi.submitTask), not a chat completion endpoint.",
    );
  },

  usage: async () => readUsage("manus"),

  async submitTask(input): Promise<ManusTask> {
    const cred = requireCredential();
    const res = await httpJson("manus", `${baseUrl(cred)}/tasks`, {
      method: "POST",
      headers: authHeaders(cred.apiKey ?? ""),
      body: {
        prompt: input.prompt,
        projectId: input.projectId,
        attachments: input.attachments,
      },
      label: meta.name,
    });
    raiseIfEndpointMissing(res);
    assertOk("manus", res, meta.name);
    const task = toManusTask(res.data as RawManusTask, { prompt: input.prompt });
    return { ...task, projectId: input.projectId };
  },

  async getTask(externalId: string): Promise<ManusTask> {
    const cred = requireCredential();
    const res = await httpJson("manus", `${baseUrl(cred)}/tasks/${encodeURIComponent(externalId)}`, {
      method: "GET",
      headers: authHeaders(cred.apiKey ?? ""),
      label: meta.name,
    });
    raiseIfEndpointMissing(res);
    assertOk("manus", res, meta.name);
    return toManusTask(res.data as RawManusTask, { id: externalId });
  },

  async cancelTask(externalId: string): Promise<ManusTask> {
    const cred = requireCredential();
    const res = await httpJson(
      "manus",
      `${baseUrl(cred)}/tasks/${encodeURIComponent(externalId)}/cancel`,
      {
        method: "POST",
        headers: authHeaders(cred.apiKey ?? ""),
        body: {},
        label: meta.name,
      },
    );
    raiseIfEndpointMissing(res);
    assertOk("manus", res, meta.name);
    const raw = res.data as RawManusTask;
    const task = toManusTask(raw, { id: externalId });
    return { ...task, status: raw?.status ? mapManusStatus(String(raw.status)) : "cancelled" };
  },
};

export const manusAdapter: ProviderAdapter & ManusAgentApi = manusProvider;

export const manusAgentApi: ManusAgentApi = {
  submitTask: (input) => manusProvider.submitTask(input),
  getTask: (externalId) => manusProvider.getTask(externalId),
  cancelTask: (externalId) => manusProvider.cancelTask(externalId),
};
