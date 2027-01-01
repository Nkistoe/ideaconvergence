# Omni Dev — Development Status

**Every Intelligence. One Development Experience.**

Last updated: 2026-12-31
Session type: initial build (Phases 1–6 complete, Phase 7 partially complete)

> Honesty contract for this document: a feature is listed as **Done** only if it is implemented
> *and* covered by a passing automated test or a verified manual run. Anything not exercised against
> real infrastructure is listed under **Incomplete** or **Known limitations**. No provider has been
> tested with a real credential — see §3.

---

## 1. Completed features

### Module shell / navigation (Phase 1)
- React 18 + TypeScript + Vite + Tailwind application shell, dark premium theme (deep black /
  dark-purple, violet-lilac accents, ambient radial glow, rounded panels, fine borders).
- Header with logo, "Local Workspace" status pill, settings and account controls.
- Hero reproducing the reference screenshot (`EVERY INTELLIGENCE. ONE DEVELOPMENT EXPERIENCE.` /
  `Make room for your next idea.`) with the violet underline swoosh.
- Three module cards (01 OmniIDE, 02 Omni AI, 03 Omni Flow) with 01 highlighted.
- Embedded OmniIDE workspace preview, "Start with an idea" section, footer strip.
- Client-side routing: `/`, `/ide`, `/ide/:projectId`, `/ai`, `/flow`, `/approvals`, `/activity`,
  `/settings`.

### OmniIDE (Phase 2)
- **Real filesystem access** rooted at the workspace directory — not a simulated tree.
- Project explorer: lazy directory listing, create folder, rename, delete.
- Monaco editor with real syntax highlighting, multiple editor tabs, dirty tracking, save.
- Project-wide search across files.
- Integrated terminal: allow-listed command execution through a denylist (`isBlockedCommand`),
  command history, output capture, timeouts.
- Git foundation via `execFile` (never a shell): `status`, `diff`, `init`, `commit`.
- Unified diff generation (LCS) and a change-comparison view.
- Versioned checkpoints: manifest + restore.
- Project creation from a natural-language idea (`POST /api/projects/from-idea`) plus templates.
- Error reporting surfaced to the UI through the API error contract.

### Omni AI (Phase 3)
- **Modular provider adapter architecture** — one `ProviderAdapter` interface; vendors are added,
  removed or updated without touching the rest of the application.
- 8 adapters: OpenAI (ChatGPT), Anthropic (Claude), Google (Gemini), xAI (Grok), Moonshot (Kimi),
  Alibaba (Qwen), Z.ai, Manus.
- OpenAI-wire-format vendors share a single `createOpenAICompatibleAdapter` factory; Anthropic and
  Google have native adapters with their own request/response shapes.
- Per-provider: API key management, model selection, connection testing (`/health`), usage/quota
  reporting where the vendor exposes it, rate-limit detection, error handling, availability
  monitoring, model capability detection, conversation history, project-aware context, token and
  usage reporting where available.
- Vendor-agnostic failure normalisation (`classifyFailure` → `ProviderFailureKind`).
- Keychain-first credential storage on macOS (`security` CLI) with a `0600` file fallback.
- Compliance: official vendor APIs only; no scraping, no cookie/session extraction, no bypassing
  usage limits. Where a vendor has no official API, the adapter reports
  `officialApiUnavailable` + `officialApiNote` rather than faking access.

### Intelligent AI Handoff (Phase 4/5 — flagship)
- Failure detection for rate limit, quota exceeded, auth failure, timeout, outage, unconfigured.
- **Deterministic, explainable provider ranking** (`rankProviders`) — scored on capability match,
  health, context window, cost and user preference. Every lower-ranked provider carries an explicit
  `excluded`/reason string. Selection is never alphabetical.
- `executeTaskWithHandoff` — retry-vs-handoff distinction (`timeout`/`outage` retry the same
  provider up to `maxRetriesPerProvider`; availability failures hand off), bounded by
  `maxHandoffsPerTask`.
