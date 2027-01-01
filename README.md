# Omni Dev

**Every Intelligence. One Development Experience.**

A local-first, agentic AI development environment. Describe what you want to build; Omni Dev
coordinates multiple AI providers and specialised agents across research, planning, coding,
debugging and testing — and keeps the project moving even when a provider hits its usage limit.

- **OmniIDE** — a real IDE over your real files: explorer, Monaco editor with tabs, project search,
  integrated terminal, Git, diffs, checkpoints.
- **Omni AI** — 8 provider adapters (OpenAI, Anthropic, Google, xAI, Moonshot, Qwen, Z.ai, Manus)
  behind a single interface, with health monitoring, usage tracking and rate-limit detection.
- **Omni Flow** — agent orchestration (Lead Architect, Developer, Research, Debugging, Testing,
  Reviewer), task queues and the Intelligent AI Handoff engine.

Source code is **not** uploaded anywhere by default. Only the context required for a specific
operation is sent, and only to providers you configure with your own credentials.

## Requirements

- **Node.js ≥ 22.5** (the backend uses the built-in `node:sqlite`). Check with `node -v`.
- A modern Chromium-based browser (Chrome is the baseline) for the web interface.

## Quick start

```bash
npm install
npm run dev        # starts the web UI (Vite) and the local backend together
```

Then open the URL Vite prints. The backend listens on `http://127.0.0.1:4317`.

### Other scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Web UI + backend (watch mode) |
| `npm run dev:web` | Web UI only |
| `npm run dev:api` | Backend only |
| `npm run build` | Production web build into `dist/` |
| `npm run typecheck` | TypeScript check (app + server) |
| `npm test` / `npm run test:server` | Backend test suite |
| `npm run bundle:api` | Bundle the backend to a single file (`dist-backend/`) for packaging |
| `npm run start:bundle` | Run the bundled backend |

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `OMNI_DEV_HOME` | `~/.omni-dev` | State directory (SQLite DB, logs, credential store) |
| `OMNI_DEV_WORKSPACE` | `~/OmniDevProjects` | Root under which projects are created |
| `OMNI_DEV_PORT` | `4317` | Backend port |

Provider API keys are stored in the macOS Keychain where available, with a `0600` file fallback
outside macOS. Add and test keys under **Omni AI → Provider connection settings**.

> A free web subscription does **not** grant API access. Omni Dev uses official vendor APIs only and
> never scrapes private endpoints, extracts cookies or bypasses usage limits. Where a vendor has no
> official API, the adapter says so instead of faking access.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — runtime topology, data model, provider adapter
  contract, handoff scoring, security model, packaging strategy.
- [docs/COMPATIBILITY_MATRIX.md](docs/COMPATIBILITY_MATRIX.md) — what is verified vs. not tested,
  including macOS version support.
- [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) — completed / incomplete features, files changed,
  tests performed and results, known limitations, next milestone.

## macOS application

`packaging/macos/` builds a genuine native macOS app: an **AppKit** (not SwiftUI) launcher
targeting macOS 10.13+ with a `WKWebView` window, a Keychain helper, an app icon
(`make-icon.py` → `OmniDev.icns`), and scripts that bundle the backend, a Node runtime and the web
build into `Omni Dev.app` (and `Omni Dev.pkg`).

```bash
npm run package:mac        # -> dist/Omni Dev.app
npm run package:mac:pkg    # -> dist/Omni Dev.pkg
npm run icon:mac           # regenerate the app icon
```

These must be built **on macOS** with Xcode command-line tools — the scripts deliberately refuse to
run on other hosts. They have **not** been built or verified on this project's development host; see
[docs/COMPATIBILITY_MATRIX.md](docs/COMPATIBILITY_MATRIX.md) for the honest status.

## Testing

```bash
npm run test:server
```

The suite covers the provider adapters, filesystem safety (traversal/symlink/denylist), the handoff
engine, and a live end-to-end HTTP API test. See `DEVELOPMENT_STATUS.md` for current results.
