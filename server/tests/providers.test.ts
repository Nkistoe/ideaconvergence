import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProviderId, ProviderMeta } from "@shared/types";

/**
 * These tests never touch the network. `fetch` is stubbed per test and
 * credentials are written into a throwaway OMNI_DEV_HOME created in `beforeAll`.
 *
 * Module import order matters: `config.ts` resolves OMNI_DEV_HOME once at import
 * time, so every server module below is imported dynamically *after* the env var
 * is set.
 */

let http!: typeof import("../src/providers/http.ts");
let secrets!: typeof import("../src/security/secrets.ts");
let registry!: typeof import("../src/providers/registry.ts");
let oc!: typeof import("../src/providers/openaiCompatible.ts");
let anthropicMod!: typeof import("../src/providers/anthropic.ts");
let googleMod!: typeof import("../src/providers/google.ts");
let manusMod!: typeof import("../src/providers/manus.ts");

let tmpHome: string;

beforeAll(async () => {
  tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "omni-test-"));
  process.env.OMNI_DEV_HOME = tmpHome;

  http = await import("../src/providers/http.ts");
  secrets = await import("../src/security/secrets.ts");
  registry = await import("../src/providers/registry.ts");
  oc = await import("../src/providers/openaiCompatible.ts");
  anthropicMod = await import("../src/providers/anthropic.ts");
  googleMod = await import("../src/providers/google.ts");
  manusMod = await import("../src/providers/manus.ts");
});

afterAll(() => {
  vi.unstubAllGlobals();
  fs.rmSync(tmpHome, { recursive: true, force: true });
});

beforeEach(() => {
  vi.unstubAllGlobals();
  for (const adapter of registry.allAdapters()) {
    secrets.deleteCredential(adapter.meta.id);
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const fakeMeta: ProviderMeta = {
  id: "openai",
  name: "OpenAI",
  vendor: "OpenAI",
  kind: "chat",
  defaultBaseUrl: "https://fake.test/v1",
  docsUrl: "https://fake.test/docs",
  authModes: ["apiKey"],
  models: [{ id: "fake-model", label: "Fake", contextWindow: 1_000, capabilities: ["coding"] }],
  supports: {
    streaming: false,
    tools: false,
    vision: false,
    jsonMode: true,
    webSearch: false,
    usageReporting: true,
  },
};

describe("provider registry", () => {
  it("exposes a meta with models and capabilities for every adapter", () => {
    const adapters = registry.allAdapters();
    expect(adapters.length).toBeGreaterThan(0);
    for (const adapter of adapters) {
      expect(adapter.meta.models.length).toBeGreaterThan(0);
      for (const model of adapter.meta.models) {
        expect(model.capabilities.length).toBeGreaterThan(0);
      }
    }
  });

  it("throws for an unknown provider id", () => {
    expect(() => registry.getAdapter("nope" as ProviderId)).toThrow(/Unknown provider/);
  });
});

describe("classifyFailure", () => {
  it("maps status codes and message fragments to failure kinds", () => {
    expect(http.classifyFailure(401, "").kind).toBe("auth_failed");
    expect(http.classifyFailure(402, "").kind).toBe("quota_exceeded");
    expect(http.classifyFailure(400, '{"error":"insufficient_quota"}').kind).toBe("quota_exceeded");
    expect(http.classifyFailure(429, "").kind).toBe("rate_limited");
    expect(http.classifyFailure(503, "").kind).toBe("outage");
    expect(http.classifyFailure(400, '{"error":"rate_limit_exceeded"}').kind).toBe("rate_limited");
  });
});

describe("OpenAI-compatible adapter", () => {
  it("parses a chat completion response", async () => {
    const adapter = oc.createOpenAICompatibleAdapter(fakeMeta, { baseUrl: "https://fake.test/v1" });
    adapter.configure({ apiKey: "sk-test-1234567890" });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          choices: [{ message: { content: "hi" } }],
          usage: { prompt_tokens: 3, completion_tokens: 4 },
        }),
      ),
    );

    const result = await adapter.complete({ messages: [{ role: "user", content: "hello" }] });
    expect(result.text).toBe("hi");
    expect(result.usage).toEqual({ in: 3, out: 4 });
    expect(result.model).toBe("fake-model");
  });
});

describe("Anthropic adapter", () => {
  it("hoists the system message into the top-level system field", async () => {
    anthropicMod.anthropicAdapter.configure({ apiKey: "sk-ant-test-1234567890" });

    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      jsonResponse({ content: [{ text: "ok" }], usage: { input_tokens: 1, output_tokens: 2 } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await anthropicMod.anthropicAdapter.complete({
      model: "claude-sonnet-4-5",
      messages: [
        { role: "system", content: "be nice" },
        { role: "user", content: "hi" },
      ],
    });

    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(String(init.body)) as { system?: string; messages: unknown[] };
    expect(body.system).toBe("be nice");
    expect(body.messages).toEqual([{ role: "user", content: "hi" }]);
  });
});

describe("Google adapter", () => {
  it("builds a :generateContent URL containing the model and key", async () => {
    googleMod.googleAdapter.configure({ apiKey: "AIza-test-key" });

    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      jsonResponse({
        candidates: [{ content: { parts: [{ text: "hey" }] } }],
        usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 2 },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await googleMod.googleAdapter.complete({
      model: "gemini-2.5-pro",
      messages: [{ role: "user", content: "hi" }],
    });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toContain("gemini-2.5-pro");
    expect(url).toContain(":generateContent");
    expect(url).toContain("?key=");
  });
});

describe("healthCheck", () => {
  it("returns 'unconfigured' and never throws when no credential is stored", async () => {
    await expect(registry.ADAPTERS.openai.healthCheck()).resolves.toMatchObject({
      health: "unconfigured",
      configured: false,
    });

    const status = await registry.getProviderStatus("openai", { force: true });
    expect(status.health).toBe("unconfigured");
    expect(status.configured).toBe(false);
  });
});

describe("Manus status mapping", () => {
  it("normalises vendor status strings", () => {
    expect(manusMod.mapManusStatus("running")).toBe("running");
    expect(manusMod.mapManusStatus("succeeded")).toBe("completed");
    expect(manusMod.mapManusStatus("error")).toBe("failed");
    expect(manusMod.mapManusStatus("garbage")).toBe("unknown");
  });
});
