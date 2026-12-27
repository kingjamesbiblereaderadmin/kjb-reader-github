#!/bin/bash
# One shot: re-zip the worker folder with clean root names, then create (or
# commit to) the Discloud application and deploy it.
#
#   bash deploy_create.command .            -> create a new application
#   bash deploy_create.command . <app-id>   -> commit to that application
#
# The archive is built with python3's zipfile so every entry is a plain relative
# path ("discloud.config", "worker/engine.py"). `zip -r . ` stores "./discloud.config"
# instead, which Discloud does not accept as the config at the archive root.
#
# The Discloud token comes from $DISCLOUD_TOKEN, or is asked for without echo.

set -uo pipefail

API="https://api.discloud.app/v2"
SRC="${1:-$PWD}"
APP_ID="${2:-${DISCLOUD_APP_ID:-}}"
TOKEN="${DISCLOUD_TOKEN:-}"

die() { echo "error: $*" >&2; exit 1; }

[ -f "$SRC/discloud.config" ] || die "no discloud.config in '$SRC' - pass the worker folder as the first argument"
command -v python3 >/dev/null || die "python3 is required"
command -v unzip >/dev/null || die "unzip is required"

if [ -z "$TOKEN" ]; then
  read -r -s -p "Discloud API token (not stored): " TOKEN
  echo
fi
[ -n "$TOKEN" ] || die "no token supplied"

ZIP="$(mktemp -t kjbevoice).zip"
trap 'rm -f "$ZIP"' EXIT

python3 - "$SRC" "$ZIP" <<'PY' || die "could not build the archive"
import os, sys, zipfile

src, out = sys.argv[1], sys.argv[2]
skip_dirs = {'.git', '.venv', 'venv', '__pycache__', 'node_modules', 'models'}
skip_ext = ('.pyc', '.zip')
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for root, dirs, files in os.walk(src):
        dirs[:] = sorted(d for d in dirs if d not in skip_dirs)
        for name in sorted(files):
            if name == '.DS_Store' or name.endswith(skip_ext):
                continue
            full = os.path.join(root, name)
            rel = os.path.relpath(full, src).replace(os.sep, '/')
            z.write(full, rel)
names = zipfile.ZipFile(out).namelist()
print('entries:', len(names))
print('first  :', ', '.join(names[:5]))
PY

# The archive's own entry list is the only reliable check: unzip -Z1 can
# misreport a freshly written zip, which made this check say "no" on an
# archive that was in fact correct.
ROOT="$(python3 - "$ZIP" <<'PY'
import sys, zipfile
print('yes' if 'discloud.config' in zipfile.ZipFile(sys.argv[1]).namelist() else 'no')
PY
)"
KEEP="$SRC/kjb-worker-flat.zip"
cp "$ZIP" "$KEEP" 2>/dev/null || true
echo "source : $SRC"
echo "copy   : $KEEP"
echo "archive: $(wc -c < "$ZIP" | tr -d ' ') bytes"
echo "config at root: $ROOT"
[ "$ROOT" = "yes" ] || die "discloud.config is not at the archive root"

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
    if [ "$CODE" = "200" ] || [ "$CODE" = "201" ] || [ "$CODE" = "202" ]; then break; fi
    printf '%s\n' "$BODY" | head -c 400; echo
    if [ "$attempt" -lt 3 ]; then echo "retrying in $((attempt * 15))s"; sleep $((attempt * 15)); fi
  done
  if [ "$CODE" != "200" ] && [ "$CODE" != "201" ] && [ "$CODE" != "202" ]; then
    die "upload failed (HTTP $CODE). Discloud's upload API is unreachable, so upload $KEEP from the dashboard, then re-run with the app id."
  fi
  APP_ID="$(parse_id "$BODY")"
  [ -n "$APP_ID" ] || die "no app id in the reply: $(printf '%s' "$BODY" | head -c 400)"
  echo "created: $APP_ID"
  printf '%s' "$BODY" | python3 -m json.tool 2>/dev/null | head -30
else
  echo "--- committing to existing application $APP_ID"
  RESP="$(curl -sS -m 240 -X PUT "$API/app/$APP_ID/commit" \
    -H "api-token: $TOKEN" -H "Accept: application/json" \
    -F "file=@$ZIP;type=application/zip" \
    -w $'\n%{http_code}')"
  CODE="$(printf '%s' "$RESP" | tail -n 1)"
  BODY="$(printf '%s' "$RESP" | sed '$d')"
  echo "commit -> HTTP $CODE"
  printf '%s\n' "$BODY" | head -c 400; echo
fi

echo "--- status"
curl -sS -m 60 "$API/app/$APP_ID/status" -H "api-token: $TOKEN" -H "Accept: application/json"; echo
echo "--- app settings"
curl -sS -m 60 "$API/app/$APP_ID" -H "api-token: $TOKEN" -H "Accept: application/json"; echo

cat <<EOF

App id : $APP_ID
URL    : https://$APP_ID.discloud.app

Set these in the app panel (Variables), then restart:
  KJB_WORKER_URL=https://kingjamesbiblereader.base44.app/functions/audioWorker
  KJB_WORKER_TOKEN=<the kjbw_ token from Dev Tools>
  KJB_RUN_ID=6b30d78c542dacff1c08c00f
  KJB_VOICE=vibevoice-realtime-0.5b-baseline-mike
  VIBEVOICE_MODEL=microsoft/VibeVoice-Realtime-0.5B
  VIBEVOICE_PRESET=en-Mike_man
EOF
