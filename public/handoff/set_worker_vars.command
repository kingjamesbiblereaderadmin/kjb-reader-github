#!/bin/bash
# Set the audio worker's environment variables on Discloud, then restart it.
#
#   bash set_worker_vars.command [app-id] [env-file]
#
# Pass the file downloaded from Dev Tools > External Audio Worker > Download
# .env as the second argument and the worker token is read from it, so nothing
# has to be copied by hand.
#
# The app id defaults to the KJB audio worker. Existing variables are read first
# and kept: Discloud's PUT replaces the whole set, so a blind write would erase
# anything already configured. Nothing is written if the read fails.
#
# The Discloud API token and the worker token are asked for without echo and are
# never stored on disk.

set -uo pipefail

API="https://api.discloud.app/v2"
APP_ID="${1:-1798364840743}"
RUN_ID="${KJB_RUN_ID:-6b30d78c542dacff1c08c00f}"

die() { echo "error: $*" >&2; exit 1; }

TOKEN="${DISCLOUD_TOKEN:-}"
if [ -z "$TOKEN" ]; then
  read -r -s -p "Discloud API token (not stored): " TOKEN
  echo
fi
[ -n "$TOKEN" ] || die "no Discloud token supplied"

# Read the worker token and run id straight from the downloaded .env file.
# If the path given does not exist (or none was given), use the newest matching
# file in Downloads, since browsers rename downloads ("kjb-worker (1).env.txt").
ENVFILE="${2:-${KJB_ENV_FILE:-}}"
if [ -z "$ENVFILE" ] || [ ! -f "$ENVFILE" ]; then
  FOUND="$(ls -t "$HOME/Downloads"/kjb-worker* 2>/dev/null | head -n1)"
  [ -n "$FOUND" ] && ENVFILE="$FOUND"
fi
if [ -n "$ENVFILE" ] && [ -f "$ENVFILE" ]; then
  FROMFILE="$(sed -n 's/^[[:space:]]*KJB_WORKER_TOKEN=//p' "$ENVFILE" | head -n1 | tr -d '\r')"
  FROMRUN="$(sed -n 's/^[[:space:]]*KJB_RUN_ID=//p' "$ENVFILE" | head -n1 | tr -d '\r')"
  [ -n "$FROMFILE" ] && WJOB="$FROMFILE"
  [ -n "$FROMRUN" ] && RUN_ID="$FROMRUN"
  [ -n "$FROMFILE" ] && echo "worker token read from $ENVFILE"
fi

WJOB="${WJOB:-${KJB_WORKER_TOKEN:-}}"
if [ -z "$WJOB" ]; then
  read -r -s -p "Worker token from Dev Tools > External Audio Worker > Credentials: " WJOB
  echo
fi
case "$WJOB" in
  kjbw_*) ;;
  *) die "that is not a worker token - it starts with kjbw_ and is shown once when you create it" ;;
esac

echo "--- current variables on $APP_ID"
CURRENT="$(curl -sS -m 60 "$API/env/app/$APP_ID" \
  -H "api-token: $TOKEN" -H "Accept: application/json")"
[ -n "$CURRENT" ] || die "could not read the app's variables"
case "$CURRENT" in
  *appNotFound*|*'"status":"error"'*) die "Discloud does not know app $APP_ID - nothing was changed. Pass the right app id (see the address of the app's page on discloud.app)." ;;
esac
printf '%s\n' "$CURRENT" | head -c 900
echo

BODY="$(python3 - "$CURRENT" "$WJOB" "$RUN_ID" <<'PY'
import json
import sys

raw, token, run_id = sys.argv[1], sys.argv[2], sys.argv[3]
try:
    data = json.loads(raw)
except Exception:
    sys.exit("the API reply was not JSON")
vars_ = data.get("vars") or data.get("envs") or data.get("variables") or {}
if not isinstance(vars_, dict):
    sys.exit("could not read the existing variables - nothing was changed")
vars_.update({
    "KJB_WORKER_TOKEN": token,
    "KJB_RUN_ID": run_id,
    "KJB_WORKER_URL": "https://kingjamesbiblereader.base44.app/functions/audioWorker",
    "KJB_VOICE": "vibevoice-realtime-0.5b-baseline-mike",
    "VIBEVOICE_MODEL": "microsoft/VibeVoice-Realtime-0.5B",
    "VIBEVOICE_PRESET": "en-Mike_man",
})
print(json.dumps({"vars": vars_}))
PY
)" || die "could not build the update - nothing was changed"

echo "--- writing variables (existing ones kept)"
curl -sS -m 60 -X PUT "$API/env/app/$APP_ID" \
  -H "api-token: $TOKEN" -H "Content-Type: application/json" -H "Accept: application/json" \
  -d "$BODY" | head -c 900
echo

echo "--- restarting $APP_ID"
curl -sS -m 60 -X PUT "$API/app/$APP_ID/restart" \
  -H "api-token: $TOKEN" -H "Accept: application/json" | head -c 400
echo

cat <<EOF

Done. The worker now has:
  KJB_WORKER_TOKEN  (the token you just entered)
  KJB_RUN_ID=$RUN_ID

The first start installs VibeVoice, builds asr_stream_server and downloads the
GGUF models, so allow several minutes. Then check the app's logs for the
preflight report: it prints one line per check and must end with "ok": true.
EOF
