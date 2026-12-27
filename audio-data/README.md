# Audio data (KJB Reader voice library)

Exported from the KJB Reader app database on 2026-12-27. This is the full voice
library: every recorded clip, every word timing, and the recording counters.

## Files

| Path | Contents |
|---|---|
| `clips/<BOOK>.json` | Every recorded clip for that book: `ref -> { url, voice, chars, hash, timing_version?, timing_error? }` |
| `timings/<BOOK>.json` | Word timings for that book: `ref -> { duration, hash, url, words: [[text, start, end], ...] }` |
| `stats.json` | Recording counters (the app's TtsStat rows) |

Totals: 106,898 clips, 115,328 timing rows across 68 book codes (Jude appears
under both `JDE` and `JUD`).

## Reference format (`ref`)

`BOOK:chapter:verse` with an optional revision suffix, e.g. `PSA:119:24:p18`.
Non-verse recordings use a label instead of a verse number:

- `PSA:3:sub` — Psalm superscription
- `COL:4:18:col` — epistle subscription / colophon
- `REV:22:21:end` — closing marker
- `GEN:0:title` / `MAT:0:title` — testament title pages
- `GEN:0:book-full` — book title announcement
- `PSA:23:chapter` — chapter number announcement

Higher revision suffixes (`:p18`, `:h40`) are newer takes of the same
recording. Audio files are 24 kHz 48 kbps mono MP3s stored on this repo's
GitHub release assets (URLs are in each clip entry).

## Editing

Edit any file here directly in GitHub (by hand, or with any AI tool that has
access to this repository). Editing files in this repository does not use
Base44 builder or chat credits. The pronunciation tables the recorder uses live
in `base44/shared/` (e.g. `speechText.ts`, `listenerOverrides.ts`).

The app's Listen player reads the live database copy; the same records are
exposed for editing through the app's MCP server (`query/update/create/delete`
for `ttsclip`, `audiotiming` and `ttsstat`).
