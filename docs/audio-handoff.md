# KJB Reader — text, audio, settings and known errors handoff

Checked 2026-12-26.

## 1. Full text, split by verse

The authoritative text is the Pure Cambridge Edition (PCE) source, 66 books, 1,189 chapters, 31,102 verses.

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
- **Printed furniture** (also packaged in `public/kjb-audio-handoff.zip`): 2 testament title pages, 66 printed book titles, `CHAPTER N` / `PSALM N` headings, 116 Psalm superscriptions, 14 epistle colophons, 22 Psalm 119 stanza names, 2 end markers ("The End of the Prophets", "The End").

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

Recent clips (from `TtsClip`, voice `en-GB-RyanNeural`):

| Ref | URL |
|---|---|
| 1TH:3:2:p18 | https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/clips-1TH/1TH_3_2_p18.mp3 |
| COL:4:10:p18 | https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/clips-COL/COL_4_10_p18.mp3 |
| COL:4:11:p18 | https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/clips-COL/COL_4_11_p18.mp3 |
| COL:3:22:p18 | https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/clips-COL/COL_3_22_p18.mp3 |
| EPH:6:6:p18 | https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/clips-EPH/EPH_6_6_p18.mp3 |

Full URL index (public, unauthenticated): `https://kingjamesbiblereader.base44.app/functions/audioIndex`
returns `{ count, books: { GEN: { "1:1": "<mp3 url>", ... } }, notes: { "PSA:3:sub": "<url>", ... } }`.

Timestamp rows live in the `AudioTiming` entity (also readable publicly). Fields: `ref`, `chapter_key`, `voice`, `audio_hash`, `audio_url`, `duration`, `words: [{ text, start, end }]` (seconds).

Example rows:

```json
{
  "ref": "PSA:28:4",
  "chapter_key": "PSA:28",
  "voice": "en-GB-RyanNeural",
  "audio_url": "https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/clips-PSA-2/PSA_28_4_p16.mp3",
  "duration": 7.944,
  "words": [
    { "text": "Give", "start": 0.19, "end": 0.43 },
    { "text": "them", "start": 0.43, "end": 0.55 },
    { "text": "according", "start": 0.55, "end": 0.99 },
    { "text": "to", "start": 0.99, "end": 1.07 },
    { "text": "their", "start": 1.07, "end": 1.23 },
    { "text": "deeds,", "start": 1.23, "end": 1.71 }
  ]
}
```

```json
{
  "ref": "JUD:1:24",
  "chapter_key": "JUD:1",
  "voice": "en-GB-RyanNeural",
  "audio_url": "https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/clips-JDE/JUD_1_24_p16.mp3",
  "duration": 7.464,
  "words": [
    { "text": "Now", "start": 0.19, "end": 0.59 },
    { "text": "unto", "start": 0.59, "end": 0.87 },
    { "text": "him", "start": 0.87, "end": 0.99 },
    { "text": "that", "start": 0.99, "end": 1.23 },
    { "text": "is", "start": 1.23, "end": 1.39 },
    { "text": "able", "start": 1.39, "end": 1.63 }
  ]
}
```

## 3. Settings and SSML used to generate the audio

**Service:** Azure AI Speech, region `southeastasia`, secret name `Azure`, endpoint
`https://southeastasia.tts.speech.microsoft.com/cognitiveservices/v1`.

**Output:** `audio-24khz-48kbitrate-mono-mp3`, `xml:lang="en-GB"`.

**Library voice:** every one of the 106,898 stored `TtsClip` rows uses `en-GB-RyanNeural`. There are zero `en-GB-SoniaNeural` clips and zero `p65` / `p66` clips. The newest clip was created 2026-12-10 (recording paused since then), so the whole library is plain single-voice Ryan narration: no tone prosody, no speaker voice switching.

**Code state (not in the library):** `base44/shared/verseTone.ts` and `speechSsml.ts` still contain clause-level `<prosody>` cues (`TONE_REVISION = 'p65'`) and mid-verse switching to `en-GB-SoniaNeural` for quoted women (`WOMAN_REVISION = 'p66'`). Those landed 2026-12-19, after recording paused, and no clip uses them. `voiceToGithub` also calls `synthesizeSpeech(text, voice, ipa)` without a `ref`, so ref-based speaker switching would not apply there anyway; `ttsBulk` and `pendingRecordings` pass `ref`.

**Recorder:** `base44/functions/voiceToGithub/entry.ts` (called every 30 min by `.github/workflows/record-bible-audio.yml`, 20 lines in flight, 820 ms between GitHub uploads, lock `record_lock`). Uses `base44/shared/azureSpeech.ts` → `synthesizeSpeech`.

