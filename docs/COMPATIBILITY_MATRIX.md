# Omni Dev — Compatibility Matrix

This document is deliberately binary about what is **proven** and what is
**assumed**. Omni Dev targets macOS, but this repository was developed and
built on **Linux**, where no macOS toolchain (Xcode, `swiftc`, `codesign`,
`productbuild`) exists. Anything that requires macOS is therefore marked
**NOT TESTED** or **NOT BUILT** — never "works".

### Legend

| Mark | Meaning |
| --- | --- |
| ✅ **VERIFIED** | Reproduced on the Linux build host during this session. Real command output is quoted. |
| ⚠️ **NOT TESTED** | Reasoned about, written for the platform, but never executed. Treat as unproven. |
| ⛔ **NOT BUILT** | The artifact was never produced because the host cannot produce it. |

### Verification environment (this build host)

- OS: Linux x86_64 (`5.15.120…`), **not macOS**.
- Node: **v24.1.0**, npm 11.4.2.
- esbuild: 0.28.2 (added as a dev dependency).
- Headless browser: Google Chrome for Testing **161.0.8219.4** (Playwright `chromium-1260`).

---

## Matrix

| Component | Version | Status | Evidence / Notes |
| --- | --- | --- | --- |
| **Backend on Linux** | Node **v24.1.0**, Linux x86_64 | ✅ **VERIFIED** | `npx vitest run --config vitest.server.config.ts` → **4 test files passed, 40 tests passed** (`integration.test.ts` 10, `handoff.test.ts` 12, `fs.test.ts` 10, `providers.test.ts` 8, 0 failed). The integration suite also boots the real Express server and `curl http://127.0.0.1:4317/api/health` returns JSON (`{"ok":true,"version":"0.1.0","uptimeSec":…}`). Backend uses the built-in `node:sqlite` (`DatabaseSync`), which is why Node ≥ 22.5 is required. |
| **Bundled backend** (`dist-backend/omni-dev-server.mjs`) | esbuild 0.28.2 → ESM, Node v24.1.0 | ✅ **VERIFIED** | `npm run bundle:api` succeeds (single file ≈ 1.41 MB). Ran the bundle directly: `OMNI_DEV_PORT=4455 node dist-backend/omni-dev-server.mjs`. Real output: `curl -s http://127.0.0.1:4455/api/health` → `{"ok":true,"version":"0.1.0","uptimeSec":4}`; `curl -s http://127.0.0.1:4455/api/providers` → `[{"id":"openai","name":"OpenAI","vendor":"OpenAI","kind":"chat","defaultBaseUrl":"https://api.openai.com/v1","docsUrl":"…`. Boot log: `Omni Dev backend listening on http://127.0.0.1:4455`. |
| **Web frontend in Chrome** | Headless Chromium **161.0.8219.4** (Chrome for Testing) | ✅ **VERIFIED** | `node render-check.mjs` against a running dev server: all **7 routes** — `/`, `/ide`, `/ai`, `/flow`, `/approvals`, `/activity`, `/settings` — rendered content and reported **"no console/page errors"** for every route (0 console errors, 0 page errors). `npx vite build` also succeeds (1781 modules; `dist/` output produced). |
| **macOS 10.13 High Sierra** | 10.13.x | ⚠️ **NOT TESTED** | The backend requires **Node ≥ 22.5** for the built-in `node:sqlite` module. Current official Node builds for High Sierra are limited, and Node 22+ does **not** officially support 10.13, so the "bundle a Node runtime" approach would likely need a **separate legacy Node build** just for 10.13. **This is the single largest compatibility risk in the project.** Recommendation: ship an explicit, separate legacy distribution channel (or drop 10.13) rather than claiming support. |
| **macOS 10.15 Catalina** | 10.15.x | ⚠️ **NOT TESTED** | Same Node-version caveat as 10.13: we cannot confirm a Node ≥ 22.5 runtime runs on Catalina. The Swift launcher targets 10.13, so it is *intended* to run on 10.15, but this has not been executed. |
| **macOS 11+ / 14** | 11.x – 14.x (incl. Apple Silicon) | ⚠️ **NOT TESTED** | Modern macOS is expected to run Node 22+ and AppKit fine, but no launch was performed here. Universal (arm64 + x86_64) build support is **explicitly not implemented** (`build-app.sh --universal` errors out). |
| **Chrome on High Sierra** | up to Chrome 114 (last 10.13-compatible) | ⚠️ **NOT TESTED** | Chrome **114** was the last version supporting 10.13 and no longer receives security updates. The frontend therefore targets a **conservative ES2020 baseline** (`vite build`/browserslist), but this has **NOT** been verified against Chrome 114 — only against Chromium 161. |
| **Swift runtime on 10.13** | Swift 5, `swiftc -target <arch>-apple-macosx10.13` | ⚠️ **NOT TESTED** | `packaging/macos/OmniDevApp.swift` is written to avoid all post-10.13 APIs by construction (AppKit only, **no SwiftUI**, no `@main`, no `async/await`, hand-built `NSMenu`). This is a **code-review claim, not a test result** — the file has never been compiled. |
| **Keychain integration** | macOS Keychain (`kSecClassGenericPassword`) | ⚠️ **NOT TESTED on macOS** | The backend (`server/src/security/secrets.ts`) shells out to `security` and falls back to a **`0600` JSON file** when not on macOS. That **non-macOS fallback path IS verified on Linux** (tests pass; boot log prints `credentials : file`). The native `OmniKeychain` Swift helper has never been exercised on real Keychain. |
| **Each AI provider's API connectivity** | adapters as listed below | ⚠️ **NOT TESTED with real credentials** (none available) | Adapters are **unit-tested against mocked HTTP** and **integration-tested against a local OpenAI-compatible server**. Real-vendor verification with real keys is an **outstanding task**. Endpoints each adapter targets (from `server/src/providers/`): |
| ↳ OpenAI | `openai.ts` | ⚠️ | `POST https://api.openai.com/v1/chat/completions` |
| ↳ Anthropic | `anthropic.ts` | ⚠️ | `POST https://api.anthropic.com/v1/messages` |
| ↳ Google (Gemini) | `google.ts` | ⚠️ | `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key=…` |
| ↳ xAI | `xai.ts` | ⚠️ | `POST https://api.x.ai/v1/chat/completions` |
| ↳ Moonshot | `moonshot.ts` | ⚠️ | `POST https://api.moonshot.ai/v1/chat/completions` |
| ↳ Qwen (Alibaba) | `qwen.ts` | ⚠️ | `POST https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions` |
| ↳ Z.ai | `zai.ts` | ⚠️ | `POST https://api.z.ai/api/paas/v4/chat/completions` |
| ↳ Manus | `manus.ts` | ⚠️ | `POST https://api.manus.im/v1/tasks` — **placeholder base URL**; Manus has no documented, stable public task API, so the exact endpoint must be confirmed against the account/plan. |
| **Native `.app` / `.pkg`** | `dist/Omni Dev.app`, `dist/Omni Dev.pkg` | ⛔ **NOT BUILT** | This host is Linux and has no `swiftc`, `xcrun`, `codesign`, or `productbuild`, so neither artifact could be produced or inspected. `build-app.sh`/`build-pkg.sh` exist and are written to **refuse to run on non-macOS** hosts. |

---

## Summary for reviewers

- **Proven here:** the Linux backend (40 tests), the single-file bundled
  backend (real `curl` JSON), and the web frontend on Chromium 161 (7 routes,
  zero errors).
- **Unproven and risky:** everything macOS. The largest risk is not the Swift
  launcher but the **Node runtime on old macOS** — `node:sqlite` forces
  Node ≥ 22.5, which is at odds with 10.13. Decide the legacy-macOS story
  before advertising 10.13 support.
- **Outstanding work:** build `OmniDevApp.swift` with `swiftc`, run
  `codesign`/Gatekeeper checks, verify WKWebView ATS against
  `http://127.0.0.1:4317`, test Keychain access, launch on 10.13/10.15/11+/14,
  test the `.pkg`, and run each provider adapter against real vendor keys.
