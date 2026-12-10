# KJB Reader pronunciation source policy

Checked 2026-12-10 against the current shared speech pipeline in
`base44/shared/speechText.ts`.

## Approved dictionary source

**Wiktionary is the only dictionary source approved for sourced English IPA.**
Entries retain their page title and revision so the reading can be traced to
the exact source. The active Wiktionary tables are:

- `wiktionaryIpa.ts` — English IPA for words and names.
- `wiktionaryReviewedNames.ts` — reviewed English name entries.
- `wiktionaryGreekNames.ts` — New Testament Greek-form names, using their own
  English Wiktionary entries rather than borrowing a different name's reading.
- `wiktionaryArchaic.ts` — archaic and uncommon Bible vocabulary.
- `stanzaPronunciations.ts` — Psalm 119 Hebrew stanza names.

The app applies only the documented speech-engine normalizations to sourced
IPA: remove the tie bar (U+0361) and write `ɹ` as `r`. It does not derive a
Bible-name pronunciation from another language's IPA or a similarly spelled
name.

The registered-name audit covers 2,993 name forms. Its 2026-12-09 Wiktionary
snapshot found 211 entries with usable English IPA; 198 were marked as English
proper nouns. All 198 are now represented in the active Wiktionary name IPA
tables, including Baruch and Michal. This is dictionary-source coverage, not
proof that a homonymous Wiktionary entry refers to the exact biblical person
or place, nor human approval of the resulting TTS audio. Accent labels are
retained as recorded by the source; unlabelled English is not advertised as
British/RP.

## Appendix and unresolved-name review

`wiktionaryNameAudit.ts` also indexes Wiktionary's `Appendix:Biblical names` page. An appendix mention is recorded only as an index reference; it is never treated as English IPA. The audit may follow an appendix link only when the Bible spelling and linked title differ by punctuation/spacing alone, and then accepts pronunciation only from that linked entry's own English IPA section. Explicit English alternative-form templates are handled separately. A missing exact-title lookup is not automatically proof that Wiktionary has no entry.

The reproducible full-name runner is `scripts/audit-wiktionary-names.mjs`. It checks all registered names, writes a per-name status report, and generates a speech table containing only previously unrepresented names with usable English IPA. The GitHub Actions workflow is `.github/workflows/wiktionary-registered-name-audit.yml`. Its result must be reviewed before claiming the audit is complete.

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
