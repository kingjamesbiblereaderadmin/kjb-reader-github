#!/usr/bin/env bash
# Embed the built Apple Watch app inside the iOS .app so App Store Connect
# delivers it with the iPhone app. A watch app is not its own ASC app: it only
# reaches users as a nested app inside the iOS bundle.
#
#   embed-watch.sh <KJBWatch.app> <App.app>
#
# The watch app must already be signed for distribution with the same team, and
# its CFBundleVersion must equal the iOS build number. After the copy the outer
# app is re-signed so the nested app is covered by a valid signature.
set -euo pipefail

WATCH_APP="${1:?path to KJBWatch.app}"
IOS_APP="${2:?path to the iOS App.app}"

[ -d "$WATCH_APP" ] || { echo "no watch app at $WATCH_APP" >&2; exit 1; }

# The archive exposes the watch app through a symlink in BuildProductsPath.
# Copy the real directory, never the link, or the IPA ends up with an empty
# Watch folder and Apple rejects it with ITMS-90493.
REAL_WATCH=$(cd "$(dirname "$WATCH_APP")" && pwd -P)/$(basename "$WATCH_APP")
if [ -L "$WATCH_APP" ]; then
  REAL_WATCH=$(readlink -f "$WATCH_APP" 2>/dev/null || python3 -c 'import os,sys;print(os.path.realpath(sys.argv[1]))' "$WATCH_APP")
fi
echo "watch source: $WATCH_APP -> $REAL_WATCH"
WATCH_APP="$REAL_WATCH"
[ -d "$WATCH_APP" ] || { echo "watch app does not resolve to a directory" >&2; exit 1; }
[ -f "$WATCH_APP/Info.plist" ] || { echo "watch app has no Info.plist at $WATCH_APP" >&2; exit 1; }
[ -d "$IOS_APP" ] || { echo "no iOS app at $IOS_APP" >&2; exit 1; }

plist() { /usr/libexec/PlistBuddy -c "Print :$1" "$2/Info.plist"; }

COMPANION=$(plist WKCompanionAppBundleIdentifier "$WATCH_APP")
WATCH_BUNDLE=$(plist CFBundleIdentifier "$WATCH_APP")
WATCH_BUILD=$(plist CFBundleVersion "$WATCH_APP")
IOS_BUNDLE=$(plist CFBundleIdentifier "$IOS_APP")
IOS_BUILD=$(plist CFBundleVersion "$IOS_APP")

echo "watch: $WATCH_BUNDLE build $WATCH_BUILD -> companion $COMPANION"
echo "ios:   $IOS_BUNDLE build $IOS_BUILD"

[ "$COMPANION" = "$IOS_BUNDLE" ] || { echo "companion bundle id does not match the iOS app" >&2; exit 1; }
[ "$WATCH_BUILD" = "$IOS_BUILD" ] || { echo "watch build $WATCH_BUILD does not match the iOS build $IOS_BUILD" >&2; exit 1; }

DEST="$IOS_APP/Watch"
mkdir -p "$DEST"
python3 -c 'import shutil,sys; shutil.rmtree(sys.argv[1], ignore_errors=True)' "$DEST/KJBWatch.app"
ditto "$WATCH_APP" "$DEST/KJBWatch.app"
echo "embedded at $DEST/KJBWatch.app"
[ -d "$DEST/KJBWatch.app" ] && [ ! -L "$DEST/KJBWatch.app" ] || { echo "embedded watch app is not a real directory" >&2; exit 1; }
[ -f "$DEST/KJBWatch.app/Info.plist" ] || { echo "embedded watch app has no Info.plist" >&2; exit 1; }
du -sh "$DEST/KJBWatch.app"

# The outer signature no longer covers the new nested app, so re-sign it with the
# identity the archive was signed with, keeping its entitlements.
IDENTITY=$(codesign -dv --verbose=2 "$IOS_APP" 2>&1 | sed -n 's/^Authority=//p' | tail -1)
if [ -n "$IDENTITY" ]; then
  ENT=$(mktemp)
  codesign -d --entitlements :- "$IOS_APP" > "$ENT" 2>/dev/null || true
  codesign --force --sign "$IDENTITY" --entitlements "$ENT" --timestamp "$IOS_APP"
  echo "re-signed $IOS_APP as $IDENTITY"
else
  echo "no signing identity found; leaving the archive unsigned" >&2
fi
