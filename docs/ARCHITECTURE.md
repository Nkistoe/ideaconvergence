# Omni Dev — Architecture

**Every Intelligence. One Development Experience.**

Omni Dev is a local-first, agentic AI development environment. A user describes what they want to
build; Omni Dev coordinates multiple AI providers and specialised agents across research, planning,
coding, debugging and testing — and keeps the project moving even when a provider hits its usage
limit.

---

## 1. Runtime topology

```
┌──────────────────────────────────────────────────────────────────────────┐
│  macOS wrapper (packaging/macos/OmniDevApp.swift)                        │
│  NSApplication + WKWebView + Process launcher + Keychain helper          │
│  • starts the local backend, polls /api/health, then loads the UI        │
│  • terminates the backend on quit                                        │
└───────────────┬──────────────────────────────────────────────────────────┘
                │ http://127.0.0.1:4317
┌───────────────▼──────────────────────────────────────────────────────────┐
│  Local backend — Express + TypeScript (server/src)                       │
│                                                                          │
│  routes (index.ts)                                                       │
│    ├── fs/            explorer · diff · checkpoints · terminal · git      │
│    ├── projects.ts    project creation + templates                       │
│    ├── providers/     8 adapters + registry + HTTP error classifier      │
│    ├── agents/        roles · selection · context · handoff · orchestrator│
│    ├── approvals.ts   human-in-the-loop gate                            │
│    └── security/      path validation · credential store · audit log     │
│                                                                          │
│  persistence: node:sqlite (built-in, no native build step)               │
│  state: ~/.omni-dev  (or $OMNI_DEV_HOME)                                 │
│  workspace: ~/OmniDevProjects (or $OMNI_DEV_WORKSPACE)                   │
└───────────────┬──────────────────────────────────────────────────────────┘
                │ REST (JSON)
┌───────────────▼──────────────────────────────────────────────────────────┐
│  Web frontend — React + TypeScript + Tailwind + Monaco + xterm (src/)    │
└──────────────────────────────────────────────────────────────────────────┘
                │ HTTPS, official vendor APIs only, user's own keys
┌───────────────▼──────────────────────────────────────────────────────────┐
│  OpenAI · Anthropic · Google · xAI · Moonshot · Qwen · Z.ai · Manus      │
└──────────────────────────────────────────────────────────────────────────┘
```

The application is local-first: the user's source code never leaves the machine by default. Only the
context required for a specific operation is sent to a provider, and only to the provider the user
has configured with their own credentials.

---

## 2. Repository layout

```
shared/types.ts            Canonical domain contract imported by BOTH sides.
                           A change here is an API-breaking change unless additive.

server/src/
  config.ts                Runtime configuration, resolved once at process start.
  db.ts                    SQLite schema + typed accessors (node:sqlite).
  index.ts                 Express app: every REST route + the approval executor.
  projects.ts              Project creation, templates, existing-folder adoption.
  approvals.ts             Approval lifecycle, risk descriptions, blocking await.
  manus.ts                 Manus delegation service (never touches the filesystem).

  security/
    paths.ts               Path validation: project root, workspace root, symlinks.
    secrets.ts             Keychain-first credential store with 0600 file fallback.
    audit.ts               Append-only audit log.

  fs/
    explorer.ts            Tree, read, write, rename, delete, mkdir, search.
    diff.ts                LCS unified diff (no dependencies).
    checkpoints.ts         Snapshot + restore of whole projects.
    terminal.ts            Command execution with denylist, timeout, output caps.
    git.ts                 Status, diff, init, commit, log (execFile, never a shell).

  providers/
    types.ts               The ProviderAdapter interface — the extension point.
    http.ts                httpJson + classifyFailure (vendor errors → normalised kinds).
    openaiCompatible.ts    Factory shared by the OpenAI-shaped vendors.
    openai|anthropic|google|xai|moonshot|qwen|zai|manus.ts
    registry.ts            ADAPTERS map, health cache, status aggregation.
    index.ts               Public surface of the provider layer.

  agents/
    roles.ts               The six agent roles and how they map to task types.
    selection.ts           Deterministic provider scoring and exclusion reasons.
    context.ts             Structured ProjectContextPackage builder + renderer.
    handoff.ts             executeTaskWithHandoff — the continuity engine.
    orchestrator.ts        planProject, task graph, runProject, nextReadyTasks.

server/tests/              40 tests: providers, fs, handoff, integration.

src/
  lib/api.ts               Typed REST client, ApiError, health probing.
  pages/                   Dashboard, OmniIDE, OmniAI, OmniFlow, Approvals,
                           Activity, Settings.
  components/omni/         23 purpose-built UI components (design system).

packaging/macos/           Info.plist, Swift launcher, build-app.sh, build-pkg.sh.
docs/                      Architecture, compatibility matrix.
```

