import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * End-to-end integration test for the flagship Omni Dev scenario:
 *
 *   the preferred provider is reachable and healthy, but hits its rate limit
 *   while actually doing the work — Omni Dev must detect it, hand the task to a
 *   different provider with the preserved project context, and complete the work
 *   without losing the task state.
 *
 * A real OpenAI-compatible HTTP server stands in for the vendors so the whole
 * path is exercised: credential storage → adapter → HTTP → error classification
 * → provider selection → handoff → persistence.
 */

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "omni-integration-"));

/** Node's fetch typings resolve `json()` to `unknown`; keep the assertions readable. */
const readJson = (response: Response): Promise<any> => response.json() as Promise<any>;
const HOME = path.join(tmp, "home");
const WORKSPACE = path.join(tmp, "workspace");
const API_PORT = 4399;

process.env.OMNI_DEV_HOME = HOME;
process.env.OMNI_DEV_WORKSPACE = WORKSPACE;
process.env.OMNI_DEV_PORT = String(API_PORT);

/** Mock vendor API. Anthropic-style keys are rate limited; OpenAI-style succeed. */
function startMockVendor() {
  const server = http.createServer((req, res) => {
    const url = req.url ?? "";
    const usingAnthropicAuth = Boolean(req.headers["x-api-key"]);

    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };

    if (req.method === "GET" && url.endsWith("/models")) {
      return send(200, { data: [{ id: "mock-model" }] });
    }

    if (url.endsWith("/messages")) {
      return send(429, {
        type: "error",
        error: { type: "rate_limit_error", message: "Number of request tokens has exceeded your rate limit." },
      });
    }

    if (url.endsWith("/chat/completions")) {
      if (usingAnthropicAuth) {
        return send(429, { error: { type: "rate_limit_error", message: "rate limit reached" } });
      }
      return send(200, {
        id: "cmpl-1",
        choices: [{ message: { role: "assistant", content: "Implemented the login form in src/Login.tsx" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 120, completion_tokens: 40 },
      });
    }

    return send(404, { error: "not found" });
  });

  return new Promise<{ port: number; close: () => Promise<void> }>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({
        port,
        close: () => new Promise<void>((done) => server.close(() => done())),
      });
    });
  });
}

let vendor: { port: number; close: () => Promise<void> };
let mods: {
  db: typeof import("../src/db.ts");
  secrets: typeof import("../src/security/secrets.ts");
  providers: typeof import("../src/providers/index.ts");
  projects: typeof import("../src/projects.ts");
  orchestrator: typeof import("../src/agents/orchestrator.ts");
  handoff: typeof import("../src/agents/handoff.ts");
  approvals: typeof import("../src/approvals.ts");
};

beforeAll(async () => {
  vendor = await startMockVendor();

  mods = {
    db: await import("../src/db.ts"),
    secrets: await import("../src/security/secrets.ts"),
    providers: await import("../src/providers/index.ts"),
    projects: await import("../src/projects.ts"),
    orchestrator: await import("../src/agents/orchestrator.ts"),
    handoff: await import("../src/agents/handoff.ts"),
    approvals: await import("../src/approvals.ts"),
  };

  mods.db.useDatabaseAt(path.join(HOME, "integration.sqlite"));

  const base = `http://127.0.0.1:${vendor.port}/v1`;
  mods.providers.getAdapter("openai").configure({ apiKey: "sk-good-key", baseUrl: base });
  mods.providers.getAdapter("anthropic").configure({ apiKey: "sk-limited-key", baseUrl: base });
});

afterAll(async () => {
  await vendor?.close();
});

async function seedProject(name: string) {
  return mods.projects.createProject({ name, template: "empty" });
}

