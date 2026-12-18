#!/usr/bin/env python3
"""Pin both native bundles to the owner's saved p10 snapshot (no network)."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "reports/pronunciation-audit/audio-pronunciation-snapshot-45b6ebea.json"
OUT = [ROOT / "ios/Watch/KJBWatch/bible/pronunciation.json",
       ROOT / "ios/App/App/bible/pronunciation.json"]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify bundles instead of rewriting")
    args = parser.parse_args()
    raw = SOURCE.read_bytes()
    snapshot = json.loads(raw)
    if snapshot.get("revision") != "p10" or len(snapshot.get("ipa", {})) != 9158:
        raise SystemExit("Unexpected p10 snapshot; refusing to change pronunciation bundles")
    for path in OUT:
        if args.check:
            if path.read_bytes() != raw:
                raise SystemExit(f"Pronunciation bundle differs from p10: {path}")
        else:
            path.write_bytes(raw)
        print(f"{path.relative_to(ROOT)}: p10, 9158 IPA entries")

if __name__ == "__main__":
    main()
