#!/usr/bin/env python3
"""Generate native pronunciation bundles from the shared source (no network)."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "reports/pronunciation-audit/canonical-pronunciation-baseline.json"
OUT = [ROOT / "ios/Watch/KJBWatch/bible/pronunciation.json",
       ROOT / "ios/App/App/bible/pronunciation.json"]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify bundles instead of rewriting")
    args = parser.parse_args()
    if args.check:
        expected = json.loads(MANIFEST.read_text())
        raw = OUT[0].read_bytes()
        if hashlib.sha256(raw).hexdigest() != expected["bundleSha256"]:
            raise SystemExit("Native pronunciation bundle differs from the pinned canonical revision")
    else:
        raw = subprocess.check_output(
            ["node", "--experimental-strip-types", str(ROOT / "scripts/generate-pronunciation-bundle.ts")],
            cwd=ROOT,
        )
    bundle = json.loads(raw)
    if not bundle.get("approvedRules") or not bundle.get("approvedWords"):
        raise SystemExit("Generated bundle is missing listener-approved pronunciation decisions")
    for path in OUT:
        if args.check:
            if path.read_bytes() != raw:
                raise SystemExit(f"Pronunciation bundles differ: {path}")
        else:
            path.write_bytes(raw)
        print(f"{path.relative_to(ROOT)}: {bundle['revision']}, {len(bundle['ipa'])} IPA entries")

if __name__ == "__main__":
    main()
