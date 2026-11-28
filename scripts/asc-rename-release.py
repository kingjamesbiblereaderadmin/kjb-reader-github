#!/usr/bin/env python3
"""Rename an App Store version record, withdrawing it from review first if needed.

Apple only allows PATCHing `versionString` while the version is editable. A
version that is already WAITING_FOR_REVIEW (or IN_REVIEW) is locked, so this
takes it out of the review submission first, renames it, and leaves it editable
for `asc-submit-review.py` to attach the build and resubmit.

Usage:
  asc-rename-release.py --app 6813352869 --platform MAC_OS --from 2.444 --to 2.90
                        [--dry-run]

--from is optional: without it the newest version that is not READY_FOR_SALE is
used. Only a summary prints to stdout (the workflow tees it into the job
summary); detail goes to stderr.
"""
import argparse
import base64
import os
import sys
import time

import jwt
import requests

BASE = "https://api.appstoreconnect.apple.com"
EDITABLE_STATES = {
    "PREPARE_FOR_SUBMISSION",
    "DEVELOPER_REJECTED",
    "REJECTED",
    "METADATA_REJECTED",
    "INVALID_BINARY",
}
IN_REVIEW_STATES = {"WAITING_FOR_REVIEW", "IN_REVIEW"}
PLATFORMS = {"all": ["IOS", "MAC_OS"], "IOS": ["IOS"], "MAC_OS": ["MAC_OS"]}

KEY_P8 = os.environ.get("ASC_KEY_P8", "")
if KEY_P8 and not KEY_P8.lstrip().startswith("-----BEGIN"):
    KEY_P8 = base64.b64decode(KEY_P8).decode()
KEY_ID = os.environ["ASC_KEY_ID"]
ISSUER = os.environ["ASC_ISSUER_ID"]


def log(msg):
    print(f"[asc-rename-release] {msg}", file=sys.stderr)


def token():
    now = int(time.time())
    return jwt.encode({"iss": ISSUER, "iat": now, "exp": now + 600,
                       "aud": "appstoreconnect-v1"}, KEY_P8,
                      algorithm="ES256", headers={"kid": KEY_ID})


def api(method, path, params=None, body=None):
    for attempt in range(5):
        try:
            r = requests.request(
                method, BASE + path,
                headers={"Authorization": "Bearer " + token(),
                         "Content-Type": "application/json"},
                params=params, json=body, timeout=60)
            if r.status_code in (429, 500, 502, 503, 504):
                raise requests.HTTPError(f"transient {r.status_code}", response=r)
            return r
        except (requests.HTTPError, requests.ConnectionError, requests.Timeout) as e:
            transient = isinstance(e, requests.HTTPError) and getattr(e, "response", None) is not None \
                and e.response.status_code in (429, 500, 502, 503, 504)
            if attempt == 4 or not (transient or not isinstance(e, requests.HTTPError)):
                raise
            wait = 3 * (attempt + 1)
            log(f"transient error ({e}); retrying in {wait}s")
            time.sleep(wait)


def paged(path, params):
    out, url, p = [], path, params
    while True:
        r = api("GET", url, params=p)
        r.raise_for_status()
        d = r.json()
        out += d.get("data", [])
        nxt = (d.get("links") or {}).get("next")
        if not nxt:
            return out
        url, p = nxt.replace(BASE, ""), None


def versions_for(app, platform):
    return paged(f"/v1/apps/{app}/appStoreVersions",
                 {"filter[platform]": platform, "limit": 200})


