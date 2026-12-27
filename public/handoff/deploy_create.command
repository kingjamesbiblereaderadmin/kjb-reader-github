#!/bin/bash
# One shot: build a correctly-shaped archive, then create (or update) the
# Discloud application and deploy it.
#
#   bash deploy_create.command /path/to/KJB_Reader_Discloud_Worker
#   bash deploy_create.command /path/to/KJB_Reader_Discloud_Worker <app-id>
#
# Discloud reads discloud.config from the ROOT of the zip. The published archive
# wraps every file in a KJB_Reader_Discloud_Worker/ folder, so the config is one
# level too deep and the upload never completes. This script re-zips the folder's
# CONTENTS, so the config sits at the root.
#
# With no app id it creates a new application. With an app id (argument 2 or
# $DISCLOUD_APP_ID) it commits to that application instead of making a duplicate.
#
# The Discloud token comes from $DISCLOUD_TOKEN, or is asked for without echo.
# It is never written to disk.

set -uo pipefail

API="https://api.discloud.app/v2"
SRC="${1:-$PWD}"
APP_ID="${2:-${DISCLOUD_APP_ID:-}}"
TOKEN="${DISCLOUD_TOKEN:-}"

die() { echo "error: $*" >&2; exit 1; }

[ -f "$SRC/discloud.config" ] || die "no discloud.config in '$SRC' - pass the worker folder as the first argument"
command -v zip >/dev/null || die "zip is required"
command -v python3 >/dev/null || die "python3 is required"

if [ -z "$TOKEN" ]; then
  read -r -s -p "Discloud API token (not stored): " TOKEN
  echo
fi
[ -n "$TOKEN" ] || die "no token supplied"

ZIP="$(mktemp -t kjbevoice).zip"
trap 'rm -f "$ZIP"' EXIT

( cd "$SRC" && zip -qrX "$ZIP" . \
    -x '.git/*' '*.zip' '.venv/*' 'venv/*' '__pycache__/*' '*.pyc' '.DS_Store' 'models/*' ) \
  || die "zip failed"

ROOT_CONFIG="no"
unzip -Z1 "$ZIP" | grep -qx 'discloud.config' && ROOT_CONFIG="yes"
echo "source   : $SRC"
echo "archive  : $(wc -c < "$ZIP" | tr -d ' ') bytes"
echo "entries  : $(unzip -Z1 "$ZIP" | grep -c .)"
echo "config at root: $ROOT_CONFIG"
[ "$ROOT_CONFIG" = "yes" ] || die "discloud.config is still not at the archive root"

parse_id() {
  python3 - "$1" <<'PY'
import json, sys
try:
    d = json.loads(sys.argv[1])
except Exception:
    sys.exit(0)
a = d.get("app") or d.get("apps") or d.get("application") or {}
if isinstance(a, list):
    a = a[0] if a else {}
if isinstance(a, dict):
    print(a.get("id") or "")
PY
}

# --- create ------------------------------------------------------------------

if [ -z "$APP_ID" ]; then
  echo "--- creating a new application"
  BODY=""; CODE=""
  for attempt in 1 2 3; do
    RESP="$(curl -sS -m 240 -X POST "$API/upload" \
      -H "api-token: $TOKEN" -H "Accept: application/json" \
      -F "file=@$ZIP;type=application/zip" \
      -w $'\n%{http_code}' 2>&1)"
    CODE="$(printf '%s' "$RESP" | tail -n 1)"
    BODY="$(printf '%s' "$RESP" | sed '$d')"
    echo "attempt $attempt -> HTTP $CODE"
    [ "$CODE" = "200" ] || [ "$CODE" = "201" ] || [ "$CODE" = "202" ] && break
    printf '%s\n' "$BODY" | head -c 400; echo
    [ "$attempt" -lt 3 ] && { echo "retrying in $((attempt * 15))s"; sleep $((attempt * 15)); }
  done
  [ "$CODE" = "200" ] || [ "$CODE" = "201" ] || [ "$CODE" = "202" ] \
    || die "upload still failing (HTTP $CODE). Upload the re-zipped file from the dashboard, then re-run with the app id."

  APP_ID="$(parse_id "$BODY")"
  [ -n "$APP_ID" ] || die "upload succeeded but no app id was in the reply: $(printf '%s' "$BODY" | head -c 400)"
  echo "created  : $APP_ID"
  echo "$BODY" | python3 -m json.tool 2>/dev/null | head -30 || true

# --- update an existing application -------------------------------------------

else
  echo "--- committing to existing application $APP_ID"
  RESP="$(curl -sS -m 240 -X PUT "$API/app/$APP_ID/commit" \
    -H "api-token: $TOKEN" -H "Accept: application/json" \
    -F "file=@$ZIP;type=application/zip" \
    -w $'\n%{http_code}')"
  CODE="$(printf '%s' "$RESP" | tail -n 1)"
  BODY="$(printf '%s' "$RESP" | sed '$d')"
  echo "commit   -> HTTP $CODE"
  printf '%s\n' "$BODY" | head -c 400; echo
fi

# --- report -------------------------------------------------------------------

echo "--- status"
curl -sS -m 60 "$API/app/$APP_ID/status" -H "api-token: $TOKEN" -H "Accept: application/json"; echo

echo "--- app settings"
curl -sS -m 60 "$API/app/$APP_ID" -H "api-token: $TOKEN" -H "Accept: application/json"; echo

cat <<EOF

App id : $APP_ID
URL    : https://$APP_ID.discloud.app

Set these in the app's panel (Variables), then restart:
  KJB_WORKER_URL=https://kingjamesbiblereader.base44.app/functions/audioWorker
  KJB_WORKER_TOKEN=<the kjbw_ token from Dev Tools>
  KJB_RUN_ID=6b30d78c542dacff1c08c00f
  KJB_VOICE=vibevoice-realtime-0.5b-baseline-mike
  VIBEVOICE_MODEL=microsoft/VibeVoice-Realtime-0.5B
  VIBEVOICE_PRESET=en-Mike_man

Restart once the variables are saved:
  curl -X PUT "$API/app/$APP_ID/restart" -H "api-token: <token>"
Logs:
  curl "$API/app/$APP_ID/logs" -H "api-token: <token>"
EOF
