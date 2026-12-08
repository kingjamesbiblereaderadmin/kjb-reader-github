# What the recorded library uses for pronunciation

Checked 2026-12-08 against the code that actually voices the recordings.

The recorded clips are produced by `base44/functions/voiceToGithub/entry.ts`,
which calls `speechText()` in `base44/shared/speechText.ts`. That one function
decides every pronunciation in the library, so the list below is the whole
story, not a sample.

## From Wiktionary (CC BY-SA 4.0)

| What | Where | Used in recordings |
| --- | --- | --- |
| 22 Hebrew stanza names, ALEPH to TAU, each with entry and revision | `base44/shared/stanzaPronunciations.ts` | Yes, via `normalizeSpeechText.ts`, in the Psalm 119 stanzas |

That is the only Wiktionary-sourced pronunciation in the recorded audio. The
revisions are listed for readers on the Credits page
(`src/components/credits/wiktionaryStanzaSources.js`).

## Not from Wiktionary (KJB Reader's own respellings)

| What | Count | Where |
| --- | --- | --- |
| Word respellings (Enos, Methuselah, Hezekiah, Sennacherib …) | 201 | `PRONOUNCE` in `base44/shared/speechText.ts` |
| Context rules for words the AV spells alike (read, lead, bow, sow, tear, wound, learned, blessed, cursed) | 22 entries plus the part-of-speech branches | `RESPELL` and `say()` in `base44/shared/heteronyms.ts` |
| Written syllable breaks for -eth verbs | 154 | `ETH_SILENT_E` in `base44/shared/speechText.ts` |
| General -eth and -est splitting | rule | `base44/shared/verbEndings.ts` |
| Dictionary IPA pins | 0 | `IPA_NAMES` in `base44/shared/speechText.ts` is empty |

Because `IPA_NAMES` is empty, no recorded verse carries a phoneme tag. A word
is either respelled by the tables above or read off its printed letters, which
is how names outside the list come out wrong.

## Not used for the recordings

`base44/functions/ttsVerse/entry.ts` holds 68 IPA pins written against the
British (RP) entry on Wiktionary. That function voices verses the library has
no clip for, and generation in it is currently switched off, so those pins do
not reach the recorded library.

## Effect on re-recording

A verse is only voiced again when its text matches a revision in
`pronunciationRevision.js` / `applyHeteronyms()`. Changing a respelling without
naming a revision leaves the old clip in place, which is why some fixes looked
applied but were never heard.
