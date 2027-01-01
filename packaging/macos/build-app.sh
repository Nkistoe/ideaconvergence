#!/bin/bash
#
# build-app.sh — assemble "dist/Omni Dev.app" on macOS.
#
# ┌──────────────────────────────────────────────────────────────────────┐
# │  UNVERIFIED. This script has never been executed. The repository was  │
# │  developed on Linux, where no macOS toolchain (swiftc, xcrun,         │
# │  codesign, productbuild) exists. Running it on Linux refuses to do    │
# │  anything on purpose. See docs/COMPATIBILITY_MATRIX.md.               │
# └──────────────────────────────────────────────────────────────────────┘
#
# What the bundle ends up containing:
#
#   dist/Omni Dev.app/
#     Contents/
#       Info.plist
#       MacOS/OmniDev                       (compiled Swift launcher)
#       Resources/
#         OmniDev.icns                      (only if packaging/macos/OmniDev.icns exists)
#         backend/omni-dev-server.mjs       (single-file bundled backend)
#         runtime/bin/node                  (copied Node runtime)
#         web/…                             (the vite build output)
#
# Usage:
#   NODE_BIN=/usr/local/bin/node ./packaging/macos/build-app.sh
#
set -euo pipefail

# ---------------------------------------------------------------------------
# Locate the repository root regardless of the caller's working directory.
# ---------------------------------------------------------------------------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# ---------------------------------------------------------------------------
# Disk 1: refuse to run anywhere that is not macOS.
# This is deliberate defence so nobody assumes the pipeline works elsewhere.
# ---------------------------------------------------------------------------
if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "error: build-app.sh builds a macOS .app and must run on macOS." >&2
  echo "       Detected host: $(uname -s) $(uname -m)." >&2
  echo "       This repository was developed on Linux and cannot produce a" >&2
  echo "       native macOS artifact here. See docs/COMPATIBILITY_MATRIX.md." >&2
  exit 1
fi

# ---------------------------------------------------------------------------
# Flags. --universal is intentionally a loud "not implemented" path rather
# than a silent non-universal build.
# ---------------------------------------------------------------------------
UNIVERSAL=0
for arg in "$@"; do
  case "$arg" in
    --universal) UNIVERSAL=1 ;;
    -h|--help)
      echo "usage: $0 [--universal]"
      exit 0
      ;;
    *)
      echo "error: unknown argument '$arg'" >&2
      exit 2
      ;;
  esac
done

if (( UNIVERSAL )); then
  cat >&2 <<'EOF'
error: --universal is not implemented.

A universal ("fat") .app must embed BOTH an arm64 and an x86_64 Node runtime.
A single Node binary copied into Contents/Resources/runtime/bin/node is built
for one host architecture only, so it cannot serve both. Producing a true
universal build requires:
  1. downloading the arm64 and x86_64 official Node binaries,
  2. `lipo -create -output node arm64/node x86_64/node`, and
  3. re-signing the merged binary.
This is deliberately left unimplemented so the build never silently emits a
non-universal app that claims to be universal.
EOF
  exit 3
fi

# ---------------------------------------------------------------------------
# Resolve the Node runtime and assert it is new enough for node:sqlite.
# ---------------------------------------------------------------------------
NODE_BIN="${NODE_BIN:-}"
if [[ -z "$NODE_BIN" ]]; then
  NODE_BIN="$(command -v node || true)"
fi
if [[ -z "$NODE_BIN" || ! -x "$NODE_BIN" ]]; then
  echo "error: no Node runtime found. Install Node >= 22, or set NODE_BIN=/path/to/node." >&2
  exit 1
fi

NODE_VERSION="$("$NODE_BIN" --version)"            # e.g. v24.1.0
NODE_MAJOR="$(printf '%s' "$NODE_VERSION" | sed -E 's/^v([0-9]+).*/\1/')"
if ! [[ "$NODE_MAJOR" =~ ^[0-9]+$ ]] || (( NODE_MAJOR < 22 )); then
  echo "error: Node >= 22 is required (the backend uses the built-in 'node:sqlite' module)." >&2
  echo "       Found: $NODE_VERSION at $NODE_BIN" >&2
  exit 1
fi

ARCH="$(uname -m)"                                  # x86_64 or arm64
APP="$ROOT/dist/Omni Dev.app"

echo "==> Omni Dev .app build"
echo "    repo root : $ROOT"
echo "    node      : $NODE_BIN ($NODE_VERSION)"
echo "    arch       : $ARCH"
echo "    target app : $APP"

# ---------------------------------------------------------------------------
# Build the web frontend and the single-file backend.
# ---------------------------------------------------------------------------
cd "$ROOT"
echo "==> Building web frontend (npm run build:web)"
npm run build:web

echo "==> Bundling backend (npm run bundle:api)"
npm run bundle:api