def withdraw(app, platform, version_id):
    """Take a submitted version out of its review submission.

    Apple exposes this as deleting the version's review submission item (the
    "Remove from Review" button). If the submission can no longer be edited, the
    submission itself is cancelled instead.
    """
    subs = paged("/v1/reviewSubmissions",
                 {"filter[app]": app, "filter[platform]": platform,
                  "filter[state]": "WAITING_FOR_REVIEW,IN_REVIEW", "limit": 50})
    if not subs:
        subs = paged("/v1/reviewSubmissions",
                     {"filter[app]": app, "filter[platform]": platform, "limit": 50})
        subs = [s for s in subs if s["attributes"].get("state") in
                ("WAITING_FOR_REVIEW", "IN_REVIEW", "READY_FOR_REVIEW")]
    for sub in subs:
        items = paged(f"/v1/reviewSubmissions/{sub['id']}/items",
                      {"limit": 50, "include": "appStoreVersion"})
        for item in items:
            rel = (item.get("relationships") or {}).get("appStoreVersion") or {}
            linked = (rel.get("data") or {}).get("id")
            if linked != version_id:
                continue
            r = api("DELETE", f"/v1/reviewSubmissionItems/{item['id']}")
            if r.status_code in (200, 204):
                log(f"removed version from review submission {sub['id']}")
                return True
            log(f"could not delete submission item {item['id']} "
                f"({r.status_code}): {r.text[:200]}")
        r = api("PATCH", f"/v1/reviewSubmissions/{sub['id']}",
                body={"data": {"type": "reviewSubmissions", "id": sub["id"],
                               "attributes": {"canceled": True}}})
        if r.status_code in (200, 201):
            log(f"cancelled review submission {sub['id']}")
            return True
        log(f"could not cancel submission {sub['id']} "
            f"({r.status_code}): {r.text[:200]}")
    log("no review submission holding this version was found")
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--app", required=True)
    ap.add_argument("--platform", required=True, choices=sorted(PLATFORMS))
    ap.add_argument("--from", dest="src", default="",
                    help="version string to rename (blank = newest not on sale)")
    ap.add_argument("--to", default="", help="new version string, e.g. 2.90")
    ap.add_argument("--withdraw-only", action="store_true",
                    help="take the version out of review and stop (no rename)")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    if not args.withdraw_only and not args.to.strip():
        ap.error("--to is required unless --withdraw-only is used")

    target = args.to.strip()
    failures = 0

    for platform in PLATFORMS[args.platform]:
        versions = versions_for(args.app, platform)
        if args.src:
            mine = [v for v in versions
                    if v["attributes"]["versionString"] == args.src.strip()]
        else:
            mine = [v for v in versions
                    if v["attributes"].get("appStoreState") != "READY_FOR_SALE"]
            mine = mine[-1:] if mine else []

        if not mine:
            msg = f"{platform}: no version record to rename"
            log(msg)
            print(f"- {platform}: {msg}")
            continue

        ver = sorted(mine, key=lambda v: v["attributes"].get("createdDate", ""))[-1]
        old = ver["attributes"]["versionString"]
        state = ver["attributes"].get("appStoreState")

        if args.withdraw_only:
            if state not in IN_REVIEW_STATES:
                print(f"- {platform}: {old} is {state}, nothing to withdraw")
                continue
            if args.dry_run:
                print(f"- {platform}: would withdraw {old} ({state})")
                continue
            ok = withdraw(args.app, platform, ver["id"])
            if not ok:
                failures += 1
            print(f"- {platform}: {'withdrew' if ok else 'could not withdraw'} {old} ({state})")
            continue

        if old == target:
            # Renaming a record to the name it already has is the "take it back
            # out of review" switch: only the submission has to go.
            if state in IN_REVIEW_STATES and not args.dry_run:
                ok = withdraw(args.app, platform, ver["id"])
                if not ok:
                    failures += 1
                print(f"- {platform}: {'withdrew' if ok else 'could not withdraw'} {old} ({state})")
            else:
                print(f"- {platform}: already {target} ({state})")
            continue

        if state in IN_REVIEW_STATES:
            if args.dry_run:
                print(f"- {platform}: would withdraw {old} ({state}) and rename to {target}")
                continue
            if not withdraw(args.app, platform, ver["id"]):
                failures += 1
                print(f"- {platform}: could not withdraw {old} ({state}) from review")
                continue
            # the record flips to an editable state once it leaves the submission
            for _ in range(6):
                time.sleep(5)
                cur = api("GET", f"/v1/appStoreVersions/{ver['id']}")
                if cur.ok and cur.json()["data"]["attributes"].get("appStoreState") in EDITABLE_STATES:
                    break
            state = (cur.json()["data"]["attributes"].get("appStoreState")
                     if cur.ok else state)

        if args.dry_run:
            print(f"- {platform}: would rename {old} ({state}) -> {target}")
            continue

        r = api("PATCH", f"/v1/appStoreVersions/{ver['id']}",
                body={"data": {"type": "appStoreVersions", "id": ver["id"],
                               "attributes": {"versionString": target}}})
        if r.status_code in (200, 201):
            log(f"{platform}: renamed {old} ({state}) -> {target}")
            print(f"- {platform}: renamed {old} ({state}) -> {target}")
        else:
            failures += 1
            log(f"{platform}: PATCH failed ({r.status_code}): {r.text[:400]}")
            print(f"- {platform}: rename failed ({r.status_code}) {r.text[:200]}")

    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())