---

## 3. Data model

SQLite tables in `~/.omni-dev/omni-dev.sqlite`:

| Table | Purpose |
| --- | --- |
| `projects` | Project metadata, root path, preferred provider, auto-handoff flag. |
| `tasks` | Agent tasks: type, status, dependency ids, attempts, handoff count, result. |
| `handoffs` | Every provider switch: from → to, reason, rationale, escalation flag. |
| `activities` | Chronological agent activity, used to reconstruct who did what. |
| `approvals` | Pending/decided human approvals, including the deferred action payload. |
| `audit` | Append-only record of every consequential operation. |
| `checkpoints` | Point-in-time project snapshots with per-file hashes. |
| `manus_tasks` | Delegated Manus tasks and their retrieved results. |
| `context_packages` | Versioned `ProjectContextPackage` snapshots per project. |
| `settings` | Objectives, constraints, known bugs, test results, auto-approve flag. |

The `context_packages` table is the durable form of "continuous project context": the canonical
project state is owned by Omni Dev, not by any conversation transcript.

---

## 4. Provider adapter architecture

Every vendor implements one interface ([types.ts](file:///workspace/server/src/providers/types.ts)):

```ts
interface ProviderAdapter {
  readonly meta: ProviderMeta;
  isConfigured(): boolean;
  configView(): ProviderConfigView;     // never returns the secret
  configure(o): void;
  clear(): void;
  healthCheck(): Promise<ProviderStatus>;   // never throws
  complete(r: CompletionRequest): Promise<CompletionResult>;
  usage(): Promise<UsageInfo | undefined>;
}
```

Adding a provider is: one file plus one entry in `ADAPTERS`. Nothing outside `providers/` changes.
Vendors sharing the OpenAI wire format are built by `createOpenAICompatibleAdapter`; Anthropic and
Google are implemented natively because their request/response shapes differ.

**Error normalisation.** `classifyFailure(status, body)` maps vendor-specific failures onto the
`ProviderFailureKind` union (`auth_failed`, `quota_exceeded`, `rate_limited`, `timeout`, `outage`
for the non-healthy kinds). Both the HTTP status and well-known message fragments are inspected,
because vendors disagree about wording. This normalisation is what makes vendor-agnostic handoff
possible.

**Compliance.** Only officially documented API endpoints are used. Omni Dev does not scrape private
endpoints, extract browser cookies, reuse session tokens, or attempt to bypass provider limits or
terms. A free web subscription is never treated as granting API access. Where official programmatic
access is uncertain (notably Manus), the adapter carries an `officialApiNote` describing exactly
what must be confirmed against the user's account, and `ProviderMeta.officialApiUnavailable` marks
it in the UI.

---

## 5. The Intelligent AI Handoff system

This is the core differentiator and lives in
[handoff.ts](file:///workspace/server/src/agents/handoff.ts) plus
[selection.ts](file:///workspace/server/src/agents/selection.ts).

### 5.1 Provider selection

`rankProviders` scores every candidate deterministically and records *why* any candidate was
excluded, so the UI can always explain a decision:

| Factor | Weight |
| --- | --- |
| Capability match against the task's role profile | 2× per matched capability, driven by `roles.ts` |
| Health | +3 healthy, +1 degraded |
| Context window fit | +2 if it fits, excluded at −10 if it does not |
| Cost | up to +1.5, scaled down by combined USD per MTok |
| User preference | up to +2 for position in the preferred order |

Excluded outright: unconfigured providers, blocklisted providers, unhealthy providers
(rate-limited / quota-exceeded / auth-failed / timeout / outage), and the agent-kind Manus provider
for anything that is not a research task. Ties break on provider id for determinism.

### 5.2 Execution and handoff

```
executeTaskWithHandoff
  ├─ already completed?     → return stored result, call nobody
  ├─ build ProjectContextPackage (versioned, persisted)
  ├─ render it as system + user messages (NOT a chat transcript copy)
  ├─ rank providers against live health
  └─ for each candidate (≤ 3 distinct providers, ≤ 2 retries each):
        ├─ success  → completed, record completedBy, activity, audit
        └─ ProviderError
             ├─ retryable (timeout, outage) → retry same provider with backoff
             └─ availability failure        → persist a HandoffRecord with the
                                               reason and a readable rationale,
                                               emit a handoff activity, continue
  └─ all exhausted → task failed + a final escalated HandoffRecord listing every
                     attempt. Work is never silently discarded.
```

Failure → reason mapping, and whether a failure is retryable:

| Failure kind | Handoff reason | Retry same provider? |
| --- | --- | --- |
| `rate_limited` | `rate_limit` | no — hand off |
| `quota_exceeded` | `quota_exceeded` | no — retrying cannot help |
| `auth_failed` | `auth_failed` | no |
| `timeout` | `timeout` | yes |
| `outage` | `outage` | yes |

### 5.3 Context preservation

`buildContextPackage` assembles a structured package rather than copying conversation history:
objectives, original user instructions, architecture decisions, relevant source files (byte-capped
and truncation-flagged), the current task with acceptance criteria, completed tasks with summaries,
outstanding tasks, known bugs, test results, constraints, previous agent decisions with the provider
that made them, and one exact next action. It is versioned and persisted, and
`renderContextPackage` turns it into a system message with an explicit instruction not to redo
completed work and to return changes as diffs or fenced file blocks.

### 5.4 Safeguards

- Unfinished work is never silently discarded — exhaustion always escalates with an explanation.
- A completed task is never overwritten: `executeTaskWithHandoff` returns early.
- With `autoHandoff: false`, the engine pins to the user's chosen provider and escalates rather than
  switching behind their back.
- Every switch is persisted with a machine-readable reason and a human-readable rationale.
- `handoffCount` and the attempt list are part of the task record, so the UI can show which AI
  performed each step.

> **Known gap.** File-level mutual exclusion (`fileLocks` on the task record) is modelled and
> persisted, and the orchestrator defaults to `maxConcurrent: 1`, but there is no active lock
> manager or conflicting-modification detector yet. See DEVELOPMENT_STATUS.md.

---

## 6. Omni Flow — orchestration

`orchestrator.ts` provides the task graph: `planProject` asks the best available architecture model
for a JSON plan, parsing defensively and falling back to a deterministic two-task plan when the
model returns malformed output. `recalculateTaskStatuses` and `nextReadyTasks` implement the
dependency graph. `runProject` walks ready tasks, stopping the dependents of an escalated task while
allowing independent tasks to continue.

| Role | Owns | Primary capability weights |
| --- | --- | --- |
| Lead Architect | architecture | reasoning, long-context |
| Developer | coding | coding, reasoning |
| Research | research | research, long-context (Manus first) |
| Debugging | debugging | debugging, reasoning |
| Testing | testing | testing, coding |
| Reviewer | review, documentation | reasoning, documentation |

Agents are not created for trivial work: `roleForTaskType` maps each task to exactly one owning
role.

---

## 7. Security and approval model

**Threat model.** All AI-generated instructions and code are treated as untrusted until validated.
The primary risk is an agent taking a consequential action the user did not intend.

**Approval gate.** `index.ts` distinguishes `actor: "user"` (the human clicked the button — that
click *is* the instruction) from `actor: "agent"` (an agent proposed the action). Agent-originated
operations are held as an `ApprovalRequest` and answered with HTTP 202. Every request carries the six
required fields: what, why, affected paths, the exact command or diff, generated risk statements, and
reversibility.

**Approvals are executable, not ceremonial.** The deferred action is stored as a structured payload;
approving it runs `applyApprovedChange`, which performs the real write, delete, command or commit and
records the outcome. Rejecting or requesting changes does nothing.

**Defence in depth.** Independent of approval state:
- `resolveInProject` rejects absolute paths, Windows paths, null bytes, traversal, symlink escapes,
  anything outside the workspace root, and any segment matching a sensitive basename (`.ssh`, `.aws`,
  `.gnupg`, `.kube`, …).
- `isBlockedCommand` refuses destructive patterns (`sudo`, `rm -rf /`, `mkfs`, fork bombs,
  `curl | sh`, references to `/etc/shadow`, …) before an approval prompt is even raised.
- Credentials live in the macOS Keychain when available, otherwise a `0600` file. Secrets are never
  serialised into an API response — only masked fingerprints leave the backend.
- Least privilege: the backend binds `127.0.0.1` only.
- Blanket auto-approval exists as an explicit setting that defaults to **off**, and both the
  approvals page and settings page must warn when it is enabled.

---

## 8. Frontend architecture

React 18 + TypeScript + Vite, Tailwind with a violet-on-near-black design system defined as CSS
variables in `src/index.css` and surfaced in `tailwind.config.ts`. `src/lib/api.ts` is a single typed
client; a failed call surfaces an offline state rather than fabricated data — the UI never
substitutes simulated content for real content.

| Route | Purpose |
| --- | --- |
| `/` | Dashboard: hero, three module cards, embedded read-only Monaco preview, "Start with an idea". |
| `/ide` `/ide/:projectId` | OmniIDE: explorer, Monaco with tabs and diff view, AI panel, xterm terminal, agent status bar. |
| `/ai` | Omni AI: provider cards, connection testing, health table, usage/quota, model catalogue. |
| `/flow` | Omni Flow: kanban task board, task drawer, handoff timeline. |
| `/approvals` | Approval centre with all six required fields and Approve/Reject/Request changes. |
| `/activity` | Agent activity timeline joined with handoffs, plus Manus delegation. |
| `/settings` | Project, security, compatibility and audit sections. |

---

## 9. macOS packaging strategy

`packaging/macos/build-app.sh` produces a genuine bundle:

```
Omni Dev.app/Contents/
  Info.plist
  MacOS/OmniDev                  compiled Swift launcher
  Resources/OmniDev.icns         app icon (optional)
  Resources/web/                 built frontend
  Resources/backend/omni-dev-server.mjs   single-file esbuild bundle
  Resources/runtime/bin/node     bundled Node runtime (>= 22, for node:sqlite)
```

`build-pkg.sh` wraps `productbuild` for an installer. The launcher is AppKit-only and deliberately
avoids every post-10.13 API; it starts the backend, polls `/api/health`, then loads the UI, and kills
the backend on quit.

The backend is bundled with esbuild specifically because `node:sqlite` is a built-in module — this
avoids a native compilation step, which matters on machines without Xcode command line tools.

---

## 10. Compatibility risks

| Risk | Assessment |
| --- | --- |
| **Node on macOS 10.13/10.15** | The single largest risk. `node:sqlite` requires Node ≥ 22.5, and Node 22+ does not officially support 10.13. A separate legacy channel is the honest answer; do not claim High Sierra support. |
| **Chrome on High Sierra** | Chrome 114 was the last 10.13-compatible release and receives no security updates. The frontend targets a conservative ES2020 baseline, but this has not been verified against Chrome 114. |
| **Universal binaries** | A bundled Node runtime is single-architecture. `--universal` errors out deliberately rather than silently producing a non-universal build. |
| **Gatekeeper** | Ad-hoc signing triggers a warning. A Developer ID certificate is required for distribution. |

Full status per component: [COMPATIBILITY_MATRIX.md](file:///workspace/docs/COMPATIBILITY_MATRIX.md).

---

## 11. Implementation plan and phase status

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Architecture, design system, application shell, module navigation, local backend | **Done** |
| 2 | Real filesystem, explorer, Monaco editor, project creation, terminal, git foundation | **Done** |
| 3 | Provider adapter architecture + all 8 providers + management/usage | **Done** (adapters built and mocked-tested; real-credential verification outstanding) |
| 4 | Manus authentication, submission, status, retrieval, context integration | **Done** (requires the user's Manus endpoint to be confirmed) |
| 5 | Lead Architect, specialised agents, queues, handoffs, continuity, recovery | **Done** |
| 6 | Approval engine, permission controls, checkpoints, rollback, audit | **Done** (concurrency locking outstanding) |
| 7 | Tests and packaging | **Partially done** — 40 automated tests pass; macOS bundles cannot be built or verified on this non-macOS host |
