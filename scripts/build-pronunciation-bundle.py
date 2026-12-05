#!/usr/bin/env python3
"""Write the voice's correction tables into the app bundles.

The verse on screen keeps its printed spelling. The words handed to the device
voice are corrected first: the fixed respellings (Judaea, Sennacherib) and the
pinned IPA forms that say NAY-kid and ee-LY-juh whatever the letters suggest.
Those tables live in base44/shared/heteronyms.ts, the same ones the recorded
library is built from; Pronunciation.swift reads them from pronunciation.json
in the bundle's bible folder. This writes that file for every app that carries
the pass, so the corrections travel with the text.
"""
import json, re, io, os, glob

SRC = "base44/shared/heteronyms.ts"
OUT = ["ios/Watch/KJBWatch/bible/pronunciation.json",
       "ios/App/App/bible/pronunciation.json"]
REVISION = "h35"

def block(name):
    s = io.open(SRC, encoding="utf-8").read()
    i = s.index("const %s: Record<string, string> = {" % name)
    j = s.index("\n};", i)
    return s[i:j]

def entries(name):
    body = block(name)
    return dict(re.findall(r"^\s{2}([A-Za-z']+):\s*'([^']*)',?\s*$", body, re.M))

def main():
    respelled = {k.lower(): v for k, v in entries("RESPELL").items()}
    ipa = {k.lower(): v for k, v in entries("CORRECTED_IPA").items()}
    # The rest of what the main voice (ttsVerse) does, for the watch.
    voice = io.open("base44/functions/ttsVerse/entry.ts", encoding="utf-8").read()
    verbs = io.open("base44/shared/verbEndings.ts", encoding="utf-8").read()
    def table(src, start):
        i = src.index(start)
        body = src[src.index("{", i) + 1:src.index("\n};", i)]
        return {(a or c).lower(): d for a, c, d in
                re.findall(r"(?:'([^'\n]+)'|\b([A-Za-z]+))\s*:\s*'([^']*)'", body)}
    ipa.update(table(voice, "const IPA_NAMES"))
    plain = {k.replace("-", ""): v.lower() for k, v in table(voice, "const PRONOUNCE:").items()}
    eth = table(voice, "const ETH_SILENT_E")
    est = table(verbs, "const EST_VERBS")
    non_verbs = re.search(r"const NON_VERBS = /\^\(\?:([^)]*)\)\$/i", verbs).group(1).split("|")
    payload = {"respelled": respelled, "ipa": ipa, "revision": REVISION,
               "plain": plain, "eth": eth, "est": est, "nonVerbs": non_verbs}
    for path in OUT:
        if not os.path.isdir(os.path.dirname(path)):
            print("no folder:", path); continue
        io.open(path, "w", encoding="utf-8").write(
            json.dumps(payload, ensure_ascii=False, indent=1, sort_keys=True) + "\n")
        print("wrote", path, "| respellings", len(respelled), "| pinned IPA", len(ipa))
    # the same file for any other app that keeps its own bible folder
    for path in glob.glob("ios/*/bible/pronunciation.json"):
        if path not in OUT:
            io.open(path, "w", encoding="utf-8").write(
                json.dumps(payload, ensure_ascii=False, indent=1, sort_keys=True) + "\n")
            print("wrote", path)

main()