- **Structured `ProjectContextPackage`** — versioned and persisted; carries objectives, original
  instructions, architecture decisions, relevant files, current/completed/outstanding tasks, known
  bugs, test results, constraints, prior agent decisions and the exact next action.
  `renderContextPackage` produces the injected context (`OMNI DEV PROJECT CONTEXT (vN)`), so
  continuity is owned by Omni Dev, **not** by copying a chat transcript.
- Every handoff recorded with provider, reason, rationale and timestamp; activities emitted
  (`task_started`, `handoff`, `task_completed`, `task_failed`).
- Safeguards: completed work is never redone; failure escalates loudly rather than silently
  discarding work; auto-handoff can be disabled per project (pins to one provider).

### Omni Flow orchestration (Phase 5)
- Agent roles: Lead Architect, Developer, Research, Debugging, Testing, Reviewer (`roles.ts`) with
  task-type → role mapping.
- Task model with type, status, dependencies, ready-queue, attempts and provider attribution.
- Orchestrator with sequential execution (`maxConcurrent`) and per-task handoff.
- Execution history, activity timeline, checkpoints and final reporting endpoints.

### Manus integration (Phase 4)
- Treated as a specialised external agent, not a chat model: task submission, status polling,
  async completion handling, task-ID preservation, result retrieval.
- `importManusResult` folds findings into the Omni Dev project context (`manusFindings`), so any
  other configured provider can inspect Manus results.
- **No filesystem access** — a controlled integration layer transfers approved results only.

### Security & approval engine (Phase 6)
- Granular, **executable** approval gate. Agent-initiated file writes/creates/deletes, commands,
  dependency installs and git operations return `202` with an `ApprovalRequest` and are *not*
  applied until approved.
- Each request records what, why, affected paths, exact command/change, auto-derived risks and
  reversibility.
- Approve / Reject / Request changes / View details; the deferred payload executes on approval
  (`applyApprovedChange`).
- Least privilege: `resolveInProject` blocks path traversal, symlink escape and sensitive
  basenames; append-only audit log for every consequential action.
- No blanket "always allow" — approvals are per action.

### Native macOS application (Phase 1/7)
- AppKit (not SwiftUI) launcher targeting **macOS 10.13+**, hand-built `NSMenu`, `WKWebView`
  window, startup splash + error pages.
- Launches and health-checks the bundled backend, then loads the UI; terminates the backend on quit
  with a `SIGKILL` fallback.
- Resolves a Node runtime from the bundle, then `/usr/local`, Homebrew, then `PATH`.
- `OmniKeychain` helper (`kSecClassGenericPassword`) as the path to native credential storage.
- Proper bundle: `Info.plist` (bundle id `dev.omni.omnidev`, `LSMinimumSystemVersion 10.13`,
  minimum-scope ATS `NSAllowsLocalNetworking`), `Contents/Resources/{backend,runtime,web}`.
- **App icon** `OmniDev.icns` — the three stacked violet layers on a dark squircle, generated by
  `packaging/macos/make-icon.py` (10 sizes, 16→1024).
- `build-app.sh` (→ `Omni Dev.app`, ad-hoc signed) and `build-pkg.sh` (→ `Omni Dev.pkg`), exposed as
  `npm run package:mac` / `npm run package:mac:pkg`. Both refuse to run off macOS.
- Source-level checks pass on this host: `swiftc -parse` exits 0, `Info.plist` is a valid plist, the
  `.icns` container validates, `bash -n` passes on both scripts. **The app is not compiled or
  signed** — see §7.

---

## 2. Incomplete features

| Area | What exists | What is missing |
| --- | --- | --- |
| Active file locking | Locks are modelled and persisted (`fileLocks`); orchestrator defaults to `maxConcurrent: 1` so collisions cannot occur in practice | No live lock manager, no conflict detector that rejects a second writer at runtime |
| WebSocket transport | REST is fully implemented and tested | Live push for agent activity (currently polled) |
| Code preview / run | Editor, terminal and diff are real | In-app preview surface for web projects is not wired to a dev server yet |
| Product UI depth | All 7 routes render against live backend data, no console errors | Several secondary screens (usage charts, model selector refinements, security settings detail) are first-pass |
| Mobile | Responsive layout | Not optimised for phone-first IDE use (by design — desktop is prioritised) |

