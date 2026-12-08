# What the recorded library uses for pronunciation

Checked 2026-12-08 against the code that actually voices the recordings.

The recorded clips are produced by `base44/functions/voiceToGithub/entry.ts`,
which calls `speechText()` in `base44/shared/speechText.ts` and then
`synthesizeSpeech()` in `base44/shared/azureSpeech.ts`. Wiktionary is now the
first source: a word in `base44/shared/wiktionaryIpa.ts` keeps its printed
spelling and is sent to the engine as an IPA phoneme tag.

## From Wiktionary

| What | Where | In the recordings |
| --- | --- | --- |
| 17 corrected words, each with entry and revision | `base44/shared/wiktionaryIpa.ts` | Yes, as IPA phoneme tags |
| 22 Hebrew stanza names, ALEPH to TAU | `base44/shared/stanzaPronunciations.ts` | Yes, via `normalizeSpeechText.ts`, in Psalm 119 |

The 17 words: baal, doth, ephod, hallowed, jubile, maketh, omer, pharaoh,
phoebe, saith, selah, shew, shewn, shibboleth, sojourn, sojourner, teraphim.

Selection rule: where an entry prints several British (RP) or UK
transcriptions, the first one printed is used. The tie bar (U+0361) is dropped
and ɹ is written r for the speech engine; nothing else is altered.

## Not from Wiktionary

| What | Count | Where |
| --- | --- | --- |
| Corrected words with no Wiktionary pronunciation at all | 204 of 221 | `PRONOUNCE` in `base44/shared/speechText.ts` |
| Context rules for words the AV spells alike | 22 entries plus part-of-speech branches | `RESPELL` and `say()` in `base44/shared/heteronyms.ts` |
| Written syllable breaks for -eth verbs | 154 | `ETH_SILENT_E` in `base44/shared/speechText.ts` |
| General -eth and -est splitting | rule | `base44/shared/verbEndings.ts` |

The 204 are the real limit, not a shortcut. Enos has no pronunciation section
on Wiktionary, and Methuselah is marked `{{rfp|en}}` (request for
pronunciation), so both keep the app's own respelling. The same is true of
Hezekiah, Sennacherib, Nebuchadnezzar, Melchizedek, Zerubbabel, Mephibosheth and
Jehoshaphat, among others.

## Cache and re-recording

A clip's key is the verse reference (`BOOK:CH:V:p3`), not its text, so changing
a pronunciation never invalidates audio already recorded. The Wiktionary values
apply to clips made from now on. An earlier verse is only voiced again when its
clip is removed or its key changes.

## Not used for the recordings

`base44/functions/ttsVerse/entry.ts` holds 68 IPA pins. That function voices
verses the library has no clip for, and generation in it is currently switched
off, so those pins do not reach the recorded library.
