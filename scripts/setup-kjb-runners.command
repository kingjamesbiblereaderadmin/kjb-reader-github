#!/bin/bash
# KJB Reader - set up BOTH self-hosted runners on this Mac in one go.
#
# Double-click this file. It opens in Terminal, asks for two runner tokens, and
# does the rest: downloads the runner, registers it, installs it as a service that
# survives reboot, and repeats for the second repository.
#
# Tokens come from:
#   https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/settings/actions/runners/new
#   https://github.com/kingjamesbiblereaderadmin/kjb-reader-extension/settings/actions/runners/new
# Each expires after an hour, so fetch it when prompted. It opens both pages for you.

set -u

BOLD=$'\033[1m'; DIM=$'\033[2m'; RED=$'\033[31m'; YEL=$'\033[33m'; GRN=$'\033[32m'; OFF=$'\033[0m'
say()  { printf '%s%s%s\n' "$BOLD" "$*" "$OFF"; }
dim()  { printf '%s%s%s\n' "$DIM" "$*" "$OFF"; }
ok()   { printf '%s%s%s\n' "$GRN" "$*" "$OFF"; }
warn() { printf '%s%s%s\n' "$YEL" "$*" "$OFF"; }
bad()  { printf '%s%s%s\n' "$RED" "$*" "$OFF"; }

REPOS=(
  "kingjamesbiblereaderadmin/kjb-reader-github|kjb-mac|$HOME/actions-runner-kjb"
  "kingjamesbiblereaderadmin/kjb-reader-extension|kjb-mac-ext|$HOME/actions-runner-ext"
)

printf '\n'
say "KJB Reader - self-hosted GitHub runners"
dim "This sets up both runners: the main app, then the extension."
printf '\n'

# --- Xcode, because every Apple job needs it -------------------------------
if [[ -d /Applications/Xcode.app ]]; then
  if [[ "$(xcode-select -p 2>/dev/null)" != "/Applications/Xcode.app/Contents/Developer" ]]; then
    warn "Xcode is installed but not selected. Run this once, then re-run me:"
    warn "  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
  else
    ok "Xcode: $(xcodebuild -version 2>/dev/null | head -1)"
  fi
else
  warn "No /Applications/Xcode.app found. The Apple jobs will fail until Xcode is installed."
fi
printf '\n'

case "$(uname -m)" in
  arm64)  ARCH="osx-arm64" ;;
  x86_64) ARCH="osx-x64" ;;
  *)      bad "Unknown CPU: $(uname -m)"; read -r -p "Press Enter to close..."; exit 1 ;;
esac
dim "This Mac: $(uname -m) -> $ARCH"
printf '\n'

FAILED=0

for ENTRY in "${REPOS[@]}"; do
  IFS='|' read -r REPO NAME DIR <<< "$ENTRY"
  say "=== $REPO"
  dim "Runner name: $NAME   folder: $DIR"
  open "https://github.com/$REPO/settings/actions/runners/new" 2>/dev/null || true
  dim "On that page: leave macOS and ARM64 selected, scroll to the Configure box,"
  dim "and copy the whole ./config.sh line. Paste it here, or copy just the token"
  dim "after --token. Pressing Enter with nothing typed reads your clipboard."
  TOKEN=""
  for _try in 1 2 3; do
    printf 'Token or config line: '
    read -r RAW
    if [[ -z "${RAW//[[:space:]]/}" ]]; then
      RAW="$(pbpaste 2>/dev/null || true)"
      [[ -n "${RAW//[[:space:]]/}" ]] && dim "Read from the clipboard."
    fi
    # accept the whole copied command, or a bare token
    TOKEN="$(printf '%s' "$RAW" | sed -n 's/.*--token[=[:space:]]\+\([A-Za-z0-9_.-]\{10,\}\).*/\1/p' | head -1)"
    [[ -z "$TOKEN" ]] && TOKEN="$(printf '%s' "$RAW" | tr -d '[:space:]')"
    [[ -n "$TOKEN" ]] && break
    warn "Nothing there yet. On the GitHub page the token sits at the end of the ./config.sh line, under Configure."
  done
  if [[ -z "$TOKEN" ]]; then
    bad "No token given, skipping $REPO."
    FAILED=1
    printf '\n'
    continue
  fi

  if [[ ! -x "$DIR/config.sh" ]]; then
    say "Downloading the runner..."
    mkdir -p "$DIR" || { bad "Could not create $DIR"; FAILED=1; continue; }
    VERSION="$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest \
      | sed -n 's/.*"tag_name": *"v\([^"]*\)".*/\1/p' | head -1)"
    if [[ -z "$VERSION" ]]; then bad "Could not reach GitHub for the runner version."; FAILED=1; continue; fi
    PKG="actions-runner-${ARCH}-${VERSION}.tar.gz"
    dim "version $VERSION ($PKG)"
    if ! curl -fL --retry 3 --progress-bar -o "$DIR/runner.tar.gz" \
      "https://github.com/actions/runner/releases/download/v${VERSION}/${PKG}"; then
      bad "Download failed."; FAILED=1; continue
    fi
    tar xzf "$DIR/runner.tar.gz" -C "$DIR" || { bad "Could not unpack the runner."; FAILED=1; continue; }
    rm -f "$DIR/runner.tar.gz"
  else
    dim "Runner already downloaded in $DIR"
  fi

  cd "$DIR" || { FAILED=1; continue; }

  if [[ -f .runner ]]; then
    dim "Already registered, leaving the registration alone."
  else
    say "Registering with GitHub..."
    if ! ./config.sh --unattended --replace \
        --url "https://github.com/$REPO" \
        --token "$TOKEN" \
        --name "$NAME" \
        --labels kjb-mac \
        --work _work; then
      bad "Registration failed. Usually an expired token - open the page again and re-run."
      FAILED=1
      printf '\n'
      continue
    fi
  fi

  say "Installing the background service..."
  ./svc.sh install >/dev/null 2>&1 || warn "svc.sh install reported a problem."
  ./svc.sh start   >/dev/null 2>&1 || warn "svc.sh start reported a problem."
  ./svc.sh status 2>/dev/null | sed 's/^/    /' || true
  ok "Done with $REPO"
  printf '\n'
done

say "Where things stand"
for ENTRY in "${REPOS[@]}"; do
  IFS='|' read -r REPO NAME DIR <<< "$ENTRY"
  if [[ -f "$DIR/.runner" ]]; then
    printf '  %-52s %s\n' "$REPO" "registered"
    dim   "    https://github.com/$REPO/settings/actions/runners"
  else
    printf '  %-52s %s\n' "$REPO" "NOT registered"
  fi
done
printf '\n'

if [[ $FAILED -eq 0 ]]; then
  ok "Both runners are set up. Each should show as Idle on its page above."
  dim "The Mac must stay awake for jobs to run. Builds queue while it is asleep."
else
  warn "Something did not finish. Fix what is noted above and run this file again;"
  dim "anything already registered is left alone and simply restarted."
fi

printf '\nPress Enter to close this window...'
read -r _
