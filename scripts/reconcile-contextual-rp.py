"""Compare actual contextual speech IPA with independent saved dictionary evidence.

A phoneme match is not a proof of grammatical sense, and an RP/UK label is
not a device playback result. Retain every group, reference and source gap.
No network calls, no new pronunciation approvals, and no changes to Bible text.
"""
import collections
import json
import re
import sys
import unicodedata
from pathlib import Path

STRICT = re.compile(r"\b(?:RP|Received Pronunciation)\b", re.I)
UK = re.compile(r"\b(?:UK|British|Southern England)\b", re.I)

def ipa_key(value):
    # Compare only conventional transcription separators/glyphs. Never remove
    # vowel length, stress, consonants, or phonemic contrasts.
    return unicodedata.normalize("NFC", value.strip().strip("/[]")).replace(".", "").replace("g", "ɡ")

def broad_ipa_key(value):
    # Compare broad English phonemes separately from exact transcription.
    # Latin r is conventional English IPA shorthand for the approximant;
    # tie bars and these narrow allophonic marks do not change phoneme identity.
    # Never strip length, lexical stress, or a vowel/consonant contrast.
    return ipa_key(value).translate(str.maketrans({
        "r": "ɹ", "͡": "", "͜": "", "̯": "", "ʰ": "", "̠": "", "ʷ": ""
    }))

def candidate_readings(record):
    strict, british, other = set(), set(), set()
    for entry in record.get("entries", []):
        for reading in entry.get("rp", []):
            label = reading.get("accent", "")
            values = {ipa_key(v) for v in reading.get("ipa", []) if v}
            if STRICT.search(label):
                strict.update(values)
            elif UK.search(label):
                british.update(values)
            else:
                other.update(values)
    return strict, british, other

def assess(group, record):
    if record is None:
        return "missing-evidence-record", [], [], []
    strict, british, other = candidate_readings(record)
    if not group.get("ipa"):
        status = "actual-ipa-not-pinned"
    elif not strict and not british:
        status = "no-confirmed-rp-or-uk-label"
    elif ipa_key(group["ipa"]) in strict:
        status = "rp-phoneme-match-sense-unverified"
    elif ipa_key(group["ipa"]) in british:
        status = "uk-phoneme-match-sense-unverified"
    elif broad_ipa_key(group["ipa"]) in {broad_ipa_key(v) for v in strict}:
        status = "rp-broad-notation-match-sense-unverified"
    elif broad_ipa_key(group["ipa"]) in {broad_ipa_key(v) for v in british}:
        status = "uk-broad-notation-match-sense-unverified"
    else:
        status = "actual-ipa-differs-from-labelled-evidence"
    return status, sorted(strict), sorted(british), sorted(other)

def main():
    coverage = json.loads(Path(sys.argv[1]).read_text())
    evidence = json.loads(Path(sys.argv[2]).read_text())
    contextual = coverage["contextual"]
    assert (coverage["books"], coverage["chapters"], coverage["verses"]) == (66, 1189, 31102)
    group_counts, occurrence_counts = collections.Counter(), collections.Counter()
    groups = []
    for group in contextual["groups"]:
        record = evidence.get(group["word"])
        status, strict, british, other = assess(group, record)
        assert len(group["refs"]) == group["occurrences"]
        group_counts[status] += 1
        occurrence_counts[status] += group["occurrences"]
        groups.append({**group, "semantic_status": group["status"],
                       "evidence_status": status, "source_rp_ipa": strict,
                       "source_uk_ipa": british, "source_other_labelled_ipa": other,
                       "source_url": record.get("url") if record else None,
                       "source_fetched": record.get("fetched") if record else None,
                       "source_record_status": record.get("status") if record else None,
                       "source_entries": record.get("entries", []) if record else [],
                       "pronunciation_verified": False})
    assert sum(occurrence_counts.values()) == contextual["alignedOccurrences"]
    assert sum(occurrence_counts.values()) + contextual["unalignedOccurrences"] == coverage["occurrences"]
    summary = {"books": coverage["books"], "occurrences": coverage["occurrences"],
               "source_records": len(evidence), "group_counts": dict(group_counts),
               "occurrence_counts": dict(occurrence_counts),
               "unaligned_occurrences": contextual["unalignedOccurrences"],
               "semantic_classification_complete": False, "device_playback_verified": False,
               "pronunciation_verified": False}
    Path(sys.argv[3]).write_text(json.dumps({"summary": summary, "groups": groups,
        "alignment_exceptions": contextual["alignmentExceptions"]}, ensure_ascii=False))
    print("FULL_PCE_RP_RECONCILIATION", json.dumps(summary, ensure_ascii=False))

if __name__ == "__main__":
    # Check that accent and sense are not silently conflated.
    sample = {"entries": [{"rp": [{"accent": "Received Pronunciation", "ipa": ["/ˈkɒn.dʌkt/"]},
                                   {"accent": "UK", "ipa": ["/kənˈdʌkt/"]}]}]}
    assert assess({"ipa": "kənˈdʌkt"}, sample)[0] == "uk-phoneme-match-sense-unverified"
    assert assess({"ipa": "ˈkɒndʌkt"}, sample)[0] == "rp-phoneme-match-sense-unverified"
    assert assess({"ipa": "kənˈdʊkt"}, sample)[0] == "actual-ipa-differs-from-labelled-evidence"
    assert assess({"ipa": None}, sample)[0] == "actual-ipa-not-pinned"
    assert assess({"ipa": "kənˈdʌkt"}, None)[0] == "missing-evidence-record"
    assert broad_ipa_key("pʰɑːs") == broad_ipa_key("pɑːs")
    assert broad_ipa_key("pæs") != broad_ipa_key("pɑːs")
    assert broad_ipa_key("ˈd͡ʒɒn") == broad_ipa_key("ˈdʒɒn")
    main()
