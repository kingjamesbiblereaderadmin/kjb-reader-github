#!/bin/bash
# Set up a self-hosted GitHub Actions runner for a KJB Reader repo on this Mac.
#
#   ./setup-kjb-runner.sh                       # asks for the repo and the token
#   ./setup-kjb-runner.sh <owner/repo> <token>  # fully non-interactive
#
# Run it once per repository: a runner belongs to one repo only.
# Get the token from https://github.com/<owner/repo>/settings/actions/runners/new
# (it expires after an hour, so have the page open when you run this).
set -euo pipefail

DEFAULT_REPO="kingjamesbiblereaderadmin/kjb-reader-github"

say() { printf '\033[1m%s\033[0m\n' "$*"; }
warn() { printf '\033[33m%s\033[0m\n' "$*"; }
die() { printf '\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

REPO="${1:-}"
TOKEN="${2:-}"

if [[ -z "$REPO" ]]; then
  read -r -p "Repository [$DEFAULT_REPO]: " REPO
  REPO="${REPO:-$DEFAULT_REPO}"
fi
[[ "$REPO" == */* ]] || die "Repository must look like owner/name, got: $REPO"

if [[ -z "$TOKEN" ]]; then
  read -r -s -p "Runner token from https://github.com/$REPO/settings/actions/runners/new: " TOKEN
  echo
fi
[[ -n "$TOKEN" ]] || die "No token given."

case "$REPO" in
  */kjb-reader-github)    NAME="kjb-mac";     DIR="$HOME/actions-runner-kjb" ;;
  */kjb-reader-extension) NAME="kjb-mac-ext"; DIR="$HOME/actions-runner-ext" ;;
  *)                      NAME="kjb-mac-$(basename "$REPO")"; DIR="$HOME/actions-runner-$(basename "$REPO")" ;;
esac

case "$(uname -m)" in
  arm64)  ARCH="osx-arm64" ;;
  x86_64) ARCH="osx-x64" ;;
  *)      die "Unknown architecture: $(uname -m)" ;;
esac

say "Repository : $REPO"
say "Runner name: $NAME"
say "Folder     : $DIR"
say "Architecture: $ARCH"
echo

# Xcode is what the Apple jobs actually use, so say early if it is missing.
if [[ -d /Applications/Xcode.app ]]; then
  CURRENT_XCODE="$(xcode-select -p 2>/dev/null || true)"
  if [[ "$CURRENT_XCODE" != "/Applications/Xcode.app/Contents/Developer" ]]; then
    warn "Xcode is installed but not selected. Run:"
    warn "  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
  else
    say "Xcode is selected: $(xcodebuild -version 2>/dev/null | head -1 || echo 'version unknown')"
  fi
else
  warn "No /Applications/Xcode.app found. The Apple jobs will fail until Xcode is installed."
fi
echo

if [[ ! -d "$DIR" ]]; then
  say "Fetching the runner package..."
  mkdir -p "$DIR"
  VERSION="$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest \
    | sed -n 's/.*"tag_name": *"v\([^"]*\)".*/\1/p' | head -1)"
  [[ -n "$VERSION" ]] || die "Could not read the latest runner version from GitHub."
  PKG="actions-runner-${ARCH}-${VERSION}.tar.gz"
  say "Version $VERSION ($PKG)"
  curl -fL --retry 3 -o "$DIR/runner.tar.gz" \
    "https://github.com/actions/runner/releases/download/v${VERSION}/${PKG}"
  tar xzf "$DIR/runner.tar.gz" -C "$DIR"
  rm -f "$DIR/runner.tar.gz"
fi

cd "$DIR"

if [[ -f .runner ]]; then
  say "This folder is already registered, skipping config."
else
  say "Registering the runner with GitHub..."
  ./config.sh --unattended --replace \
    --url "https://github.com/$REPO" \
    --token "$TOKEN" \
    --name "$NAME" \
    --labels kjb-mac \
    --work _work
fi

say "Installing it as a background service so it survives reboot..."
./svc.sh install
./svc.sh start
echo
./svc.sh status || true
echo
say "Done. The runner should now show as Idle at:"
echo "  https://github.com/$REPO/settings/actions/runners"
echo
echo "Run this script again with the other repo's URL and token for the second runner:"
echo "  ./setup-kjb-runner.sh kingjamesbiblereaderadmin/kjb-reader-extension <token>"
