import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderError } from "@shared/types";
import type {
  CompletionRequest,
  CompletionResult,
  ProviderId,
  ProviderMeta,
  ProviderStatus,
} from "@shared/types";

/**
 * Omni Flow handoff engine tests.
 *
 * The temp directories and env vars are set at module scope so that `CONFIG`
 * (resolved once at import time) points at the throwaway home. Server modules
 * are then imported dynamically inside `beforeAll`, *after* the provider
 * registry is mocked — ESM hoists static imports above this setup, so static
 * server imports would capture the wrong environment.
 */

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "omni-flow-"));
const home = path.join(tmpRoot, "home");
const workspace = path.join(tmpRoot, "workspace");
process.env.OMNI_DEV_HOME = home;
process.env.OMNI_DEV_WORKSPACE = workspace;

interface MockState {
  metas: Record<string, ProviderMeta>;
  statuses: ProviderStatus[];
  completeImpl: Record<string, (req: CompletionRequest) => Promise<CompletionResult>>;
  completeCalls: Record<string, number>;
}

const h = vi.hoisted((): { state: MockState } => {
  const supports = {
    streaming: false,
    tools: true,
    vision: false,
    jsonMode: true,
    webSearch: false,
    usageReporting: true,
  };
  const metas = {
    openai: {
      id: "openai",
      name: "OpenAI",
      vendor: "OpenAI",
      kind: "chat",
      defaultBaseUrl: "https://api.openai.test/v1",
      docsUrl: "https://openai.test",
      authModes: ["apiKey"],
      models: [
        {
          id: "gpt-coding",
          label: "GPT Coding",
          contextWindow: 128_000,
          capabilities: ["coding", "reasoning", "debugging"],
          costPerMTokIn: 3,
          costPerMTokOut: 15,
        },
      ],
      supports,
    },
    anthropic: {
      id: "anthropic",
      name: "Anthropic",
      vendor: "Anthropic",
      kind: "chat",
      defaultBaseUrl: "https://api.anthropic.test/v1",
      docsUrl: "https://anthropic.test",
      authModes: ["apiKey"],
      models: [
        {
          id: "claude-x",
          label: "Claude X",
          contextWindow: 200_000,
          capabilities: ["reasoning", "coding", "long-context"],
          costPerMTokIn: 3,
          costPerMTokOut: 15,
        },
      ],
      supports,
    },
    google: {
      id: "google",
      name: "Google",
      vendor: "Google",
      kind: "chat",
      defaultBaseUrl: "https://api.google.test/v1",
      docsUrl: "https://google.test",
      authModes: ["apiKey"],
      models: [
        {
          id: "gemini-x",
          label: "Gemini X",
          contextWindow: 1_000_000,
          capabilities: ["research", "long-context"],
          costPerMTokIn: 1,
          costPerMTokOut: 2,
        },
      ],
      supports,
    },
    manus: {
      id: "manus",
      name: "Manus",
      vendor: "Manus",
      kind: "agent",
      defaultBaseUrl: "https://api.manus.test/v1",
      docsUrl: "https://manus.test",
      authModes: ["apiKey"],
      models: [
        {
          id: "manus-agent",
          label: "Manus Agent",
          contextWindow: 200_000,
          capabilities: ["agentic", "research", "long-context", "documentation"],
        },
      ],
      supports,
    },
  } as unknown as Record<string, ProviderMeta>;

  const state: MockState = { metas, statuses: [], completeImpl: {}, completeCalls: {} };
  return { state };
});

vi.mock("../src/providers/index.ts", () => {
  const st = h.state;
  const adapterFor = (id: string) => ({
    meta: st.metas[id],
    isConfigured: () => true,
    configView: () => ({ id, configured: true, inKeychain: false }),
    configure: () => {},
    clear: () => {},
    healthCheck: async (): Promise<ProviderStatus> => ({
      id: id as ProviderId,
      configured: true,
      health: "healthy",
      checkedAt: new Date().toISOString(),
    }),
    complete: async (req: CompletionRequest): Promise<CompletionResult> => {
      st.completeCalls[id] = (st.completeCalls[id] ?? 0) + 1;
      const impl = st.completeImpl[id];
      if (!impl) throw new Error(`no complete implementation for ${id}`);
      return impl(req);
    },
    usage: async () => ({}),
  });

  return {
    getAdapter: (id: string) => adapterFor(id),
    allAdapters: () => Object.keys(st.metas).map((id) => adapterFor(id)),
    listProviderMeta: () => Object.values(st.metas),
    listProviderStatuses: async (): Promise<ProviderStatus[]> => st.statuses,
    getProviderStatus: async (id: string): Promise<ProviderStatus> => ({
      id: id as ProviderId,
      configured: true,
      health: "healthy",
      checkedAt: new Date().toISOString(),
    }),
    describeProviders: () => [],
    ADAPTERS: {},
    manusAgentApi: {
      submitTask: async () => {
        throw new Error("manus submit not stubbed");
      },
      getTask: async () => {
        throw new Error("manus get not stubbed");
      },
      cancelTask: async () => {
        throw new Error("manus cancel not stubbed");
      },
    },
  };
});