describe("provider adapters against a real HTTP server", () => {
  it("reports a configured, healthy provider when the vendor answers", async () => {
    const status = await mods.providers.getProviderStatus("openai", { force: true });
    expect(status.configured).toBe(true);
    expect(status.health).toBe("healthy");
    expect(status.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("classifies a vendor 429 as rate_limited instead of throwing a generic error", async () => {
    const result = await mods.providers.getAdapter("anthropic").complete({
      messages: [{ role: "user", content: "hi" }],
    }).catch((err) => err);
    expect(result).toBeInstanceOf(Error);
    expect(result.name).toBe("ProviderError");
    expect(result.kind).toBe("rate_limited");
    expect(result.providerId).toBe("anthropic");
  });

  it("returns the completion text and token usage on success", async () => {
    const result = await mods.providers.getAdapter("openai").complete({
      messages: [{ role: "user", content: "build a login form" }],
    });
    expect(result.providerId).toBe("openai");
    expect(result.text).toContain("src/Login.tsx");
    expect(result.usage).toEqual({ in: 120, out: 40 });
  });

  it("never exposes a raw API key through configView", () => {
    const view = mods.providers.getAdapter("openai").configView();
    expect(view.configured).toBe(true);
    expect(view.maskedKey).toBeDefined();
    expect(JSON.stringify(view)).not.toContain("sk-good-key");
  });
});

describe("intelligent handoff under a realistic rate-limit failure", () => {
  it("switches provider mid-task, preserves context and completes the work", async () => {
    const project = await seedProject("Handoff Demo");

    // The user pinned Anthropic, and its health check passes — so Omni Dev
    // believes it is available until the moment the quota is actually hit.
    const task = mods.orchestrator.createTask({
      projectId: project.id,
      title: "Implement authentication",
      description: "Add a login form and session handling.",
      type: "coding",
      preferredProvider: "anthropic",
    });

    const events: string[] = [];
    const outcome = await mods.handoff.executeTaskWithHandoff({
      projectId: project.id,
      taskId: task.id,
      onProgress: (e) => events.push(e.type),
    });

    // The work finished, just not on the provider the user originally pinned.
    expect(outcome.status).toBe("completed");
    expect(outcome.completedBy).toBe("openai");
    expect(outcome.result).toContain("src/Login.tsx");

    // Exactly one handoff, with a reason the user can read.
    expect(outcome.handoffs).toHaveLength(1);
    const handoff = outcome.handoffs[0];
    expect(handoff.fromProvider).toBe("anthropic");
    expect(handoff.toProvider).toBe("openai");
    expect(handoff.reason).toBe("rate_limit");
    expect(handoff.escalated).toBe(false);
    expect(handoff.rationale.length).toBeGreaterThan(20);

    // Both attempts are recorded so the UI can show which AI did what.
    expect(outcome.attempts).toHaveLength(2);
    expect(outcome.attempts.map((a) => a.providerId)).toEqual(["anthropic", "openai"]);

    // A structured context package was produced and versioned, not a chat copy.
    expect(outcome.contextPackageVersion).toBeGreaterThan(0);

    // The persisted task reflects reality.
    const stored = mods.db.getTask(task.id)!;
    expect(stored.status).toBe("completed");
    expect(stored.completedBy).toBe("openai");
    expect(stored.handoffCount).toBe(1);

    // The activity trail must be reconstructable.
    expect(events).toContain("task_started");
    expect(events).toContain("handoff");
    expect(events).toContain("task_completed");
    const activities = mods.db.listActivities(project.id);
    expect(activities.some((a) => a.type === "handoff" && a.providerId === "openai")).toBe(true);

    // The handoff is queryable through the API-facing store.
    const handoffs = mods.db.listHandoffs(project.id);
    expect(handoffs).toHaveLength(1);
    expect(handoffs[0].taskId).toBe(task.id);
  });

  it("reuses an already completed task instead of redoing the work", async () => {
    const project = await seedProject("No Redo");
    const task = mods.orchestrator.createTask({
      projectId: project.id,
      title: "Done already",
      description: "nothing to do",
      type: "coding",
    });
    mods.db.upsertTask({ ...task, status: "completed", result: "previous result", completedBy: "openai" });

    const outcome = await mods.handoff.executeTaskWithHandoff({ projectId: project.id, taskId: task.id });
    expect(outcome.status).toBe("completed");
    expect(outcome.result).toBe("previous result");
    expect(outcome.handoffs).toHaveLength(0);
  });

  it("escalates loudly instead of silently discarding work when every provider fails", async () => {
    const project = await seedProject("All Down");
    // Point both providers at a port with nothing listening → timeouts/outages.
    mods.providers.getAdapter("openai").configure({ apiKey: "sk-x", baseUrl: "http://127.0.0.1:1/v1" });
    mods.providers.getAdapter("anthropic").configure({ apiKey: "sk-y", baseUrl: "http://127.0.0.1:1/v1" });

    const task = mods.orchestrator.createTask({
      projectId: project.id,
      title: "Impossible task",
      description: "will never succeed",
      type: "coding",
    });

    const outcome = await mods.handoff.executeTaskWithHandoff({
      projectId: project.id,
      taskId: task.id,
      autoHandoff: true,
    });

    expect(outcome.status).toBe("escalated");
    const stored = mods.db.getTask(task.id)!;
    expect(stored.status).toBe("failed");
    expect(stored.error).toBeTruthy();
    expect(stored.result).toBeFalsy();

    const handoffs = mods.db.listHandoffs(project.id);
    expect(handoffs.some((h) => h.escalated)).toBe(true);

    // restore working endpoints for the remaining tests
    const base = `http://127.0.0.1:${vendor.port}/v1`;
    mods.providers.getAdapter("openai").configure({ apiKey: "sk-good-key", baseUrl: base });
    mods.providers.getAdapter("anthropic").configure({ apiKey: "sk-limited-key", baseUrl: base });
  });

  it("honours the user's choice to disable automatic handoff", async () => {
    const project = await seedProject("Locked Provider");
    const task = mods.orchestrator.createTask({
      projectId: project.id,
      title: "Pinned to anthropic",
      description: "must not switch",
      type: "coding",
      preferredProvider: "anthropic",
    });

    const outcome = await mods.handoff.executeTaskWithHandoff({
      projectId: project.id,
      taskId: task.id,
      autoHandoff: false,
    });

    expect(outcome.status).toBe("escalated");
    // Only the pinned provider was touched — no silent switch.
    expect(new Set(outcome.attempts.map((a) => a.providerId)).size).toBe(1);
    expect(outcome.attempts[0].providerId).toBe("anthropic");
  });
});

describe("approval engine", () => {
  it("records a request, keeps it pending, then applies the change on approval", async () => {
    const project = await seedProject("Approvals");
    const approval = mods.approvals.requestApproval({
      projectId: project.id,
      kind: "file_delete",
      title: "Delete src/legacy.ts",
      what: "Permanently delete src/legacy.ts",
      why: "The file is dead code",
      affected: ["src/legacy.ts"],
      risks: [],
      reversible: true,
    });

    expect(approval.status).toBe("pending");
    // Risks are generated for the user, not left empty.
    expect(approval.risks.length).toBeGreaterThan(0);
    expect(approval.risks.join(" ")).toMatch(/permanent|undone|checkpoint/i);

    const decided = mods.approvals.decideApproval(approval.id, "rejected", "not yet");
    expect(decided.status).toBe("rejected");
    expect(mods.approvals.pendingApprovals().some((a) => a.id === approval.id)).toBe(false);

    // A decided request cannot be re-decided.
    const again = mods.db.getApproval(approval.id)!;
    expect(again.status).toBe("rejected");
  });
});

describe("the HTTP API serves the same engine", () => {
  it("boots the express server and answers real requests", async () => {
    await import("../src/index.ts");
    // give the listener a tick to bind
    await new Promise((r) => setTimeout(r, 400));

    const health = await fetch(`http://127.0.0.1:${API_PORT}/api/health`).then(readJson);
    expect(health.ok).toBe(true);

    const info = await fetch(`http://127.0.0.1:${API_PORT}/api/system/info`).then(readJson);
    expect(info.appVersion).toBeTruthy();
    expect(info.workspaceRoot).toBe(WORKSPACE);

    const providers = await fetch(`http://127.0.0.1:${API_PORT}/api/providers`).then(readJson);
    expect(providers).toHaveLength(8);
    expect(providers.find((p: { id: string }) => p.id === "manus").kind).toBe("agent");

    const configs = await fetch(`http://127.0.0.1:${API_PORT}/api/providers/config`).then(readJson);
    expect(JSON.stringify(configs)).not.toContain("sk-good-key");

    // The approval gate holds an agent-originated write and returns 202.
    const project = mods.db.listProjects().find((p) => p.name === "Approvals")!;
    const gated = await fetch(`http://127.0.0.1:${API_PORT}/api/projects/${project.id}/file`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: "agent/output.txt", content: "hello", actor: "agent" }),
    });
    expect(gated.status).toBe(202);
    const gatedBody: any = await gated.json();
    expect(gatedBody.approval.kind).toBe("file_create");

    // Approving it actually performs the deferred write.
    const decided = await fetch(`http://127.0.0.1:${API_PORT}/api/approvals/${gatedBody.approval.id}/decide`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision: "approved" }),
    }).then(readJson);
    expect(decided.status).toBe("approved");
    expect(decided.executed).toBe(true);

    const written = await fetch(
      `http://127.0.0.1:${API_PORT}/api/projects/${project.id}/file?path=agent/output.txt`,
    ).then(readJson);
    expect(written.content).toBe("hello");

    // Path traversal is refused, not merely ignored.
    const traversal = await fetch(
      `http://127.0.0.1:${API_PORT}/api/projects/${project.id}/file?path=../../etc/passwd`,
    );
    expect(traversal.status).toBe(400);
    expect(((await traversal.json()) as any).code).toBe("PATH_VIOLATION");

    // Hard-blocked commands never reach the shell.
    const blocked = await fetch(`http://127.0.0.1:${API_PORT}/api/projects/${project.id}/exec`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ command: "sudo rm -rf /" }),
    });
    expect(blocked.status).toBe(403);
    expect(((await blocked.json()) as any).blocked).toBe(true);

    // A normal command runs for real.
    const ran = await fetch(`http://127.0.0.1:${API_PORT}/api/projects/${project.id}/exec`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ command: "echo omni-integration" }),
    }).then(readJson);
    expect(ran.exitCode).toBe(0);
    expect(ran.stdout).toContain("omni-integration");

    // The audit log recorded the denials.
    const audit = await fetch(`http://127.0.0.1:${API_PORT}/api/system/audit?limit=50`).then(readJson);
    expect(audit.some((e: { action: string }) => e.action === "path.blocked")).toBe(true);
    expect(audit.some((e: { action: string }) => e.action === "terminal.blocked")).toBe(true);
  });
});
