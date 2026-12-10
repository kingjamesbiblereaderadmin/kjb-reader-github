# KJB Reader pronunciation source policy

Checked 2026-12-10 against the current shared speech pipeline in
`base44/shared/speechText.ts`.

## Approved dictionary source

**Wiktionary is the only dictionary source currently approved for sourced
English IPA.** Entries retain their page title and revision so the reading can
be traced to the exact source. The active Wiktionary tables are:

- `wiktionaryIpa.ts` — English IPA for words and names.
- `wiktionaryReviewedNames.ts` — reviewed English name entries.
- `wiktionaryGreekNames.ts` — New Testament Greek-form names, using their own
  English Wiktionary entries rather than borrowing a different name's reading.
- `wiktionaryArchaic.ts` — archaic and uncommon Bible vocabulary.
- `stanzaPronunciations.ts` — the Psalm 119 Hebrew stanza names.

The app applies only the documented speech-engine normalizations to sourced
IPA: remove the tie bar (U+0361) and write `ɹ` as `r`. It does not derive a
Bible-name pronunciation from another language's IPA or from a similarly
spelled name.

The registered-name audit covers 2,993 name forms. Its 2026-12-09 Wiktionary
snapshot found 211 entries with usable English IPA; 198 of those were marked
as English proper nouns. The active tables now cover 196 of those 198 proper-
noun candidates. Baruch and Michal remain held for manual review because their
listed transcriptions contain sounds or notation that need a separate
speech-engine compatibility check. The source audit is a dictionary lookup,
not proof that the entry refers to the exact biblical person or place, nor
human approval of the resulting audio.

## App-authored fallbacks

The following are not dictionary sources and must never be labelled as
Wiktionary-sourced or pronunciation-verified:

- `PRONOUNCE` and the `bibleNameReadings*.ts` tables: syllable respellings
  retained for names for which the active Wiktionary tables do not supply a
  usable reading.
- `commonNameReadings.ts` and `spokenNameCorrections.ts`: app-authored
  phoneme fallbacks.
- `heteronyms.ts`, `verbEndings.ts`, and related sense rules: language and
  grammar handling, not dictionary evidence.

Wiktionary IPA tables are merged after the app-authored fallback tables, so a
sourced Wiktionary pronunciation takes priority for the same token. The printed
PCE spelling is not changed.

## Excluded sources

John Walker is not used. Moby Pronunciator, CMU, and other unapproved
pronunciation databases are not used as sources in the active shared
`speechText.ts` pipeline. Legacy files may remain in the repository for
historical reference, but they are not imported by that pipeline and must not
be used to add or validate pronunciations.

## What this audit does not certify

A Wiktionary IPA entry does not establish that a TTS voice will pronounce it
well. Audio still requires listening review. No recording is generated,
deleted, or replaced by this source audit alone.