let db!: typeof import("../src/db.ts");
let selection!: typeof import("../src/agents/selection.ts");
let handoff!: typeof import("../src/agents/handoff.ts");
let context!: typeof import("../src/agents/context.ts");
let approvals!: typeof import("../src/approvals.ts");

let dbCounter = 0;

function status(id: ProviderId, health: ProviderStatus["health"], configured = true): ProviderStatus {
  return { id, configured, health, checkedAt: new Date().toISOString() };
}

function seedProject(overrides: Partial<import("@shared/types").Project> = {}): void {
  const now = new Date().toISOString();
  const rootPath = path.join(workspace, "demo");
  fs.mkdirSync(rootPath, { recursive: true });
  db.upsertProject({
    id: "proj1",
    name: "Demo",
    rootPath,
    description: "Demo project",
    createdAt: now,
    updatedAt: now,
    autoHandoff: true,
    ...overrides,
  });
}

function seedTask(overrides: Partial<import("@shared/types").AgentTask> = {}): void {
  const now = new Date().toISOString();
  db.upsertTask({
    id: "task1",
    projectId: "proj1",
    title: "Implement login",
    description: "Add a login form",
    type: "coding",
    status: "pending",
    dependsOn: [],
    attempts: [],
    handoffCount: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });
}

beforeAll(async () => {
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(home, { recursive: true });

  db = await import("../src/db.ts");
  db.useDatabaseAt(path.join(home, "handoff-0.sqlite"));

  selection = await import("../src/agents/selection.ts");
  handoff = await import("../src/agents/handoff.ts");
  context = await import("../src/agents/context.ts");
  approvals = await import("../src/approvals.ts");
});