**Speech text pipeline** (`base44/shared/speechText.ts` → `speechText()`):
1. `normalizeSpeechText` — strips `[brackets]`/`¶`, repairs U+FFFD apostrophes and ligatures.
2. `applyHeteronyms` — context rules for read, lead, bow, sow, tear, wound, learned, blessed, cursed, etc.
3. `respell` — legacy `PRONOUNCE` respelling table (skipped for words that have an IPA pin).
4. `splitEth` / `splitEstVerbs` / `splitPastSt` / `splitEndingVowel` — syllable breaks for `-eth`, `-est`, `-ed`, final vowels.
5. `IPA_NAMES` — merged IPA table (Common names, spoken-name corrections, Wiktionary Hebrew/archaic/Greek, reviewed names, `-ed` syllable, short-a, sense readings, listener-reported fixes, derived plural forms). Every pinned word is sent as a `<phoneme>` tag.

**SSML builder:** `base44/shared/speechSsml.ts` (`buildSsml(text, voice, ipa, ref)`):
- wraps pinned words as `<phoneme alphabet="ipa" ph="…">word</phoneme>`
- applies approved pronunciation text fixes
- special `<sub alias="…">accursed</sub>` handling
- also contains clause-level `<prosody contour="…" pitch="…" rate="…">` tone cues and mid-verse `<voice>` switching to `en-GB-SoniaNeural` for direct speech — none of the stored recordings use these (see "Code state" above)

Template used for the stored clips (plain Ryan with phoneme pins):

```xml
<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-GB'>
  <voice name='en-GB-RyanNeural'>
    And <phoneme alphabet="ipa" ph="dʒɪˈhəʊvə">Jehovah</phoneme> said unto Moses,
  </voice>
</speak>
```

**Admin pronunciation audition:** `testPronunciation` uses `en-US-RyanMultilingualNeural` at rate `0.85` with `<lang xml:lang="en-GB">` — a different voice from the recorded library.

**IPA paste tester:** `speakIpa` sends each whitespace token in `<phoneme alphabet="ipa">`, voice `en-GB-RyanNeural` (uk) / `en-US-GuyNeural` (us), same region and output format.

## 4. Errors noticed

Current pipeline state (from `TtsStat` rows):

- `record_pause` row present (book `"1"`, updated 2026-12-10): recording/backfill is paused pending a publish signal.
- `names_remaining` = 30; `pins_queue` stopped at `1TI`; `plain_queue` empty; `library` counter 31,072 of 31,102.
- `spend` counter last updated 2026-12-07; `gh_quota` row exists (GitHub rate limit hit).

Known defects and open items:

1. **Pronunciation baseline restored to p10** (commit `45b6ebea`, 9,158 IPA entries). Later changes (Selah, favour, doeth, cometh, bade, etc.) are preserved in backup, not in the active baseline.
2. **Cached/offline/CDN recordings are not guaranteed to be synthesized under p10**; no audio regeneration was run after the restore.
3. **Conflicting or pending approvals:** esteem/esteemed/estimation conflicts, Gomorrah/Gomorrha, Sabaoth correction, calve/calveth bypass conflict, wilderness `deserts` IPA, bade retest, tithe family.
4. **Recorded-library source gaps:** 193 PCE words have no dictionary or respelling reading (e.g. lehem, shemesh, saidst, threshingfloor, sarea, musick, nechoh, happuch, rabbim, heretick) and are read off their letters.
5. **Damaged-source clips:** verses voiced from mis-decoded text (æ ligature in Cæsar/Judæa, colophon swallowed at book ends) are listed in `SPEECH_FIX_REFS` in `ttsVerse/entry.ts` and need re-voicing; Psalm 38:1 was heard as "hottest".
6. **Stale clip URLs:** some `TtsClip` rows point at the retired external clip host; `clipUrlUsable()` treats them as cache misses.
7. **GitHub release 1,000-asset limit** was hit for Matthew, Luke and Acts before multi-release parts were added; some clips failed silently under the old scheme.
8. **Device-voice tester (PhoneticReader):** browser `speechSynthesis` cannot read IPA; it uses respelling approximations. "live goat" was read "laive", and pasted IPA sounded spelled out. Pasted IPA now uses Azure `speakIpa` phonemes; word-by-word device voice still relies on the respelling.
9. **Admin audition voice mismatch:** `testPronunciation` uses `en-US-RyanMultilingualNeural`, not `en-GB-RyanNeural`.
10. **Audit voice/format note:** `ttsVerse` generation is disabled (410); playback uses only the stored library.
11. **Workspace integration credits** were noted as exhausted until 2026-12-18; status after that date has not been re-checked.
