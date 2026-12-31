#!/bin/bash
#
# build-pkg.sh — wrap build-app.sh and produce "dist/Omni Dev.pkg".
#
# ┌──────────────────────────────────────────────────────────────────────┐
# │  UNVERIFIED. This script has never been executed. The repository was  │
# │  developed on Linux, where neither `productbuild` nor `pkgbuild`      │
# │  exists. It refuses to run on any non-macOS host on purpose.          │
# └──────────────────────────────────────────────────────────────────────┘
#
# A distributable installer requires a "Developer ID Installer" certificate:
#   INSTALLER_SIGN_IDENTITY="Developer ID Installer: Your Name (TEAMID)" \
#     ./packaging/macos/build-pkg.sh
#
# Without that variable the installer is built UNSIGNED (--sign "-"), which
# triggers a Gatekeeper warning and is only suitable for local testing.
#
# Any arguments are forwarded to build-app.sh (e.g. nothing, or --universal,
# which build-app.sh rejects as not implemented).
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
APP="$ROOT/dist/Omni Dev.app"
PKG="$ROOT/dist/Omni Dev.pkg"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "error: build-pkg.sh builds a macOS installer and must run on macOS." >&2
  echo "       Detected host: $(uname -s) $(uname -m)." >&2
  exit 1
fi

# ---------------------------------------------------------------------------
# 1. Build the .app first.
# ---------------------------------------------------------------------------
echo "==> Building the application bundle first"
"$SCRIPT_DIR/build-app.sh" "$@"

if [[ ! -d "$APP" ]]; then
  echo "error: expected $APP to exist after build-app.sh — aborting." >&2
  exit 1
fi

# ---------------------------------------------------------------------------
# 2. Build the installer. Default to an unsigned installer ("-") so local
#    testing never fails silently; warn loudly when that fallback is used.
# ---------------------------------------------------------------------------
SIGN_ID="${INSTALLER_SIGN_IDENTITY:--}"

echo "==> Building installer package"
if [[ "$SIGN_ID" == "-" ]]; then
  echo "warning: INSTALLER_SIGN_IDENTITY is not set — building an UNSIGNED installer." >&2
  echo "warning: Gatekeeper will refuse to verify this .pkg on a normal user's Mac." >&2
  echo "warning: A 'Developer ID Installer' certificate is REQUIRED for a" >&2
  echo "warning: distributable installer. Set INSTALLER_SIGN_IDENTITY and re-run." >&2
fi

rm -f "$PKG"
productbuild --component "$APP" /Applications --sign "$SIGN_ID" "$PKG"

echo
echo "==> Done. Wrote:"
echo "    $PKG"
echo "    Installs to: /Applications/Omni Dev.app"
if [[ "$SIGN_ID" == "-" ]]; then
  echo "    Signed:  NO (ad-hoc / unsigned) — Gatekeeper warning expected."
else
  echo "    Signed:  $SIGN_ID"
fi
echo "    NOTE: Not verified end to end — see docs/COMPATIBILITY_MATRIX.md."
