# KJB Reader — text, audio, settings and known errors handoff

Packaged 2026-12-26.

## Contents

- `1-text/bible-verses.json` — full Pure Cambridge Edition Bible, split by verse, with all printed furniture.
  Shape: `{ source, counts, testaments: { old, new }, books: [{ abbr, name, full, printedTitle, printedTitleLines, testament, chapters: [{ chapter, heading, superscription?, verses: [{ verse, text, stanza? }], colophon?, endMarker? }] }] }`
  66 books, 1,189 chapters, 31,102 verses, 116 Psalm superscriptions, 14 colophons, 22 Psalm 119 stanzas, 2 end markers.
- `1-text/bible-verses.txt` — one verse per line: `Book Chapter:Verse Text`; superscriptions and stanza names appear as extra lines labelled with their verse; colophons and end markers end with `# text`.
- `1-text/bible-full-reading.txt` — the whole Bible in reading order: Old Testament title page, each book's printed title, `CHAPTER N` / `PSALM N` headings, superscriptions, stanza names, verses, colophons, the New Testament title page, end markers.
- `1-text/furniture.json` — the printed furniture as maps: testament title pages, book titles (printed and short), superscriptions, colophons, Psalm 119 stanzas, end markers, chapter heading format.
- `2-audio/clips/` — three real clips from the recorded library (24 kHz, 48 kbps mono MP3).
- `2-audio/timings/` — two real word-timing files (`{ ref, chapter_key, voice, audio_hash, audio_url, duration, words:[{text,start,end}] }`).
- `2-audio/clips.json` — clip list with refs, URLs, voice, and library counters.
- `3-settings/settings-and-ssml.md` — Azure voice settings, text pipeline, and SSML builder details.
- `3-settings/example-ssml.xml` — representative SSML structure sent to Azure.
- `4-errors/errors.md` — current pipeline state and known errors.

## 1. Full text, split by verse

The authoritative text is the Pure Cambridge Edition (PCE) source, 66 books, 1,189 chapters, 31,102 verses.

The package carries the printed furniture as well: both testament title pages, all 66 printed book titles, `CHAPTER N` / `PSALM N` headings, 116 Psalm superscriptions, 14 epistle colophons, the 22 Psalm 119 Hebrew stanza names (ALEPH to TAU), and the two end markers ("The End of the Prophets", "The End").

- **One verse per line, plain text (ASCII):**
  `https://kingjamesbiblereader.base44.app/functions/exportBibleText`
  Format: `Book Chapter:Verse Text`. Psalm superscriptions and stanza headings appear as extra lines labelled with their verse; colophons are lines ending `# text`.
- **Raw PCE source (Windows-1252):** `https://kingjamesbiblereader.com/bible.txt`
  (also served at `/pce-bible.txt`). Chapter headings and verse numbers are inline; verse 1 is unnumbered; `¶` marks paragraphs and `[brackets]` mark italic supplied words.
- **Per-chapter JSON:** POST `https://kingjamesbiblereader.base44.app/functions/bibleApi`
  body `{"action":"getChapter","book":"Genesis","chapter":1}` →
  `{ "verses": [ { "verse": 1, "text": "IN the beginning God created the heaven and the earth." }, ... ], "colophon": "..." }`
- **Per-book JSON in the repo (already split by verse):** `ios/Watch/KJBWatch/bible/<ABBR>.json`
  Array of chapters; each chapter is an array of `{ "n": verseNumber, "t": text }`. 66 book files plus `frontmatter.json`, `books.json`, `gospel.json`.

Example (Genesis 1:1–3):

```
Genesis 1:1 IN the beginning God created the heaven and the earth.
Genesis 1:2 And the earth was without form, and void; and darkness [was] upon the face of the deep. And the Spirit of God moved upon the face of the waters.
Genesis 1:3 And God said, Let there be light: and there was light.
```

## 2. Sample audio files and timestamp files

Library state: 106,898 `TtsClip` rows, 115,328 `AudioTiming` rows, `library` counter 31,072 of 31,102 verses voiced.

Audio files are 24 kHz, 48 kbps mono MP3 on GitHub release assets:
`https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/<clips-BOOK>[/-part]/<BOOK>_<chapter>_<verse>_<revision>.mp3`

Included clips:

| Ref | File | URL |
|---|---|---|
| 1TH:3:2:p18 | clips/1TH_3_2_p18.mp3 | https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/clips-1TH/1TH_3_2_p18.mp3 |
| COL:4:10:p18 | clips/COL_4_10_p18.mp3 | https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/clips-COL/COL_4_10_p18.mp3 |
| PSA:28:4 | clips/PSA_28_4_p16.mp3 | https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/clips-PSA-2/PSA_28_4_p16.mp3 |
| JUD:1:24 | (timing only) | https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/clips-JDE/JUD_1_24_p16.mp3 |

Timing rows live in the `AudioTiming` entity. Fields: `ref`, `chapter_key`, `voice`, `audio_hash`, `audio_url`, `duration`, `words: [{ text, start, end }]` (seconds). Two full rows are in `2-audio/timings/`.

Full URL index (public, unauthenticated): `https://kingjamesbiblereader.base44.app/functions/audioIndex`
returns `{ count, books: { GEN: { "1:1": "<mp3 url>", ... } }, notes: { "PSA:3:sub": "<url>", ... } }`.

## 3. Settings and SSML used to generate the audio

See `3-settings/settings-and-ssml.md` and `3-settings/example-ssml.xml`.

## 4. Errors noticed

See `4-errors/errors.md`.
