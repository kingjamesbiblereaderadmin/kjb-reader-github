#!/bin/bash
# Commit the verified V3 worker archive to an EXISTING Discloud application.
#
#   bash deploy_commit.command <app-id> [archive.zip]
#
# The app id is the one Discloud shows for the application (e.g. kjb-audio or
# 1785766335754). This script never uploads, so it can never create a duplicate
# application, and it never restarts unless you pass --restart.
#
# The Discloud API token is read from $DISCLOUD_TOKEN when set, otherwise asked
# for without echo. It is not stored anywhere.

set -euo pipefail

EXPECTED_SHA="a80a730ae6433d948322d003e6a14432c89489db4bd0ca66109ee0b32ecd9a76"
APP_ID="${1:-${DISCLOUD_APP_ID:-}}"
ARCHIVE="${2:-KJB_Reader_Discloud_Worker.zip}"
RESTART="no"
for arg in "$@"; do
  [ "$arg" = "--restart" ] && RESTART="yes"
done

if [ -z "$APP_ID" ] || [ "$APP_ID" = "--restart" ]; then
  echo "Usage: bash deploy_commit.command <app-id> [archive.zip] [--restart]" >&2
  echo "Refusing to upload: an existing app id is required." >&2
  exit 2
fi

if [ ! -f "$ARCHIVE" ]; then
  echo "Archive not found: $ARCHIVE" >&2
  exit 2
fi

ACTUAL_SHA=$(shasum -a 256 "$ARCHIVE" | awk '{print $1}')
BYTES=$(wc -c < "$ARCHIVE" | tr -d ' ')
echo "archive : $ARCHIVE"
echo "sha256  : $ACTUAL_SHA"
echo "bytes   : $BYTES"
if [ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]; then
  echo "Hash does not match the verified V3 archive ($EXPECTED_SHA)." >&2
  echo "Extract the published zip again before committing." >&2
  exit 3
fi

TOKEN="${DISCLOUD_TOKEN:-}"
if [ -z "$TOKEN" ]; then
  read -r -s -p "Discloud API token (not stored): " TOKEN
  echo
fi
if [ -z "$TOKEN" ]; then
  echo "No token supplied." >&2
  exit 4
fi

API="https://api.discloud.app/v2"
call() {
  local method="$1" path="$2"
  shift 2
  curl -sS -X "$method" "$API$path" -H "api-token: $TOKEN" -H "Accept: application/json" "$@"
  echo
}

echo "--- committing to $APP_ID"
call PUT "/app/$APP_ID/commit" -F "file=@$ARCHIVE;type=application/zip"

echo "--- status"
call GET "/app/$APP_ID/status"

if [ "$RESTART" = "yes" ]; then
  echo "--- restarting"
  call PUT "/app/$APP_ID/restart"
  sleep 5
  echo "--- logs"
  call GET "/app/$APP_ID/logs"
else
  echo "Not restarted. Re-run with --restart once the panel's variables are set."
fi

echo
echo "Panel variables for this worker:"
echo "  KJB_WORKER_URL=https://kingjamesbiblereader.base44.app/functions/audioWorker"
echo "  KJB_WORKER_TOKEN=<the kjbw_ token from Dev Tools>"
echo "  KJB_RUN_ID=6b30d78c542dacff1c08c00f"
echo "  KJB_VOICE=vibevoice-realtime-0.5b-baseline-mike"
echo "  VIBEVOICE_MODEL=microsoft/VibeVoice-Realtime-0.5B"
echo "  VIBEVOICE_PRESET=en-Mike_man"
