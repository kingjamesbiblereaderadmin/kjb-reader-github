#!/usr/bin/env python3
"""Summarise KJB Reader Apple Watch speech/highlight timing logs.

Export the device console from Xcode/Console to a text file, then run:
  python3 scripts/analyze_watch_speech_log.py WatchSpeech.log
"""
from __future__ import annotations

import argparse
import re
import statistics
from pathlib import Path

PREFIX = "KJB_WATCH_DIAG|"
LINE = re.compile(r"KJB_WATCH_DIAG\|([0-9]+(?:\.[0-9]+)?)\|([^|]+)\|(.*)$")


def percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, round((len(ordered) - 1) * p))]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("log", type=Path, help="Exported Apple Watch device log")
    args = parser.parse_args()
    if not args.log.is_file():
        parser.error(f"Log file not found: {args.log}")

    events: list[tuple[float, str, str]] = []
    for line in args.log.read_text(errors="replace").splitlines():
        match = LINE.search(line)
        if match:
            events.append((float(match.group(1)), match.group(2), match.group(3)))

    if not events:
        print("ERROR: No KJB_WATCH_DIAG events found.")
        print("Check that this build contains diagnostics and that the exported log")
        print("covers the playback session (search the raw log for KJB_WATCH_DIAG).")
        return 2

    events.sort(key=lambda item: item[0])
    by_name: dict[str, list[tuple[float, str]]] = {}
    for stamp, name, detail in events:
        by_name.setdefault(name, []).append((stamp, detail))

    def first(name: str) -> float | None:
        return by_name[name][0][0] if name in by_name else None

    def elapsed(a: str, b: str) -> float | None:
        start, end = first(a), first(b)
        return None if start is None or end is None else (end - start) * 1000

    print("KJB READER — WATCH SPEECH DIAGNOSTIC")
    print(f"Trace events: {len(events)}")
    print(f"Callback arrivals: {len(by_name.get('callback_received', []))}")
    print(f"Callbacks applied: {len(by_name.get('callback_applied', []))}")
    print(f"Callbacks coalesced: {len(by_name.get('callback_coalesced', []))}")
    print(f"Out-of-order callbacks: {len(by_name.get('callback_out_of_order', []))}")

    for label, a, b in [
        ("Plan construction", "startup_begin", "plan_ready"),
        ("Start to AV speech start", "startup_begin", "voice_started"),
        ("Plan ready to AV speech start", "plan_ready", "voice_started"),
    ]:
        value = elapsed(a, b)
        print(f"{label}: {value:.1f} ms" if value is not None else f"{label}: unavailable")

    lags = []
    for _, detail in by_name.get("callback_applied", []):
        m = re.search(r"lagMs=([0-9.]+)", detail)
        if m:
            lags.append(float(m.group(1)))
    if lags:
        print("\nMain-thread delivery delay (callback arrival → applied):")
        print(f"  mean {statistics.mean(lags):.1f} ms | p95 {percentile(lags, .95):.1f} ms | max {max(lags):.1f} ms")
        if max(lags) >= 250:
            print("  FINDING: severe callback delivery backlog (at least one delay ≥250 ms).")
        elif percentile(lags, .95) >= 100:
            print("  FINDING: callback delivery is frequently delayed (p95 ≥100 ms).")
        else:
            print("  FINDING: callback delivery delay is not obviously the main bottleneck.")
    else:
        print("\nMain-thread delivery delay: unavailable (no applied callback timings).")

    # Correlate each requested verse offset with the next actual TextRenderer draw.
    rendered_by_verse: dict[int, list[float]] = {}
    for stamp, detail in by_name.get("line_rendered", []):
        match = re.search(r"verse=(\\d+)", detail)
        if match:
            rendered_by_verse.setdefault(int(match.group(1)), []).append(stamp)
    render_delays = []
    for target_stamp, detail in by_name.get("highlight_target", []):
        match = re.search(r"kind=verse\\((\\d+)\\).*offset=(\\d+)", detail)
        if not match:
            continue
        verse_number = int(match.group(1))
        next_draw = next((stamp for stamp in rendered_by_verse.get(verse_number, [])
                          if stamp >= target_stamp), None)
        if next_draw is not None:
            render_delays.append((next_draw - target_stamp) * 1000)
    if render_delays:
        print("\\nHighlight target → TextRenderer draw:")
        print(f"  samples {len(render_delays)} | mean {statistics.mean(render_delays):.1f} ms | p95 {percentile(render_delays, .95):.1f} ms | max {max(render_delays):.1f} ms")
        if percentile(render_delays, .95) >= 150:
            print("  FINDING: SwiftUI/TextRenderer is taking noticeably long to draw updated highlight targets.")
    else:
        print("\\nHighlight target → TextRenderer draw: unavailable (no matching line-render events).")

    arrivals = [t for t, _ in by_name.get("callback_received", [])]
    gaps = [(b - a) * 1000 for a, b in zip(arrivals, arrivals[1:])]
    if gaps:
        print(f"Speech callback arrival gaps: mean {statistics.mean(gaps):.1f} ms | max {max(gaps):.1f} ms")
        if max(gaps) >= 500:
            print("  FINDING: AVSpeechSynthesizer callback stream itself has a large gap (≥500 ms).")

    transitions = by_name.get("cue_changed", [])
    first_verse = next(((t, d) for t, d in transitions if "kind=verse(" in d), None)
    if first_verse and first("voice_started") is not None:
        print(f"First verse cue after voice start: {(first_verse[0] - first('voice_started')) * 1000:.1f} ms")
        print(f"First verse cue: {first_verse[1]}")
    else:
        print("First verse cue after voice start: unavailable")

    print("\nCue transitions:")
    if transitions:
        for stamp, detail in transitions[:20]:
            print(f"  +{(stamp - events[0][0]) * 1000:8.1f} ms  {detail}")
        if len(transitions) > 20:
            print(f"  ... {len(transitions) - 20} more")
    else:
        print("  None recorded.")

    print("\nInterpretation:")
    if lags and max(lags) >= 250:
        print("- The Watch main queue is applying speech positions late; investigate UI/layout/scroll workload.")
    elif gaps and max(gaps) >= 500:
        print("- Speech callbacks are arriving irregularly before UI application; investigate synthesizer/startup timing.")
    elif lags:
        print("- Callback delivery looks reasonably current. The remaining lag may be in SwiftUI text rendering or scrolling, which requires a screen/layout trace.")
    print("- This report measures callback delivery and cue transitions; it does not claim to measure pixels actually presented on screen.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
