#!/usr/bin/env python3
"""Write the device voice's pronunciation tables into the app bundles.

The verse on screen keeps its printed spelling; the words handed to the device
voice are corrected first. Those tables live in the app (base44/shared:
speechText.ts, heteronyms.ts, verbEndings.ts), the same ones the recorded
library is spoken from, so this fetches them from the app's own endpoint rather
than parsing the TypeScript here. One source, one set of readings, no second
copy to drift: the endpoint imports those tables directly.

    python3 scripts/build-pronunciation-bundle.py

Writes ios/Watch/KJBWatch/bible/pronunciation.json, which the watch, Apple TV
and visionOS apps all bundle (their project files point at that folder), and
ios/App/App/bible/pronunciation.json beside it.
"""
import json
import os
import urllib.request

URL = "https://kingjamesbiblereader.base44.app/functions/pronunciationBundle"
OUT = ["ios/Watch/KJBWatch/bible/pronunciation.json",
       "ios/App/App/bible/pronunciation.json"]


def main():
    with urllib.request.urlopen(URL, timeout=60) as response:
        tables = json.load(response)
    if not tables.get("ipa"):
        raise SystemExit("the app returned no IPA; nothing written")
    body = json.dumps(tables, ensure_ascii=False, indent=1, sort_keys=True) + "\n"
    for path in OUT:
        folder = os.path.dirname(path)
        if not os.path.isdir(folder):
            print("no folder:", path)
            continue
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(body)
        print("wrote", path,
              "| ipa", len(tables["ipa"]),
              "| respelled", len(tables["respelled"]),
              "| plain", len(tables["plain"]))


main()