# Stage the web build now, *before* the .app is created inside dist/, so that
# copying dist/ into Resources/web cannot accidentally recurse into the .app.
WEB_STAGE="$(mktemp -d)"
trap 'rm -rf "$WEB_STAGE"' EXIT
cp -R "$ROOT/dist/." "$WEB_STAGE/"

# ---------------------------------------------------------------------------
# Create the bundle tree.
# ---------------------------------------------------------------------------
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS"
mkdir -p "$APP/Contents/Resources/backend"
mkdir -p "$APP/Contents/Resources/runtime/bin"
mkdir -p "$APP/Contents/Resources/web"

echo "==> Writing Contents/Info.plist"
cp "$ROOT/packaging/macos/Info.plist" "$APP/Contents/Info.plist"

echo "==> Bundling backend script"
cp "$ROOT/dist-backend/omni-dev-server.mjs" "$APP/Contents/Resources/backend/"

# ---------------------------------------------------------------------------
# Bundle the Node runtime.
#
# LIMITATION: the copied Node binary is compiled for the *host* architecture.
# A universal build therefore needs two Node binaries (see the --universal
# branch above). The binary is re-signed ad-hoc after copying; the vendor's
# original signature is stripped first because we mutate the file and the app
# is signed ad-hoc anyway.
# ---------------------------------------------------------------------------
echo "==> Bundling Node runtime"
RUNTIME_NODE="$APP/Contents/Resources/runtime/bin/node"
cp "$NODE_BIN" "$RUNTIME_NODE"
chmod +x "$RUNTIME_NODE"
# Best effort: normalise the install name and drop the stale vendor signature.
install_name_tool -id "@rpath/node" "$RUNTIME_NODE" 2>/dev/null || true
codesign --remove-signature "$RUNTIME_NODE" 2>/dev/null || true
codesign --force --sign - "$RUNTIME_NODE"

echo "==> Copying web build into Contents/Resources/web"
cp -R "$WEB_STAGE/." "$APP/Contents/Resources/web/"

# ---------------------------------------------------------------------------
# App icon. The .icns is a committed source asset; if it is missing we try to
# regenerate it from make-icon.py (pure-Python, runs on any host) so the app
# never ships with the generic system icon.
# ---------------------------------------------------------------------------
ICNS="$ROOT/packaging/macos/OmniDev.icns"
if [[ ! -f "$ICNS" ]] && command -v python3 >/dev/null 2>&1; then
  echo "==> OmniDev.icns missing — regenerating (packaging/macos/make-icon.py)"
  python3 "$ROOT/packaging/macos/make-icon.py" "$ICNS" || true
fi
if [[ -f "$ICNS" ]]; then
  echo "==> Installing app icon"
  cp "$ICNS" "$APP/Contents/Resources/OmniDev.icns"
else
  echo "warning: no OmniDev.icns and could not generate one — the app will use the generic icon." >&2
fi

# ---------------------------------------------------------------------------
# Compile the Swift launcher.
#
# Targeting 10.13 gives the strongest guarantee that the launcher avoids
# post-10.13 APIs, but the *strongest* proof comes from building against the
# older 10.13 SDK. With a modern SDK, swiftc still validates the deployment
# target, so the compile below is the practical minimum. See the compatibility
# matrix: this compile has NOT been run.
# ---------------------------------------------------------------------------
echo "==> Compiling Swift launcher (target ${ARCH}-apple-macosx10.13)"
xcrun swiftc -O -target "${ARCH}-apple-macosx10.13" \
  "$ROOT/packaging/macos/OmniDevApp.swift" \
  -o "$APP/Contents/MacOS/OmniDev" \
  -framework Cocoa -framework WebKit -framework Security

# ---------------------------------------------------------------------------
# Ad-hoc sign and verify.
# ---------------------------------------------------------------------------
echo "==> Ad-hoc signing the bundle"
codesign --force --deep --sign - "$APP"
codesign --verify --verbose "$APP"

# ---------------------------------------------------------------------------
# Summary.
# ---------------------------------------------------------------------------
echo
echo "==> Done. Produced:"
echo "    $APP"
echo "      Contents/Info.plist"
echo "      Contents/MacOS/OmniDev"
echo "      Contents/Resources/backend/omni-dev-server.mjs"
echo "      Contents/Resources/runtime/bin/node ($NODE_VERSION, $ARCH)"
echo "      Contents/Resources/web/"
if [[ -f "$ROOT/packaging/macos/OmniDev.icns" ]]; then
  echo "      Contents/Resources/OmniDev.icns"
fi
echo
echo "    NOTE: This app is signed AD-HOC (codesign --sign -). Gatekeeper will"
echo "          warn that it cannot be verified on first launch. A distributable"
echo "          build needs a Developer ID Application certificate and notarisation."
echo "    NOTE: Not verified end to end — see docs/COMPATIBILITY_MATRIX.md."
