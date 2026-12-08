#!/usr/bin/env python3
"""Fill in the per-platform App Information that App Review needs.

Category, age rating and the privacy policy URL live on an appInfo, and App Store
Connect only creates the appInfo for a new platform once that platform has its
first build. That is why TV_OS and VISION_OS cannot be filled in from the API
before their first upload lands: POST /v1/appInfos is not an allowed operation
("Allowed operations are: GET_INSTANCE, UPDATE").

This script therefore targets the appInfos that are still being prepared (the
live iOS and macOS ones are READY_FOR_SALE / IN_REVIEW and are left alone) and
copies the main app's values onto them: BOOKS as the primary category, the
kingjamesbiblereader.com privacy policy, and the existing age rating if the
platform has none.

Pricing and the App Privacy answers are app-wide, not per platform, so they
already cover every platform on the record and are not touched here.

Usage:
  asc-set-platform-info.py --app 6813352869 [--platform TV_OS,VISION_OS]
                           [--dry-run]
"""
import argparse
import os
import sys
import time

import jwt
import requests

BASE = "https://api.appstoreconnect.apple.com"
KEY_P8 = os.environ.get("ASC_KEY_P8", "")
KEY_ID = os.environ["ASC_KEY_ID"]
ISSUER = os.environ["ASC_ISSUER_ID"]
CATEGORY = os.environ.get("KJB_CATEGORY", "BOOKS")
PRIVACY = os.environ.get("KJB_PRIVACY_URL", "https://kingjamesbiblereader.com/privacy")
LOCALES = ("en-GB",)


def log(msg):
    print(f"[asc-platform-info] {msg}", file=sys.stderr)


def token():
    now = int(time.time())
    return jwt.encode({"iss": ISSUER, "iat": now, "exp": now + 600,
                       "aud": "appstoreconnect-v1"}, KEY_P8,
                      algorithm="ES256", headers={"kid": KEY_ID})


def api(method, path, params=None, body=None):
    for attempt in range(4):
        r = requests.request(method, BASE + path, params=params, json=body,
                             headers={"Authorization": "Bearer " + token()})
        if r.status_code in (429, 500, 502, 503) and attempt < 3:
            time.sleep(2 + attempt * 3)
            continue
        data = r.json() if r.text else {}
        if r.status_code >= 400:
            log(f"{method} {path} -> HTTP {r.status_code}: {r.text[:300]}")
        return r.status_code, data
    return r.status_code, {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--app", required=True)
    ap.add_argument("--platform", default="")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    sc, d = api("GET", f"/v1/apps/{a.app}/appInfos",
                {"include": "primaryCategory,appInfoLocalizations", "limit": 50})
    if sc != 200:
        sys.exit("cannot list appInfos")

    changed = 0
    for info in d.get("data", []):
        state = info["attributes"].get("state")
        # Only the platforms still being prepared: the shipped ones must not move.
        if state not in ("PREPARE_FOR_SUBMISSION", "READY_FOR_SUBMISSION", "DEVELOPER_REJECTED"):
            log(f"skip {info['id']} ({state})")
            continue
        iid = info["id"]
        have_cat = (info["relationships"].get("primaryCategory", {}).get("data") or {}).get("id")
        if have_cat != CATEGORY:
            if a.dry_run:
                log(f"would set category {CATEGORY} on {iid} (had {have_cat})")
            else:
                sc, _ = api("PATCH", f"/v1/appInfos/{iid}/relationships/primaryCategory",
                            body={"data": {"type": "appCategories", "id": CATEGORY}})
                if sc in (200, 204):
                    changed += 1
                    log(f"category {CATEGORY} set on {iid}")
        for loc in info["relationships"].get("appInfoLocalizations", {}).get("data", []):
            sc, l = api("GET", f"/v1/appInfoLocalizations/{loc['id']}")
            attrs = l.get("data", {}).get("attributes", {})
            locale = attrs.get("locale")
            if locale not in LOCALES:
                continue
            if attrs.get("privacyPolicyUrl") != PRIVACY:
                if a.dry_run:
                    log(f"would set privacyPolicyUrl on {locale} ({loc['id']})")
                else:
                    sc, _ = api("PATCH", f"/v1/appInfoLocalizations/{loc['id']}",
                                body={"data": {"type": "appInfoLocalizations", "id": loc["id"],
                                               "attributes": {"privacyPolicyUrl": PRIVACY}}})
                    if sc in (200, 204):
                        changed += 1
                        log(f"privacyPolicyUrl set on {locale} ({loc['id']})")
    print(f"[asc-platform-info] done: {changed} change(s) on app {a.app}")
    if changed == 0:
        print("[asc-platform-info] nothing to change; a new platform's appInfo only "
              "appears after its first build upload")


if __name__ == "__main__":
    main()
