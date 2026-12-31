# Omni Dev — macOS packaging

Operator guide for building and running the native macOS app. Everything here
runs **only on macOS**.

## Prerequisites

- **macOS** (build host). The build scripts refuse to run elsewhere.
- **Xcode command line tools** — provides `xcrun`, `swiftc`, `codesign`,
  `install_name_tool`.
  ```bash
  xcode-select --install
  ```
- **Node.js >= 22** — the backend uses the built-in `node:sqlite` module. The
  unpackaged Node runtime is copied into the app bundle.
  ```bash
  node --version   # v22.x or newer
  ```
- **(optional)** `productbuild` for the installer — ships with the macOS SDK.
- **(optional, distributable builds)** a `Developer ID Application` certificate
  (for the `.app`) and a `Developer ID Installer` certificate (for the `.pkg`).

## Build commands

```bash
# From the repository root:

# 1. Build "dist/Omni Dev.app" (ad-hoc signed).
NODE_BIN="$(command -v node)" ./packaging/macos/build-app.sh

# 2. Build the installer "dist/Omni Dev.pkg".
./packaging/macos/build-pkg.sh

# Distributable (signed) installer:
INSTALLER_SIGN_IDENTITY="Developer ID Installer: Your Name (TEAMID)" \
  ./packaging/macos/build-pkg.sh
```

`build-app.sh` runs `npm run build:web` and `npm run bundle:api` itself, then
compiles the Swift launcher and ad-hoc signs the bundle. `build-pkg.sh` calls
`build-app.sh` first, then wraps the app with `productbuild`.

## What ends up inside the bundle

```
dist/Omni Dev.app/
  Contents/
    Info.plist                     # bundle metadata + ATS local-networking exemption
    MacOS/OmniDev                  # compiled Swift launcher (AppKit, no SwiftUI)
    Resources/
      OmniDev.icns                 # only if packaging/macos/OmniDev.icns exists
      backend/omni-dev-server.mjs  # single-file bundled backend
      runtime/bin/node             # copied Node runtime (host architecture)
      web/…                        # vite build output (index.html, assets/)
```

## How the backend is started and stopped

- On launch the Swift launcher resolves a Node runtime in this order:
  `Contents/Resources/runtime/bin/node` → `/usr/local/bin/node` →
  `/opt/homebrew/bin/node` → `node` on `PATH`.
- It starts `Contents/Resources/backend/omni-dev-server.mjs` with the
  environment:
  - `OMNI_DEV_PORT=4317`
  - `OMNI_DEV_HOME=~/Library/Application Support/Omni Dev`
  - `OMNI_DEV_WORKSPACE=~/OmniDevProjects`
- The launcher polls `http://127.0.0.1:4317/api/health` (250 ms, up to 60
  attempts). Only once it answers `200` does the WKWebView load the app;
  otherwise an error page shows the backend log path.
- On quit (`applicationWillTerminate`) the launcher terminates the backend,
  escalating to `SIGKILL` after 2 s.

## Logs and user state

| Path | Contents |
| --- | --- |
| `~/Library/Application Support/Omni Dev/` | state dir: SQLite DB, checkpoints, credentials file |
| `~/Library/Application Support/Omni Dev/backend.log` | backend stdout + stderr |
| `~/OmniDevProjects/` | every project the app opens (the enforced workspace root) |
| macOS Keychain (`service: omni-dev`) | provider API keys, when available |

## Pin the app to the Dock

1. Build the app: `./packaging/macos/build-app.sh`.
2. Install it: `cp -R "dist/Omni Dev.app" /Applications/` (or drag it there).
3. Open it once, then **right-click its Dock icon → Options → Keep in Dock**.

## ⚠️ UNVERIFIED

This repository was **developed on Linux**, where no macOS toolchain exists.
**Nothing below has been built, run, or tested.** Do not treat any of it as
proven.

- **`swiftc` compilation** of `OmniDevApp.swift` — never compiled.
- **`codesign`** — the ad-hoc signing and verification steps were never run.
- **Gatekeeper behaviour** — unknown; an ad-hoc/unsigned app is expected to warn.
- **WKWebView ATS behaviour** — the `NSAllowsLocalNetworking` exemption for
  `http://127.0.0.1:4317` was never exercised in a real web view.
- **Keychain access** — `OmniKeychain` and the backend's `security` CLI path
  were never exercised on real Keychain.
- **Real launch on macOS 10.13 / 10.15 / 11+ / 14** — never launched.
- **The `.pkg` installer** — never produced or installed.

See `docs/COMPATIBILITY_MATRIX.md` for the full, itemised status.