---

## 3. Provider verification status

No real provider credential was available in this environment. The adapters are exercised against a
**local HTTP server that emulates vendor responses** (including real 429 / 401 / 5xx bodies and the
OpenAI, Anthropic and Google wire formats). This proves the plumbing, error classification and
handoff logic — it does **not** prove live connectivity.

| Provider | Adapter | Wire format | Tested with real key |
| --- | --- | --- | --- |
| OpenAI / ChatGPT | Done | OpenAI-compatible | No |
| Anthropic / Claude | Done | Native | No |
| Google / Gemini | Done | Native | No |
| xAI / Grok | Done | OpenAI-compatible | No |
| Moonshot / Kimi | Done | OpenAI-compatible | No |
| Alibaba / Qwen | Done | OpenAI-compatible | No |
| Z.ai | Done | OpenAI-compatible | No |
| Manus | Done | Native (async tasks) | No |

This is the single largest gap against the quality requirement "every provider integration must be
tested with actual supported credentials."

---

## 4. Files changed

**Added — shared / server**
```
shared/types.ts
server/src/config.ts, db.ts, index.ts, projects.ts, approvals.ts, manus.ts
server/src/providers/{types,http,openaiCompatible,openai,anthropic,google,xai,moonshot,qwen,zai,manus,registry,index}.ts
server/src/agents/{roles,selection,context,handoff,orchestrator}.ts
server/src/fs/{explorer,diff,checkpoints,terminal,git}.ts
server/src/security/{paths,secrets,audit}.ts
server/tests/{providers,fs,handoff,integration}.test.ts
```

**Added — frontend**
```
src/components/omni/  (23 components: OmniHeader, Hero, ModuleCards, IdePreview, StartWithIdea,
  FooterStrip, StatusPill, ProviderCard, HealthBadge, TaskBoard, TaskDrawer, ApprovalCard,
  HandoffTimeline, ActivityTimeline, TerminalPanel, MonacoPane, FileExplorer, EditorTabs, AiPanel,
  IdeRail, AgentStatusBar, EmptyState, OfflineBanner)
src/pages/{Dashboard,OmniIDE,OmniAI,OmniFlow,Approvals,Activity,Settings}.tsx
src/lib/{api,omni}.ts   src/hooks/{use-omni,use-project}.ts
src/App.tsx (rewritten)  src/index.css (rewritten)
```

**Added — packaging / docs / config**
```
packaging/macos/{Info.plist,OmniDevApp.swift,build-app.sh,build-pkg.sh,README.md}
packaging/macos/make-icon.py   packaging/macos/OmniDev.icns   (app icon, 10 sizes)
docs/ARCHITECTURE.md   docs/COMPATIBILITY_MATRIX.md
DEVELOPMENT_STATUS.md  (this file)
tsconfig.server.json   vitest.server.config.ts   render-check.mjs
tailwind.config.ts (modified)   index.html (modified)   package.json (modified)
```

**Updated — from the pre-existing repo**
```
package.json         renamed to omni-dev, engines node>=22.5, dev/build/test/bundle scripts
vite.config.ts       @shared alias
tsconfig.app.json    @shared/* path + include shared
```

**Removed** — the pre-existing Lovable marketing site (all its pages, components and public assets)
was deleted, consistent with Phase 1 "preserve useful code": only the toolchain
(Vite/TS/Tailwind/shadcn) was retained.

---

## 5. Tests performed

| Suite | File | What it covers |
| --- | --- | --- |
| Providers (8) | `server/tests/providers.test.ts` | registry completeness, health, 429→`rate_limited`, 401→`auth_failed`, completion parsing, secret masking |
| Filesystem (10) | `server/tests/fs.test.ts` | explorer, read/write, traversal + symlink + sensitive-basename rejection, diff, checkpoints, blocked commands |
| Handoff (12) | `server/tests/handoff.test.ts` | ranking (never alphabetical), retry-vs-handoff, context package versioning, escalation, auto-handoff off, approval record/reject |
| Integration (10) | `server/tests/integration.test.ts` | full handoff scenario against a real HTTP server; live Express API: health, 8 providers, masked configs, 202-gated agent write → approval executes write, 400 `PATH_VIOLATION`, 403 blocked command, real command exec, audit entries |