afterAll(() => {
  try {
    db?.closeDb();
  } catch {
    /* already closed */
  }
  try {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
});

beforeEach(() => {
  dbCounter += 1;
  db.useDatabaseAt(path.join(home, `handoff-${dbCounter}.sqlite`));
  h.state.statuses = [];
  h.state.completeImpl = {};
  h.state.completeCalls = {};
});

describe("rankProviders", () => {
  it("excludes an unconfigured provider and records a reason", () => {
    const ranked = selection.rankProviders({
      taskType: "coding",
      requiredContextTokens: 1_000,
      statuses: [status("openai", "healthy", false), status("google", "healthy", true)],
    });

    const openai = ranked.find((c) => c.providerId === "openai");
    expect(openai?.excluded).toBeTruthy();
    expect(openai?.score).toBe(-1);

    const google = ranked.find((c) => c.providerId === "google");
    expect(google?.excluded).toBeUndefined();

    // Excluded candidates sort last.
    expect(ranked[ranked.length - 1].providerId).toBe("openai");
  });

  it("prefers a coding-strong provider over a general-purpose one for a coding task", () => {
    const ranked = selection.rankProviders({
      taskType: "coding",
      requiredContextTokens: 1_000,
      statuses: [status("google", "healthy"), status("openai", "healthy")],
    });
    const openaiIdx = ranked.findIndex((c) => c.providerId === "openai");
    const googleIdx = ranked.findIndex((c) => c.providerId === "google");
    expect(openaiIdx).toBeGreaterThanOrEqual(0);
    expect(googleIdx).toBeGreaterThanOrEqual(0);
    expect(openaiIdx).toBeLessThan(googleIdx);
  });

  it("excludes a provider whose only model has too small a context window", () => {
    const ranked = selection.rankProviders({
      taskType: "coding",
      requiredContextTokens: 500_000,
      statuses: [status("openai", "healthy"), status("google", "healthy")],
    });
    const openai = ranked.find((c) => c.providerId === "openai");
    expect(openai?.excluded).toMatch(/context/i);
    const google = ranked.find((c) => c.providerId === "google");
    expect(google?.excluded).toBeUndefined();
  });
});

describe("selectProvider", () => {
  it("returns null when every candidate is unhealthy", () => {
    const chosen = selection.selectProvider({
      taskType: "coding",
      requiredContextTokens: 1_000,
      statuses: [status("openai", "rate_limited"), status("google", "outage")],
    });
    expect(chosen).toBeNull();
  });
});

describe("isRetryable", () => {
  it("treats timeouts as retryable but quotas as terminal", () => {
    expect(handoff.isRetryable("timeout")).toBe(true);
    expect(handoff.isRetryable("quota_exceeded")).toBe(false);
  });
});

describe("executeTaskWithHandoff", () => {
  it("hands off from a rate-limited provider to the next best and completes", async () => {
    seedProject();
    seedTask({ type: "coding" });
    h.state.statuses = [
      status("openai", "healthy"),
      status("anthropic", "rate_limited"),
      status("google", "healthy"),
    ];
    h.state.completeImpl.openai = async () => {
      throw new ProviderError("openai", "rate_limited", "429 Too Many Requests");
    };
    h.state.completeImpl.google = async () => ({
      providerId: "google",
      model: "gemini-x",
      text: "implemented the login form",
    });

    const outcome = await handoff.executeTaskWithHandoff({ projectId: "proj1", taskId: "task1" });

    expect(outcome.status).toBe("completed");
    expect(outcome.completedBy).toBe("google");

    const records = db.listHandoffs("proj1");
    expect(records.length).toBe(1);
    // `rate_limited` (ProviderFailureKind) maps to the `rate_limit` handoff reason.
    expect(records[0].reason).toBe("rate_limit");
    expect(records[0].rationale.length).toBeGreaterThan(0);

    const task = db.getTask("task1");
    expect(task?.attempts.length).toBe(2);
    expect(task?.handoffCount).toBe(1);
    expect(task?.status).toBe("completed");
  });

  it("escalates when every provider fails", async () => {
    seedProject();
    seedTask({ type: "coding" });
    h.state.statuses = [
      status("openai", "healthy"),
      status("anthropic", "healthy"),
      status("google", "healthy"),
    ];
    const boom = (id: ProviderId) => async () => {
      throw new ProviderError(id, "quota_exceeded", "insufficient quota");
    };
    h.state.completeImpl.openai = boom("openai");
    h.state.completeImpl.anthropic = boom("anthropic");
    h.state.completeImpl.google = boom("google");

    const outcome = await handoff.executeTaskWithHandoff({ projectId: "proj1", taskId: "task1" });

    expect(outcome.status).toBe("escalated");
    const task = db.getTask("task1");
    expect(task?.status).toBe("failed");
    expect((task?.error ?? "").length).toBeGreaterThan(0);

    const records = db.listHandoffs("proj1");
    expect(records.some((record) => record.escalated)).toBe(true);
  });

  it("does not silently switch when autoHandoff is disabled and the pinned provider is unavailable", async () => {
    seedProject();
    seedTask({ type: "coding", preferredProvider: "openai" });
    h.state.statuses = [status("openai", "rate_limited"), status("google", "healthy")];
    h.state.completeImpl.google = async () => ({
      providerId: "google",
      model: "gemini-x",
      text: "should never run",
    });

    const outcome = await handoff.executeTaskWithHandoff({
      projectId: "proj1",
      taskId: "task1",
      autoHandoff: false,
    });

    expect(outcome.status).toBe("escalated");
    expect(outcome.attempts.length).toBe(1);
    expect(h.state.completeCalls.google ?? 0).toBe(0);
  });

  it("returns an already-completed task unchanged and makes no provider calls", async () => {
    seedProject();
    seedTask({ type: "coding", status: "completed", result: "done already", completedBy: "openai" });
    h.state.completeImpl.openai = async () => ({
      providerId: "openai",
      model: "gpt-coding",
      text: "should never run",
    });

    const outcome = await handoff.executeTaskWithHandoff({ projectId: "proj1", taskId: "task1" });

    expect(outcome.status).toBe("completed");
    expect(outcome.result).toBe("done already");
    expect(h.state.completeCalls.openai ?? 0).toBe(0);
  });
});

describe("context", () => {
  it("estimates tokens at roughly four characters each", () => {
    expect(context.estimateTokens("abcd")).toBe(1);
  });

  it("renders a delimited context block", async () => {
    seedProject();
    seedTask({ title: "Implement login", description: "Add a login form" });
    const pkg = await context.buildContextPackage({ projectId: "proj1", currentTaskId: "task1" });
    const messages = context.renderContextPackage(pkg);
    const joined = messages.map((message) => message.content).join("\n");
    expect(joined).toContain("OMNI DEV PROJECT CONTEXT");
  });
});

describe("approvals", () => {
  it("describes the risk of deleting files", () => {
    const risks = approvals.describeRisk("file_delete", { paths: ["a.ts"] });
    expect(Array.isArray(risks)).toBe(true);
    expect(risks.length).toBeGreaterThan(0);
  });
});