Manual verification:
- `npx tsc -p tsconfig.server.json --noEmit` → exit 0.
- `npx vite build` → success (1781 modules).
- Headless-Chromium render check of all 7 routes → zero console/page errors, live backend data.
- Live curl smoke test: create project → read/write → agent-gated write → approve → blocked command
  → real `echo` → traversal blocked → checkpoint restore → task creation → selection preview → audit.

---

## 6. Test results

```
server/tests/integration.test.ts   10 passed
server/tests/handoff.test.ts       12 passed
server/tests/fs.test.ts            10 passed
server/tests/providers.test.ts      8 passed
────────────────────────────────────────────
Test Files  4 passed (4)
Tests      40 passed (40)
Duration   ~5.7s
```

`tsc --noEmit` exit 0 · `vite build` exit 0 · render check: 7/7 routes clean.

A known runtime notice: `node:sqlite` prints an `ExperimentalWarning` on Node 22.5+. It is stable
enough for the current data model but is not a GA API.

---

## 7. Known limitations

1. **No macOS build performed or verified.** The development host is Linux. A Swift 6.2.4 toolchain
   is present but has **no macOS SDK / AppKit**, and `xcrun`, `codesign`, `productbuild` and Keychain
   are unavailable, so `Omni Dev.app` / `Omni Dev.pkg` are **not built** here. `packaging/macos/` is
   real, buildable source — with every input present (launcher, `Info.plist`, icon, bundled backend,
   web build) — but it is not a verified artifact. See `docs/COMPATIBILITY_MATRIX.md`.
2. **macOS compatibility is unverified.** Every row of the requested compatibility matrix is marked
   NOT TESTED; no claim of High Sierra / Catalina support is made.
3. **Node ≥ 22.5 vs macOS 10.13.** `node:sqlite` needs Node 22.5+, which is not supported on High
   Sierra. This is the largest architectural conflict for the oldest target and is documented rather
   than papered over; older macOS would require a per-OS build with a different embedded runtime.
4. **No live provider credentials** — see §3.
5. **No active lock manager / conflict detector** — see §2.
6. **Chrome on High Sierra is obsolete**; Chrome 114 is the last build for 10.13 and receives no
   security updates. Documented as a security limitation.
7. **Activity is polled, not pushed** (no WebSocket yet).
8. **Frontend bundle is a single 887 kB chunk** — functional, but not yet code-split.

---

## 8. Next milestone

**Phase 7 completion + evidence for the two unverified areas.**

1. Build `Omni Dev.app` on a macOS machine via `npm run package:mac`, launch it, and verify the
   bundled backend auto-start, WKWebView ATS to `http://127.0.0.1:4317`, Keychain storage and clean
   shutdown — then fill in the compatibility matrix with measured results. Then `npm run
   package:mac:pkg` for the installer.
2. Provision at least one real provider credential (e.g. OpenAI or Anthropic) and run the adapter
   suite and the handoff scenario against the live API; record the results here.
3. Add an active file-lock manager and a conflicting-modification detector; test simultaneous writes.
4. If High Sierra support is required, produce a separate build using an embedded Node runtime that
   does not depend on `node:sqlite`.
5. Code-split the frontend bundle and add WebSocket push for agent activity.

---

## Final product principle

> One development environment. Multiple AI intelligences. Continuous project context.
> Human-controlled execution.

What genuinely works today: a local-first app shell, a real OmniIDE over the real filesystem, eight
provider adapters behind one interface, an explainable multi-provider handoff engine with structured
context preservation, agentic task orchestration, Manus delegation, and an executable human-approval
gate — all covered by 40 passing automated tests plus manual end-to-end verification.

What remains: live-credential provider verification, active conflict detection, and native macOS
build and compatibility testing — all of which require resources this environment does not provide.
