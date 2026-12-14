# KJB Reader Bible-Name Pronunciation Audit — Handoff Notes

Last updated: 2026-12-13

## Audit log — Abimelech
- **Spelling confirmed by user:** Abimelech (the user's earlier “Abemlieach” was clarified).
- **Existing KJB Reader respelling tested:** `uh-BIM-uh-lek` (from `base44/shared/speechText.ts`). User explicitly approved this audio sample on 2026-12-12.
- **Previously stored KJB Reader IPA in `speechText.ts`:** `əˈbɪməlɛk`; replaced after the user's explicit selection of Wiktionary.
- **Wiktionary-reviewed English IPA in `wiktionaryReviewedNames.ts`:** `əˈbɪm.əˌlɛk`, revision 95938668, locale label `English` (preserved; not labelled British/RP in the file).
- **Other forms:** `abimelechs` has a separate plural IPA entry in `speechText.ts`; it is not another singular pronunciation of Abimelech.
- **`bibleNameReadings.ts`:** no exact `abimelech` key found in the inspected file.
- **`wiktionaryIpa.ts`, `wiktionaryGreekNames.ts`, `spokenNameCorrections.ts`:** no exact `abimelech` entry found in the inspected files.
- **User's selected pronunciation:** Wiktionary English IPA `əˈbɪm.əˌlɛk` (revision 95938668). User directed that when multiple forms exist, the approved one becomes the single selected pronunciation.
- **GitHub update:** `base44/shared/speechText.ts` singular `abimelech` IPA was changed to `əˈbɪm.əˌlɛk` with a source comment. Commit: `6ff4fb8466811f85afc20b452b76dfb1e4a5634c`.
- **Respelling:** `uh-BIM-uh-lek` retained as the TTS-friendly respelling because it represents the same selected reading and its audio was approved. It is not a competing IPA entry.
- **Wiktionary source record:** `wiktionaryReviewedNames.ts` remains unchanged as source/provenance evidence.
- **Plural:** `abimelechs` remains separate; it is a plural form, not a competing singular pronunciation.
- **Recorded audio:** no recording asset was modified.


## Audit log — next batch after Abimelech

- **Abinadab** — user approved the UK English sample based on the existing GitHub IPA `əˈbɪnədæb`; existing respelling in `bibleNameReadings.ts`: `uh-BIN-uh-dab`. No English Wiktionary IPA entry was located in the inspected Git files. Approval is for the sample/selected GitHub IPA; no source IPA was invented.
- **Abinoam** — user approved the UK English sample using the existing respelling `uh-BIN-oh-am` from `bibleNameReadingsRest3.ts`. No IPA entry was located in the inspected Git files or Wiktionary data. Do not invent IPA.
- **Abiram** — user approved the UK English sample using the existing respelling `uh-BY-ram` from `bibleNameReadings.ts`. No IPA entry was located in the inspected Git files or Wiktionary data. Do not invent IPA.
- **Approval status:** all three samples in this batch approved by the user on 2026-12-12. No new IPA was invented and no pronunciation entries were changed in this batch.
- **Scope correction from user:** audit every non-common word in the Bible text, not only proper names. Include suffix/inflected forms, plurals/derived forms, hyphenated words, compounds, and multiword spoken units. Continue in alphabetical batches of three.

## Audit log — Abishag / Abishai / Abishalom
- **Abishag** — user approved UK English sample using existing respelling `AB-ih-shag` from `bibleNameReadingsRest3.ts`. No IPA entry found in inspected GitHub IPA tables or reviewed Wiktionary data.
- **Abishai** — user approved UK English sample using existing respelling `uh-BISH-eye` from `bibleNameReadings.ts`. No IPA entry found in inspected GitHub IPA tables or reviewed Wiktionary data.
- **Abishalom** — user approved UK English sample using existing respelling `uh-BISH-uh-lom` from `bibleNameReadings.ts`. No IPA entry found in inspected GitHub IPA tables or reviewed Wiktionary data.
- **Approval:** all three samples approved by user on 2026-12-12. No IPA was invented and no pronunciation data was changed.
- **Scope clarification:** exclude ordinary common words. Include common-looking words when part of a hyphenated form, compound, or multiword expression functioning as one spoken unit; include proper names and uncommon vocabulary, plus suffix/inflected/plural forms when pronunciation is not safely predictable.

## Corrected original audit cursor — IMPORTANT
- User clarified on 2026-12-12 that the **last completed item in the original ongoing alphabetical audit was Alammelech**, not Abimelech.
- Abimelech was separately retested in this chat and the user selected Wiktionary IPA `əˈbɪm.əˌlɛk`; the canonical IPA update in `speechText.ts` remains valid, but Abimelech must **not** be used as the original audit cursor.
- Several names (Abinadab, Abinoam, Abiram, Abishag, Abishai, Abishalom and Abishua) were tested/approved in this continuation, but that sequence was mistakenly restarted from an earlier alphabetical section. Keep their approvals as separate audit records; do not use them to move the original cursor backwards.
- Resume the original inventory immediately after Alammelech. In `whole-name-inventory.json`, the next entries are Alamoth, Alas, Alemeth, Alexander, Alexandria, Alexandrians, Aliah, Alian. Exclude ordinary common word **Alas** under the user's scope rule. Therefore the next three audit targets are **Alamoth, Alemeth, Alexander**.
- Existing inventory state for those three: no stored IPA or approved respelling was found in the checked GitHub files; their inventory records currently show fallback/default voice. Alexander has a British/RP Wiktionary IPA record in `wiktionaryGreekNames.ts`: `ˌalɪɡˈzɑːndə`. Alamoth and Alemeth need Wiktionary lookup before test; never invent IPA.
- Do not repeat Alammelech or earlier completed original audit items. Always resume from this cursor and select the next three eligible entries in alphabetical order, skipping ordinary common words.

## Audit log — Alamoth / Alemeth / Alexander
- **Alamoth** — user supplied reading `ah-la-moth`; corrected UK English sample explicitly approved on 2026-12-12. This approval is canonical. This is a user-provided TTS respelling, not sourced IPA. No IPA was present in the inspected GitHub pronunciation tables.
- **Alemeth** — user approved the UK English voice sample on 2026-12-12. No dedicated phonetic respelling or IPA was present in the inspected GitHub pronunciation tables; the test used the default spoken text. Approval is canonical for the tested audio only. Do not invent IPA or a respelling.
- **Alexander** — user approved the UK English sample using Wiktionary British/RP IPA `ˌalɪɡˈzɑːndə` from `wiktionaryGreekNames.ts`. Approval is canonical; retain Wiktionary provenance.
- **Batch status:** Alamoth, Alemeth and Alexander are all canonically approved. Do not create IPA from the user-provided respellings.

## Audit log — Alexandria / Alexandrians / Aliah
- **Alexandria** — next eligible proper-name entry after Alexander. Inventory lists 3 occurrences and default voice; no dedicated GitHub IPA/respelling or reviewed Wiktionary entry found in the inspected pronunciation files.
- **Alexandrians** — inventory lists 1 occurrence; existing GitHub respelling in `bibleNameReadings.ts`: `al-eg-ZAN-dree-unz`. No GitHub IPA or reviewed Wiktionary entry found in inspected pronunciation files.
- **Aliah** — inventory lists 1 occurrence; existing GitHub respelling in `bibleNameReadings.ts`: `uh-LY-uh`. No GitHub IPA or reviewed Wiktionary entry found in inspected pronunciation files.
- These are the next test targets; no approvals yet. Do not invent IPA.

## Audit scope clarification — common words and common names
- User clarified on 2026-12-12: common words with different senses must also be tested where the distinction matters. Include homographs/polysemous words and context-dependent pronunciation/meaning cases in the audit, rather than excluding every common word.
- After the current uncommon vocabulary/proper-name/compound pass is complete, perform a separate additional pass covering **all common names**.
- **Alleluia** — user has now explicitly requested the default UK English voice, with no custom respelling. The earlier suggested `uh-lay-lu-ya` is withdrawn and must not be applied. Test the plain word with default voice; approval is pending.

## Audit log — Alian / Alleluia / Allon
- **Alian** — user approved UK English sample on 2026-12-12 using existing GitHub respelling `AY-lee-an` in `bibleNameReadings.ts`. Canonical approval.
- **Alleluia** — user approved the default UK English voice sample on 2026-12-12. No custom respelling; earlier suggested `uh-lay-lu-ya` was withdrawn. Canonical approval.
- **Allon** — user approved UK English sample on 2026-12-12 using existing GitHub respelling `AL-on` in `bibleNameReadings.ts`. Canonical approval.
- **Batch status:** all three canonically approved; no IPA or app pronunciation data changed.

## Next batch — Allon-bachuth / Almighty / Almodad
- **Allon-bachuth** — inventory occurrence 1; user corrected the existing GitHub respelling `AL-on-buh-KOOTH` to `AL-on-ba-chuth` and approved the corrected UK English sample on 2026-12-12. Canonical approval. No IPA or reviewed Wiktionary entry found in inspected files.
- **Almighty** — inventory occurrence 57; Wiktionary-reviewed English IPA `ɔːlˈmaɪti` in `wiktionaryReviewedNames.ts` (revision 89279635). It is a capitalized divine title and is included in this special-word pass; common-word sense distinctions remain in scope.
- **Almodad** — inventory occurrence 2; existing GitHub respelling `al-MOH-dad` in `bibleNameReadings.ts`; no IPA or reviewed Wiktionary entry found in inspected files.
- **Batch approval:** User approved all three samples (Allon-bachuth, Almighty, Almodad) on 2026-12-12. All are canonical approvals. For Almighty, retain the Wiktionary English IPA `ɔːlˈmaɪti` (revision 89279635); for Almodad, retain existing respelling `al-MOH-dad`. No IPA was invented and no app pronunciation entries were changed in this batch.

## User corrections — Almon / Almon-diblathaim / Aloth
- **Almon:** user directs using the root pronunciation from Almon-diblathaim, i.e. `AL-mon`; corrected UK English voice sample approved on 2026-12-12. Canonical approval. Do not use the unverified inventory IPA `ˈælməʊn` as authoritative.
- **Aloth:** user directs the reading `AL-loth`; corrected UK English voice sample approved on 2026-12-12. Canonical approval. This is user-provided TTS respelling, not sourced IPA.
- **Almon-diblathaim:** existing GitHub respelling remains `al-mon-dib-luh-THAY-im`; user approved its UK English sample on 2026-12-12. Canonical approval.
- **Almon-diblathaim:** existing GitHub respelling `al-mon-dib-luh-THAY-im`; user approved its UK English sample on 2026-12-12. Canonical approval.
- **Batch status:** Almon, Almon-diblathaim, and Aloth are all canonically approved. No IPA was invented. The app pronunciation source files have not yet been updated for the two user-supplied root readings.

## Audit log — Alpha / Alphaeus / Al-taschith
- **Alpha** — user approved UK English default-voice sample on 2026-12-12. Canonical approval.
- **Alphaeus** — user approved UK English sample using existing GitHub respelling `al-FEE-us` from `speechText.ts`. Canonical approval.
- **Al-taschith** — user approved UK English sample using existing GitHub respelling `al-TAS-kith` from `bibleNameReadings.ts`. Canonical approval.
- **Batch status:** all three canonically approved; no pronunciation data changed.

## Next batch — Alush / Alvah / Alvan
- **Alush** — existing GitHub respelling `AY-lush` in `bibleNameReadings.ts`; user approved the UK English sample on 2026-12-12. Canonical approval. Wiktionary page has only an Albanian given-name entry, not an English IPA entry; do not use it as English pronunciation evidence.
- **Batch status:** Alush, Alvah and Alvan are all canonically approved. The Alvah/Alvan respellings are user-directed TTS guidance; do not convert them into IPA or cite the unverified inventory IPA.
- **Alvah** — user directed the same opening/root sound as Alush, with the name's final letters as the ending: `AY-luh-vah`; corrected UK English sample approved on 2026-12-12. Canonical approval. Ignore unverified inventory IPA `ˈælvə`.
- **Alvan** — user directed the same opening/root sound as Alush, with the name's final letters as the ending: `AY-luh-van`; corrected UK English sample approved on 2026-12-12. Canonical approval. Ignore unverified inventory IPA `ˈælvən`.
- These three are next test targets; no approvals yet.

## Audit log — Alush / Alvah / Alvan
- **Alush** — user approved UK English sample using existing GitHub respelling `AY-lush`. Canonical approval.
- **Alvah** — user-directed respelling `AY-luh-vah`, using the same opening/root sound as Alush; corrected UK English sample approved. Canonical approval.
- **Alvan** — user-directed respelling `AY-luh-van`, using the same opening/root sound as Alush; corrected UK English sample approved. Canonical approval.
- **Batch status:** all three canonically approved. User-provided respellings are speech guidance, not IPA.

## Next batch — Amad / Amal / Amalek
- **Amad** — existing GitHub respelling `AY-mad` in `bibleNameReadings.ts`; no IPA/reviewed Wiktionary English entry found in inspected files.
- **Amal** — no custom GitHub respelling or verified IPA found; inventory's older IPA `ɒˈmɒl` is marked Moby/derived and is not an allowed source. Default UK English sample.
- **Amalek** — existing GitHub respelling `AM-uh-lek` in `bibleNameReadingsRest3.ts`; Wiktionary-reviewed English IPA `ˈæm.əˌlɛk` in `wiktionaryReviewedNames.ts` (revision 93542410). Show and test both existing representations; preserve IPA provenance.

## User decision — Amalek / Amal
- **Amalek:** user selected the second displayed pronunciation, the Wiktionary IPA `ˈæm.əˌlɛk`, over the existing respelling `AM-uh-lek`. This is the canonical selected reading and approved for this batch.
- **Amal:** user requested the same pronunciation pattern as the selected second Amalek reading, adapted to the shorter name. User approved the corrected UK English sample on 2026-12-12 using TTS cue `AM-uh-l`. Canonical approval. Do not treat Amal as having Wiktionary IPA `ˈæm.əˌlɛk` or claim that IPA belongs to Amal.

- **Amal approval:** user explicitly approved the corrected Amal UK English sample on 2026-12-12. Amal is now canonical. Amalek's selected Wiktionary IPA reading remains the chosen pronunciation; Amad has not yet been approved.

## Amal batch completion
- **Amalek:** user selected and approved the second displayed option, Wiktionary English IPA `ˈæm.əˌlɛk`, over the existing `AM-uh-lek` respelling. Canonical selected pronunciation.
- **Amal:** user requested the same root pattern as the selected Amalek reading, adapted to Amal, and explicitly approved the UK English sample with cue `AM-uh-l` on 2026-12-12. Canonical approval.
- **Amad:** not yet approved; retain as pending and do not advance the alphabetical cursor past it as a completed word.

## Next voice batch — Amad / Amalekite / Amalekites
- **Amad** — still pending from prior batch; existing GitHub respelling `AY-mad` in `bibleNameReadings.ts`. Wiktionary search result for lowercase `amad` is Middle English/common adjective, not the biblical proper name, so do not apply its IPA to the Bible name.
- **Amalekite** — user directed using the same root pronunciation as the existing GitHub respelling for Amalekites (`uh-MAL-uh-kites`), with the singular `-ite` ending: `uh-MAL-uh-kite`; user approved the corrected UK English sample on 2026-12-12. Canonical approval. This is root-based TTS guidance, not sourced IPA.
- **Amalekites** — existing GitHub respelling `uh-MAL-uh-kites` in `speechText.ts`; Wiktionary singular entry identifies it as the plural. Preserve existing respelling for the audio test; no separate English IPA found in the inspected Wiktionary page.
- These are test targets; none approved yet. Amal and Amalek remain canonically approved. Continue after this batch with Amam.

- **Amalekite approval:** user explicitly approved the corrected UK English sample on 2026-12-12. Canonical approval. The current batch still has Amad and Amalekites pending; do not mark the whole batch complete until both are approved or corrected.

## Audit log — Amad / Amalekite / Amalekites
- **Amad** — user approved UK English sample using existing GitHub respelling `AY-mad` in `bibleNameReadings.ts`. Canonical approval on 2026-12-12.
- **Amalekite** — user approved UK English sample using user-directed root-based cue `uh-MAL-uh-kite`, patterned on Amalekites. Canonical approval on 2026-12-12.
- **Amalekites** — user approved UK English sample using existing GitHub respelling `uh-MAL-uh-kites` in `speechText.ts`. Canonical approval on 2026-12-12.
- **Batch status:** all three are canonically approved. No IPA was invented and no application pronunciation source was changed in this batch.

## Audit log — Amam / Amana / Amariah
- **Amam** — user approved UK English sample using existing GitHub respelling `AY-mam` from `bibleNameReadings.ts`. Canonical approval on 2026-12-12.
- **Amana** — user approved UK English sample using existing GitHub respelling `uh-MAY-nuh` from `bibleNameReadings.ts`. Canonical approval on 2026-12-12.
- **Amariah** — user approved UK English sample using existing GitHub respelling `am-uh-RY-uh` from `bibleNameReadings.ts`. Canonical approval on 2026-12-12.
- **Batch status:** all three canonically approved; no IPA was invented and app pronunciation files were not changed.

## Next batch — Amasa / Amasai / Amashai
- **Amasa** — existing GitHub respelling `uh-MAY-suh` in `bibleNameReadingsRest3.ts`. Inventory IPA `əˈmeɪsə` is marked Moby/derived and is not authoritative; no reviewed Wiktionary English IPA found.
- **Amasai** — existing GitHub respelling `am-uh-SAY-eye` in `bibleNameReadings.ts`; no reviewed Wiktionary English IPA found.
- **Amashai** — existing GitHub respelling `uh-MASH-eye` in `bibleNameReadings.ts`; no reviewed Wiktionary English IPA found.
- No approvals yet for this batch.

## Purpose
Audit pronunciation across the complete 66-book Bible text in alphabetical batches of three. First cover proper names and uncommon/non-common vocabulary, including suffix/inflected forms, plurals, hyphenated forms, compounds, and multiword expressions functioning as one spoken unit. Also include ordinary common words when they have materially different senses or context-dependent pronunciations/meanings that could affect spoken delivery. After this first pass is complete, perform a separate pass for all common names. Do not omit common-word homographs/polysemes from the sense-specific pass. The goal is to verify actual recorded/TTS audio, not merely accept a voice engine's default guess.

## Required three-way comparison for every name
1. **Existing GitHub IPA:** retrieve the IPA already stored in the repository, preserve it, identify its recorded source/provenance where available, and compare it with Wiktionary English IPA.
2. **Existing KJB Reader respelling:** retrieve the current phonetic respelling from the app data and test that exact respelling with the UK English voice. Determine whether the TTS engine is misreading it.
3. **Wiktionary reference:** use Wiktionary data already present in Git and Wiktionary's English entry/audio where available. Record alternate pronunciations without silently choosing or conflating them.

## Approved sources and exclusions
- Use **only Wiktionary and the IPA/pronunciation data already stored in this GitHub repository**.
- Do not use Strong's, John Walker, or other dictionaries/pronunciation authorities.
- Do not invent IPA.
- Do not replace or discard existing GitHub IPA merely because a TTS sample sounds different. If the user explicitly selects and approves one sourced pronunciation, harmonize competing singular pronunciation entries to that selection while retaining source/provenance records.
- Keep Wiktionary source/provenance records intact. A user-approved Wiktionary IPA may become the canonical IPA in the app's speech data; retain a compatible TTS respelling as speech guidance, not as a competing pronunciation.
- Do not confuse TTS mispronunciation with incorrect IPA.

## Audio test and approval workflow
- **Approval authority:** when the user explicitly approves a voice sample in chat and that approval is recorded as approved in this handoff, that approval is canonical. Do not ask for a second approval, retest, or repeat the item unless the user requests it. The approval register/handoff must be compared against the full inventory to find the next unapproved eligible item. A canonical approval status is distinct from whether the app's pronunciation data has already been harmonized/committed.
1. Select the next three audit targets in alphabetical order from the complete non-common-word/spoken-unit inventory (not a names-only list).
2. Inspect the relevant GitHub files before testing; never assume an entry is absent without checking.
3. Show a playable UK English voice sample for each name, using the existing app IPA/respelling under test as appropriate. Show the audio itself, not a long phonetic explanation.
4. Compare what the user hears with the stored IPA, existing respelling, and Wiktionary evidence.
5. If the TTS output is wrong, propose a speech-generation adjustment only after checking the source data; retest.
6. A pronunciation is **not approved** until the user explicitly confirms the actual audio.
7. After approval, update only the relevant GitHub pronunciation data and record the change in the audit log. Never change existing recordings/dictionary entries before approval.
8. Keep a record of source IPA, Wiktionary IPA, current respelling, test outcome, user's approval, and any GitHub commit.

## Relevant repository files
- `base44/shared/bibleNameReadings.ts` — Bible-name respellings/readings.
- `base44/shared/wiktionaryIpa.ts` — Wiktionary IPA data.
- `base44/shared/wiktionaryReviewedNames.ts` — reviewed Wiktionary name entries.
- `base44/shared/wiktionaryGreekNames.ts` — Greek-name data.
- `base44/shared/spokenNameCorrections.ts` — speech corrections.
- `base44/shared/speechText.ts` — spoken-text generation and IPA/respelling handling.

## Current handoff state
- User has explicitly corrected the workflow: **alphabetical order**, in **batches of three**. Original audit cursor is **Alammelech**; see corrected cursor above.
- User's stated next name is typed as **“Abemlieach”**. This spelling did not appear in the repository search. It may be a typo for **Abimelech**, but do not silently correct it; confirm the intended exact Bible-name spelling before generating a sample.
- The previous assistant's proposed batch (Alammelech, Alexandrians, Aliah) was not confirmed as the active batch; user corrected the next item to “Abemlieach”. Do not continue from Alamoth or assume that earlier proposed list.
- GitHub inspection previously found:
  - `bibleNameReadings.ts`: `alammelech: 'uh-LAM-uh-lek'`, `alexandrians: 'al-eg-ZAN-dree-unz'`, `aliah: 'uh-LY-uh'`.
  - `wiktionaryReviewedNames.ts` contains an English reviewed entry for Abimelech: IPA `əˈbɪm.əˌlɛk`, revision 95938668, locale label `English`.
  - `speechText.ts` contains `abimelech: 'uh-BIM-uh-lek'` and IPA `abimelech: 'əˈbɪməlɛk'`.
  - `wiktionaryIpa.ts` did not show an Abimelech entry in the inspected excerpt; the reviewed-names table does contain one. Re-check full current file before making conclusions.
- Abimelech's existing respelling sample has been approved by the user; see the audit log above. Other stored IPA representations have not yet been separately tested.

## Next action
Amam (`A-mam`), Amana (original), and Amariah (original) explicitly approved 2026-12-13; saved in listener-approvals.json commit b93febcaabab4eba316dd922725f2e2c47b2b9b6. Resume after Amariah by comparing the full inventory against canonical approvals. No IPA or recorded audio verification claimed.

### Recovered approvals (2026-12-13)
Crescens: `Creesherns`; Cyrene: `Sighreen`. Explicitly approved and saved in listener register commit 66d1f9b49703f82ed25ee291fd0e73dddfbc51be. Amminadab remains under review. No change to sequential checkpoint.

Amminadab: `Ahminnadab` explicitly approved and verified in listener register commit 1a97fa44f239612644576961300fb838d1435be2. Review paused for the night; sequential checkpoint unchanged.

2026-12-14: Resumed after Dagon at user's direction. Dalaiah, Daleth, Dalmanutha approved normal, verified in 247cd5ce9c0348bbdd4e9fff7a0933a5e70c3574. Next: Dalmatia, Dalphon, Damaris. Earlier approvals remain to be reconciled.

2026-12-14: Dalmatia, Dalphon, Damaris approved normal and verified in c6fcde7fb2274c00f6a7f05c93b241c7d38f1dd7. Forward review paused after Damaris; reconciliation resumes at Amasa, Amasai, Amashai.

2026-12-14: Reconciliation through Amashai: Amasa, Amasai, Amashai approved normal and verified in 4002b8cf415683cf47bbcff3f13a1f8d2ac693b1. Next Amasiah, Amaziah, Ambassage. Forward checkpoint remains Damaris.

2026-12-14: Ambassage approved normal, verified in c05dd80dd73a5d7c89c1f0d0be475dfa9740847a. Amasiah and Amaziah await explicit confirmation; forward checkpoint remains Damaris.

2026-12-14: Amasiah and Amaziah approved normal and verified in 885abd68bf0894e96f024bc205e7487d7541973c. Reconciliation through Ambassage; next Amerce, Ami, Amittai (skipping common words). Forward checkpoint Damaris.

2026-12-14: Amerce, Ami, Amittai approved normal and verified in d2b39533bf191306cca75b41d6862bf5ab06ace3. Next Ammah, Ammi, Ammiel. Forward checkpoint Damaris.

2026-12-14: Ammah, Ammi, Ammiel approved normal and verified in d9b98d41b4d22da8d6bd6abe6ed5d3ce524f086d. Next Ammihud, Amminadib, Ammishaddai; skip already approved Amminadab. Forward checkpoint Damaris.

2026-12-14: Ammihud, Amminadib, Ammishaddai approved normal and verified in d3446ba6f3d3a9a2f2e3659d78d05042791353c6. Next Ammizabad, Ammon, Ammonite. Forward checkpoint Damaris.

2026-12-14: Ammizabad, Ammon, Ammonite approved normal and verified in 5204e425b4cc0346fc562984974fe4002f1352e0. Next Ammonites, Ammonitess, Amnon. Forward checkpoint Damaris.

2026-12-14: Ammonites, Ammonitess, Amnon approved normal and verified in 32c2b496cccf9b6e471ec1fbbc23945be22009b0. Next Amok, Amon, Amorite. Forward checkpoint Damaris.

2026-12-14: Correction: Ammonitess approved as Ammoneyetess, verified in 0fa924c6c36622116b79ae7320d814dc1f2deba4. Ammonites and Amnon remain normal. Next Amok, Amon, Amorite.

2026-12-14: Amok, Amon, Amorite approved normal and verified in c777b8b688f907fdfb1b3cb7870a5a1687475fd3. Reconciliation through Amorite. Forward checkpoint Damaris.

2026-12-14: Amorites, Amos, Amoz approved normal and verified in d5a77cb6d4b2fc98717b085d653f892d1f51c195. Next Amphipolis, Amplias, Amram. Forward checkpoint Damaris.

2026-12-14: Amphipolis, Amplias, Amram approved normal and verified in 822d46371d8f7666c2f5067b2728f210c70edc7f. Next Amramites, Amraphel, Amzi. Forward checkpoint Damaris.

2026-12-14: Amramites, Amraphel, Amzi approved normal and verified in e2bdab960a3fc00f723300239ea3adc2b77a1063. Next Anab, Anah, Anaharath. Forward checkpoint Damaris.

2026-12-14: Anab, Anah, Anaharath approved normal and verified in 257d6b35663916c84d5a5d1c281bb965f73d755f. Next Anaiah, Anak, Anakims. Forward checkpoint Damaris.

2026-12-14: Anaiah, Anak, Anakims approved normal and verified in 295012ae08d1ad0fb087dd556ec67b546eb569bc. Next Anamim, Anammelech, Anan. Show normal spelling only once unless custom respelling differs. Forward checkpoint Damaris.

2026-12-14: Anamim, Anammelech, Anan approved normal and verified in ddbc09b6bf5615eb00c3609f7ae9193d7230458a. Next Anani, Ananiah, Ananias. Forward checkpoint Damaris.

2026-12-14: Anani, Ananiah, Ananias approved normal and verified in 97442ba3334fcafde1855b86e2331997b900a539. Next Anath, Anathema, Anathoth. Forward checkpoint Damaris.

2026-12-14: Anath, Anathema, Anathoth approved normal and verified in 452b62bd8b3cdad8f4d34157a71a4b71770c1765. Next Ancle, Ancles, Andronicus (common names deferred). Forward checkpoint Damaris.

2026-12-14: Ancle, Ancles, Andronicus approved normal and verified in 81d62e776c6e7705c945477de14cccdd504e0199. Next Anem, Aner, Anethothite. Forward checkpoint Damaris.

2026-12-14: Anem, Aner, Anethothite approved normal and verified in 745af0b1ecf481d71b3fe4a32bb8d07240685375. Reconciliation through Anethothite. Forward checkpoint Damaris.

2026-12-14: Anetothite, Aniam, Anim approved normal and verified in b53221084d802819e25c87d601b640eb65727330. Next Anise, Anna, Annas. Forward checkpoint Damaris.

2026-12-14: Anise, Anna, Annas approved normal and verified in 10cd58ef5a32974177079f99034d6aff02408369. Next Anointedst, Anointest, Anon. Forward checkpoint Damaris.

2026-12-14: Anointedst, Anointest, Anon approved normal and verified in 82cb1b4936e26b3c9619c597f00cf26d58afbc50. Next Ans, Answeredst, Answerest. Forward checkpoint Damaris.

2026-12-14: Ans approved as An-s, verified in 3dcc7525cf1ab6abcb83f2b657becf1de97921d6. Lexical context remains unverified. Next Answeredst, Answerest, Answereth. Forward checkpoint Damaris.

2026-12-14: Answeredst, Answerest, Answereth approved normal and verified in 783b84e8b01b9815f84b4d51769e857b1f110a26. Next Antichrist, Antichrists, Antioch. Forward checkpoint Damaris.

2026-12-14: Antichrist, Antichrists, Antioch approved normal and verified in ba242ddc05afca739322533c64edef17c17048c0. Next Antipas, Antipatris, Antothijah. Forward checkpoint Damaris.

2026-12-14: Antipas and Antipatris approved normal and verified in bb8739b679f820c1a660917556fa8714f9c5ead6. Next Antothijah, Antothite, Anub. Forward checkpoint Damaris.

2026-12-14: Antothijah, Antothite, Anub approved normal and verified in edb09a0a789c951fcc52969be42f5a40f8429bc1. Next Apace, Apelles, Apharsachites. Forward checkpoint Damaris.

2026-12-14: Apace, Apelles, Apharsachites approved normal and verified in d04fe76e17f29bdcf269d50d637ed718edeff95c. Next Apharsathchites, Apharsites, Aphek. Forward checkpoint Damaris.

2026-12-14: Apharsathchites, Apharsites, Aphek approved normal and verified in 35606f32171d286d142e0b7f7101f06fc55a9c04. Next Aphekah, Aphiah, Aphik. Forward checkpoint Damaris.

2026-12-14: Aphekah, Aphiah, Aphik approved normal and verified in 7108ce94ff61018e1367fc141715fae9e8d52502. Next Aphrah, Aphses, Apollonia. Forward checkpoint Damaris.

2026-12-14: Aphrah, Aphses, Apollonia approved normal and verified in b0cc80801a11f9be7371dd05e68a73c29a1fb115. Next Apollos, Apollyon, Apostleship. Forward checkpoint Damaris.

2026-12-14: Apollos, Apollyon, Apostleship approved normal and verified in 4b8c3f1062cc6367ccad47c4a65dbfcb4378dea2. Next Apothecaries, Apothecary, Appaim. Forward checkpoint Damaris.

2026-12-14: Apothecaries, Apothecary, Appaim approved normal and verified in 0c13f30c99966680c94ec49b7021204d210aea82. Next Apparelled, Appeareth, Appeaseth. Forward checkpoint Damaris.

2026-12-14: Apparelled, Appeareth, Appeaseth approved normal and verified in f0e7f70220e96808abb9cda54126e0effce4b598. Next Appertain, Appertained, Appertaineth. Forward checkpoint Damaris.

2026-12-14: Appertain, Appertained, Appertaineth approved normal and verified in bf62a4f3a0854b8c6ae702731e71c7a6d696aeef. Next Apphia, Appii, Appointeth. Forward checkpoint Damaris.

2026-12-14: Apphia normal, Appii as App-e, Appointeth normal approved and verified in af53d1dec0952af0c82bb49ae662c3563e36fedd. Next Approacheth, Approvest, Approveth. Forward checkpoint Damaris.

2026-12-14: Approacheth, Approvest, Approveth approved normal and verified in f2eb05a277c88bd9c192a9ac8b64a80552edacc9. Next Aquila, Ar, Ara. Forward checkpoint Damaris.

2026-12-14: Aquila approved normal and verified in 123131a33dcff094aafa78fa324ed2dcbfb28164. Next Ar, Ara, Arab. Forward checkpoint Damaris.

2026-12-14: Ar, Ara, Arab approved normal and verified in 44b0b5b7126b61c7d173ff27168b449775050a60. Next Arabah, Arabia, Arabian. Forward checkpoint Damaris.

2026-12-14: Arabah, Arabia, Arabian approved normal and verified in 448dfcccbef997ecf2a42e37e8bb6385784d0474. Next Arabians, Arad, Arah. Forward checkpoint Damaris.

2026-12-14: Arabians, Arad, Arah approved normal and verified in de32891cfa603a49ebbbdfe6070cafa450ff8950. Next Aram, Aram-naharaim, Aram-zobah. Forward checkpoint Damaris.

2026-12-14: Aram, Aram-naharaim, Aram-zobah approved normal and verified in 9614db1e27207a54d7583f7676f3a58ab0c19931. Next Aramitess, Aran, Ararat. Forward checkpoint Damaris.

2026-12-14: Corrected Aram-naharaim playback override to Aramnahraim; original Bible spelling unchanged. Verified in 70e4b595f9f3b9a06df52cb32a4f46983c28673d. Next Aramitess, Aran, Ararat.

2026-12-14: Aramitess, Aran, Ararat approved normal and verified in 582f71525e3a29cee43ba16530db43818f30c07e. Next Araunah, Arba, Arbah. Forward checkpoint Damaris.

2026-12-14: Araunah, Arba, Arbah approved normal and verified in 9f658dbbfb199aed2d814000fa05fa8b30115dcf. Next Arbathite, Arbite, Archangel. Forward checkpoint Damaris.

2026-12-14: Arbathite, Arbite, Archangel approved normal and verified in e37988b82081cefb8d31a569a8dec180998514b3. Next Archelaus, Archevites, Archi. Forward checkpoint Damaris.

2026-12-14: Archelaus, Archevites, Archi approved normal and verified in ed3e6edb402296248be293ae871ac079afc1d55d. Paused for work; resume this evening at Archippus, Archite, Arcturus. Permanent approvals: 253. Forward checkpoint Damaris.

2026-12-14: Archite approved as Arkite and verified in 3aed4ee7e19a6be5d34a6f45a6025641b98531c9. Archippus and Arcturus still pending; next after those Ard. Permanent approvals: 254. Forward checkpoint Damaris.

2026-12-14: Ard approved as Ahrd and verified in bd57378a77315cec21ff1a2a2658110a74ace630. Resume with Archippus, Arcturus, Ardites; permanent approvals 255. Forward checkpoint Damaris.

2026-12-14: Archippus, Arcturus, Ardites approved normal and verified in cbea0da586db55a14d11b64324bcd936307064e5. Next Ardon, Areli, Arelites. Permanent approvals 258. Forward checkpoint Damaris.

2026-12-14: Ardon, Areli, Arelites approved normal and verified in 10e3cd2c81f774a5a687d513a8cce63c04fffa04. Paused for work. Resume at Areopagite, Areopagus, Aretas. Permanent approvals 261. Forward checkpoint Damaris.

2026-12-14: Areopagite, Areopagus, Aretas approved normal and verified in 9350041bd91f98c3c347d50560c212b88a66471f. Next Argob, Aridai, Aridatha. Permanent approvals 264. Forward checkpoint Damaris.

2026-12-14: Argob, Aridai, Aridatha approved normal and verified in de10e1a54655c4de3204794b4faeaf9462c1510e. Next Arieh, Ariel, Aright. Permanent approvals 267. Forward checkpoint Damaris.

2026-12-14: Arieh, Ariel, Aright approved normal and verified in 263d06e8508a256ee0a615e2670cc2a72de38f24. Next Arimath, Arioch, Arisai. Permanent approvals 270. Forward checkpoint Damaris.

2026-12-14: Arimath, Arioch, Arisai approved normal and verified in d3b97a47596418cf074ab4d7c76627be74cc971b. Next Ariseth, Aristarchus, Aristobulus. Permanent approvals 273. Forward checkpoint Damaris.

2026-12-14: Ariseth, Aristarchus, Aristobulus approved normal and verified in 2222f195d5e6b2d726ea038f8d98c10323140a2e. Next Arkite, Armageddon, Armenia. Permanent approvals 276. Forward checkpoint Damaris.

2026-12-14: Arkite, Armageddon, Armenia approved normal and verified in 7646830ed2fb8a4af5e8556cf2b6e5bbbc3f580d. Next Armoni, Armourbearer, Arnan. Permanent approvals 279. Forward checkpoint Damaris.

2026-12-14: Armoni, Armourbearer, Arnan approved normal and verified in 3f80dd43c3bae4139c57c3757eecf88eb9e63f11. Next Arnon, Arod, Arodi. Permanent approvals 282. Forward checkpoint Damaris.

2026-12-14: Arnon, Arod, Arodi approved normal and verified in a5b0c97ac154676df20380d52b19b992b53073b5. Next Arodites, Aroer, Aroerite. Permanent approvals 285. Forward checkpoint Damaris.

2026-12-14: Arodites, Aroer, Aroerite approved normal and verified in b50b7d84640b8d5fb40bf7f094d8b5e1f8fa862a. Next Arpad, Arphad, Arphaxad. Permanent approvals 288. Forward checkpoint Damaris.

2026-12-14: Arpad, Arphad, Arphaxad approved normal and verified in 603b16afab0ec276242f61f49ea744b7f8afc27f. Next Arrogancy, Artaxerxes, Artemas. Permanent approvals 291. Forward checkpoint Damaris.

2026-12-14: Arrogancy, Artaxerxes, Artemas approved normal and verified in ac97ff40c1a71856af7a86dd62e5ae1ef8fed7ec. Next Artificer, Artificers, Aruboth. Permanent approvals 294. Forward checkpoint Damaris.

2026-12-14: Artificer, Artificers, Aruboth approved normal and verified in 503040552605c935ec565a3c31e534e2bc30a097. Next Arumah, Arvad, Arvadite. Permanent approvals 297. Forward checkpoint Damaris.

2026-12-14: Arumah, Arvad, Arvadite approved normal and verified in 8fd8108d0a37ee719fd4fb7cff62b1292762b336. Next Arza, Asa, Asahel. Permanent approvals 300. Forward checkpoint Damaris.

2026-12-14: Arza, Asa, Asahel approved normal and verified in 8604e9067d66b84b56f4f7feff13aeeb8bc3841f. Next Asahiah, Asaiah, Asaph. Permanent approvals 303. Forward checkpoint Damaris.

2026-12-14: Asahiah, Asaiah, Asaph approved normal and verified in 96f0e02720eb0056ed12a47aefdc9269718e73cc. Next Asareel, Asarelah, Ascendeth. Permanent approvals 306. Forward checkpoint Damaris.

2026-12-14: Asareel, Asarelah, Ascendeth approved normal and verified in dd5384af5c0131f706ba69516b3fe60121961b09. Next Asenath, Aser, Ashan. Permanent approvals 309. Forward checkpoint Damaris.

2026-12-14: Asenath, Aser, Ashan approved normal and verified in 35a6e975a9434504c1c103f5b5f33e30289f7d19. Next Ashbea, Ashbel, Ashbelites. Permanent approvals 312. Forward checkpoint Damaris.

2026-12-14: Ashbea, Ashbel, Ashbelites approved normal and verified in 5aa5e22c3a0fbd66b0c9f6f5fce884574cd015e1. Next Ashchenaz, Ashdod, Ashdodites. Permanent approvals 315. Forward checkpoint Damaris.

2026-12-14: Ashchenaz, Ashdod, Ashdodites approved normal and verified in 95c5388f8b9759451f60533efbd9679c63eb570b. Next Ashdoth-pisgah, Ashdothites, Asher. Permanent approvals 318. Forward checkpoint Damaris.

2026-12-14: Ashdoth-pisgah, Ashdothites, Asher approved normal and verified in a3bd9351b76c9ea8fe5d910d1b0ec241cdb464e5. Next Asherites, Ashima, Ashkelon. Permanent approvals 321. Forward checkpoint Damaris.

2026-12-14: Asherites, Ashima, Ashkelon approved normal and verified in b84cb09503088409b64ae762855317b015e44126. Next Ashkenaz, Ashnah, Ashpenaz. Permanent approvals 324. Forward checkpoint Damaris.

2026-12-14: Ashkenaz, Ashnah, Ashpenaz approved normal and verified in d91ee7c5ff7870a05bb91be0079ca36308fe28e3. Next Ashriel, Ashtaroth, Ashterathite. Permanent approvals 327. Forward checkpoint Damaris.

2026-12-14: Ashriel, Ashtaroth, Ashterathite approved normal and verified in 624c5efcf60bbb4250f134b724eda086996f8ddb. Next Ashteroth, Ashtoreth, Ashur. Permanent approvals 330. Forward checkpoint Damaris.

2026-12-14: Ashur individually approved as Ash-ur and verified in 26810595e67653967758e04a942c1b5a6b81b7d9. Ashteroth and Ashtoreth remain pending. Permanent approvals 331. Forward checkpoint Damaris.

2026-12-14: Ashteroth, Ashtoreth approved normal and verified in f398c795783873d1a856fe9e012cc68ad348f508. Next Ashurites, Ashvath, Asia. Permanent approvals 333. Forward checkpoint Damaris.

2026-12-14: Ashurites, Ashvath, Asia approved normal and verified in 5b85be6ea83ccb6121ea4f9f512351d406420711. Next Asiel, Askelon, Askest. Permanent approvals 336. Forward checkpoint Damaris.

2026-12-14: Asiel, Askelon, Askest approved normal and verified in 496a52a63cb23acef973dfda1999e5e3b775c70e. Next Asketh, Asnah, Asnappar. Permanent approvals 339. Forward checkpoint Damaris.

2026-12-14: Asketh approved as Askethh and verified in e7af3d5de52d2d6ab2134c2b4ba6ba353d11e704. Asnah and Asnappar remain pending. Permanent approvals 340. Forward checkpoint Damaris.

2026-12-14: Asnah, Asnappar approved normal and verified in 476732e9f471c045248cebc5934f448dd7afb4fb. Next Asp, Aspatha, Asps. Permanent approvals 342. Forward checkpoint Damaris.

2026-12-14: Asp, Aspatha, Asps approved normal and verified in 4b890649189f61d2d6651011d41a3f3422d681c6. Next Asriel, Asrielites, Assay. Permanent approvals 345. Forward checkpoint Damaris.

2026-12-14: Assay approved as Assaye and verified in 780b3ae4655e693f51d3c9a7e79acfd33a7f0df4. Asriel and Asrielites remain pending. Permanent approvals 346. Forward checkpoint Damaris.

2026-12-14: Asriel, Asrielites approved normal and verified in 1eda86616658e69a750b9c096d118338a6d8b302. Next Assayed, Assaying, Asshur. Permanent approvals 348. Forward checkpoint Damaris.

2026-12-14: Assayed, Assaying, Asshur approved normal and verified in add1f17d28ab7f56137a1a0ed3231a15ec8bb956. Next Asshurim, Assir, Assos. Permanent approvals 351. Forward checkpoint Damaris.

2026-12-14: Asshurim, Assir, Assos approved normal and verified in dc28c27968796bcde238fea6a03a3e32b5e62c63. Next Assur, Asswage, Asswaged. Permanent approvals 354. Forward checkpoint Damaris.

2026-12-14: Assur, Asswage, Asswaged approved normal and verified in 455853096fd3256fccb4af1e7d90a507dce23b37. Next Assyria, Assyrian, Assyrians. Permanent approvals 357. Forward checkpoint Damaris.

2026-12-14: Assyria, Assyrian, Assyrians approved normal and verified in c2b50fcc8f2a7842f97a3065a642497d23bb256a. Next Astaroth, Astonied, Asuppim. Permanent approvals 360. Forward checkpoint Damaris.

2026-12-14: Astonied approved as Astonid and verified in e55de76c6233a324ffe8dbd93e797f897977958d. Astaroth and Asuppim remain pending. Permanent approvals 361. Forward checkpoint Damaris.

2026-12-14: Astaroth and Asuppim approved normal and verified in f551bae1fd3c082bb7416b798170df3b69553174. Next Asyncritus, Atad, Atarah. Permanent approvals 363. Forward checkpoint Damaris.

2026-12-14: Asyncritus, Atad, Atarah approved normal and verified in a248bcbaf7a4690147349f6523ff331e93a9c0f1. Next Ataroth, Ataroth-adar, Ataroth-addar. Permanent approvals 366. Forward checkpoint Damaris.

2026-12-14: Ataroth, Ataroth-adar, Ataroth-addar approved normal and verified in a5627e9fcdddb549ebf9f6d42e9fabcf96e016db. Next Ater, Athach, Athaiah. Permanent approvals 369. Forward checkpoint Damaris.

2026-12-14: Ater, Athach, Athaiah approved normal and verified in 0bc615b70a8e6391c2da20bfc2f377b42244505c. Next Athaliah, Athenians, Athens. Permanent approvals 372. Forward checkpoint Damaris.

2026-12-14: Athaliah, Athenians, Athens approved normal and verified in d1b2196726f5619a264b8825de43cdc8bf4dcb68. Next Athirst, Athlai, Atonement. Permanent approvals 375. Forward checkpoint Damaris.

2026-12-14: Athirst approved as A-thirst and verified in 37b0298ea76652b99142ced7ea8cfff8f5545438. Athlai and Atonement pending confirmation. Permanent approvals 376. Forward checkpoint Damaris.

2026-12-14: Athlai and Atonement approved normal and verified in 51460fd704a976b2eb18c73b9aca2ae0f10e976f. Next Atonements, Atroth, Attai. Permanent approvals 378. Forward checkpoint Damaris.

2026-12-14: Athlai and Atonement approved normal and verified in dd0fcafa0df379b61a87d350079b5feadd00abcc. Next Atonements, Atroth, Attai. Permanent approvals 378. Forward checkpoint Damaris.

2026-12-14: Atonements, Atroth, Attai approved normal and verified in a3fdcebb4f8d36706e1c079e38af7be8bd97b39e. Next Attalia, Attent, Augustus. Permanent approvals 381. Forward checkpoint Damaris.

2026-12-14: Attalia normal, Attent as Attentt, Augustus as Awgustus approved and verified in f73131fde1434638ca5ed53052da1477a0f2158d. Next Aul, Austere, Ava. Permanent approvals 384. Forward checkpoint Damaris.

2026-12-14: Aul as Awl, Austere as Awsteer, Ava normal approved and verified in 9a88336f40a67ff32a555100b3361783f91addbf. Next Availeth, Aven, Avengeth. Permanent approvals 387. Forward checkpoint Damaris.

2026-12-14: Availeth as A-vayleth, Aven normal, Avengeth as A-venjeth approved and verified in 9bb40c333d21bcb2283558397d9f6602235873b5. Next Avim, Avims, Avites. Permanent approvals 390. Forward checkpoint Damaris.

2026-12-14: Avim, Avims, Avites approved normal and verified in 66f84e259a22f47ca0437900fdfb8e46943cbebe. Next Avith, Avouched, Awaked. Permanent approvals 393. Forward checkpoint Damaris.

2026-12-14: Avith and Awaked approved normal and verified in 0d727581a45d25df4f4d07fc6a61947fcd27bf6d. Avouched pending respelling retest. Permanent approvals 395. Forward checkpoint Damaris.

2026-12-14: Avouched as A-vowcht approved and verified in eeda13d286020474ca4555a9ad5c02c23e5af04d. Next Awakest, Awaketh, Axletrees. Permanent approvals 396. Forward checkpoint Damaris.

2026-12-14: Awakest, Awaketh, Axletrees approved normal and verified in e8d3eccf29837d08ba6ef1598474b7ac4dce0b7a. Next Azal, Azaliah, Azaniah. Permanent approvals 399. Forward checkpoint Damaris.

2026-12-14: Azal, Azaliah, Azaniah approved normal and verified in de4c001d863d3b1ac1a25d7c64463b5461bf8fa9. Next Azarael, Azareel, Azariah. Permanent approvals 402. Forward checkpoint Damaris.

2026-12-14: Azarael, Azareel, Azariah approved normal and verified in 3a00126ec42b04ffbdeaa7fc1e94957edfa407c9. Next Azaz, Azaziah, Azbuk. Permanent approvals 405. Forward checkpoint Damaris. User requests estimated remaining time each batch.

2026-12-14: Azaz as Az-zaz, Azaziah and Azbuk normal approved and verified in 3bd9541f3d6e4845df602546d18ea601cfe16cfd. Next Azekah, Azel, Azem. Permanent approvals 408. Forward checkpoint Damaris.

2026-12-14: Azekah, Azel, Azem approved normal and verified in e5d3d1bb34dee58c56af5a1615d9bbf5c0fff119. Next Azgad, Aziel, Aziza. Permanent approvals 411. Forward checkpoint Damaris.

2026-12-14: Azgad, Aziel, Aziza approved normal and verified in 39a87595960433d8abb421cb7e22c8a0fcdb6652. Next Azmaveth, Azmon, Aznoth-tabor. Permanent approvals 414. Forward checkpoint Damaris.

2026-12-14: Azmaveth, Azmon, Aznoth-tabor approved normal and verified in b4abdb7678b3e3ba369178130dfe9e469f9160ac. Next Azor, Azotus, Azriel. Permanent approvals 417. Forward checkpoint Damaris.

2026-12-14: Azor, Azotus, Azriel approved normal and verified in 67793b91adddec42489e633610636cb2ef6d4c7a. Resume after Azriel. Permanent approvals 420. Forward checkpoint Damaris.

2026-12-14: Azrikam, Azubah, Azur approved normal and verified in 79646c236432e6f931521bfdb220790dbd90944c. Next Azzah, Azzan, Azzur. Permanent approvals 423. Forward checkpoint Damaris.

2026-12-14: Azzah, Azzan, Azzur approved normal and verified in f6a2e3226b7d42aa3a22f9d30ad147596ee5774f. Next Baal, Baal-berith, Baal-gad. Permanent approvals 426. Forward checkpoint Damaris.

2026-12-14: Baal, Baal-berith, Baal-gad approved normal and verified in 178f172e8cd056ea4d8c0521e61fbbd8bd8f3837. Next Baal-hamon, Baal-hanan, Baal-hazor. Permanent approvals 429. Forward checkpoint Damaris.

2026-12-14: Baal-hamon, Baal-hanan, Baal-hazor approved normal and verified in 87a1dbc01681d53214b75894c67b8538858e933d. Resume after Baal-hazor. Permanent approvals 432. Forward checkpoint Damaris.

2026-12-14: Baal-hermon, Baal-meon, Baal-peor approved normal and verified in a12a880c477dfe7736eb5b335548f3b2bfb71bd0. Next Baal-perazim, Baal-shalisha, Baal-tamar. Permanent approvals 435. Forward checkpoint Damaris.

2026-12-14: Baal-perazim, Baal-shalisha, Baal-tamar approved normal and verified in 46e8e3598c2f15d5ece6d6430554da64e05a31e1. Next Baal-zebub, Baal-zephon, Baalah. Permanent approvals 438. Forward checkpoint Damaris.

2026-12-14: Baal-zebub, Baal-zephon, Baalah approved normal and verified in cbcc4bb2cb331bc686943b4cab9a00d52e5d5025. Resume after Baalah. Permanent approvals 441. Forward checkpoint Damaris.

2026-12-14: Baalath, Baalath-beer, Baale approved normal and verified in cd63e3cdc8b76928ec03ce4b0188e6fb3eaab4a0. Next Baali, Baalim, Baalis. Permanent approvals 444. Forward checkpoint Damaris.

2026-12-14: Baali, Baalim, Baalis approved normal and verified in ba03aa554d8e840b46738d3028af9518c809eac6. Resume after Baalis. Permanent register contains 448 entries; approved count requires status filtering. Forward checkpoint Damaris.

2026-12-14: Baana, Baanah, Baara approved normal and verified in 195d44e79943be43941049c204d5e3a52910e2b8. Permanent approvals 450 (one additional pending retest). Resume after Baara. Forward checkpoint Damaris.

2026-12-14: Baaseiah, Baasha, Babel approved normal and verified in c3634796ae8dd3db1bc6f897a76b048518397091. Permanent approvals 453. Resume after Babel. Forward checkpoint Damaris.

2026-12-14: Babylon, Babylonian, Babylonians approved normal and verified in 44478ce38173376e91761342ca56e4c95d626ce1. Permanent approvals 456. Resume after Babylonians. Forward checkpoint Damaris.

2026-12-14: Baca, Bahurim, Bajith approved normal and verified in 21d8be6a9945308b43f56f96d1a8fdcd4fa4210b. Permanent approvals 459. Resume after Bajith. Forward checkpoint Damaris.

2026-12-14: Balaam, Balac, Baladan approved normal and verified in adca5061b1d1b90829baefce662bebdc43c12814. Permanent approvals 462. Resume after Baladan. Forward checkpoint Damaris.

2026-12-14: Balak, Bamah, Bamoth approved normal and verified in ec8886d2731e06aac0c63560b984de422830d251. Permanent approvals 462. Resume after Bamoth. Forward checkpoint Damaris. On every approval, persist and read back canonical register, update handoff, cross-check next batch against source inventory and register before presentation, and report progress and daily time estimates.

2026-12-14: Re-read default branch and exact approval commit ec8886d2731e06aac0c63560b984de422830d251; Balak, Bamah, Bamoth verified approved. Correct permanent approval count: 465.

2026-12-14: Bamoth-baal, Bani, Baptist approved normal; commit 41cf4d2d51b45748ecb90ac7729f0086e72787d6; read-back statuses approved, approved, approved. Resume after Baptist; forward checkpoint Damaris. Broader vocabulary inventory still requires reconciliation.

2026-12-14: Barabbas, Barachel, Barachias approved normal (interpreting unqualified Approved as normal); commit 7396d4b2d87df3381ca3b340a8f8ea633704dd7f; read-back statuses approved, approved, approved; 471 approved. Resume after Barachias; forward checkpoint Damaris. Broader vocabulary reconciliation outstanding.

2026-12-14: Barak, Barbarian, Barbarians approved normal; commit be229a2ef6b6fcd14eff3e140109cf7210ac9db4; verified approved, approved, approved. Total 474. Resume after Barbarians. Report daily approvals against both daily goal and overall inventory; distinguish reconciled approvals from actual review date. Forward checkpoint Damaris; full vocabulary reconciliation outstanding.

2026-12-14: Barhumite, Bariah, Bar-jesus approved normal; commit ecf3682bc398b2f178738b82c9d6ac6791b4b7e6; verified approved, approved, approved. Total 477. Resume after Bar-jesus; forward checkpoint Damaris. Full vocabulary reconciliation outstanding.

2026-12-14: Bar-jona, Barkos, Barnabas approved normal; commit 9a26ad062a94b340d1e976177f7dad5b78679609; verified approved, approved, approved. Total 480. Resume after Barnabas; forward checkpoint Damaris. Full vocabulary reconciliation outstanding.

## Mandatory scope expansion — 2026-12-14
User explicitly requires testing ALL ordinary common words too, not merely uncommon words, names, compounds or context-dependent words. This supersedes earlier exclusion rules. Continue current pass and later backtrack from the beginning against the complete PCE vocabulary, including all previously skipped common words (e.g. Alas, Bands, Barley), common names, inflections and context-dependent pronunciations. Do not mark skipped words approved without listening approval. Reconcile complete vocabulary and canonical register, deduplicate already approved readings, and recalculate denominator; 12,143 remains provisional. Include ordinary words encountered going forward. Do not lose the current cursor.
Barsabas, Bartholomew, Bartimaeus approved normal; commit 477ae0f8bd18e657fa4c6ea396d1f1c4c1b41f42; verified approved, approved, approved. Total 483. Resume after Bartimaeus; forward checkpoint Damaris.

2026-12-14: Baruch and Barzillai approved normal; Bashan approved as user-directed Bayshan (no hyphen). Use same root for Bashan-havoth-jair, pending listener approval. Commit 76048b4615860388f171acbf64d4303fa8d4755e; verified approved, approved, approved. Total 486. Resume after Bashan; forward checkpoint Damaris. All common words included, backtrack later.

2026-12-14: Interpreted Approved as whole batch: Bashan-havoth-jair as Bayshan-hayvoth-jayer, Bashemath and Basmath normal. Commit 881dbb9e4bb1f96d18e611357a3532b498154ced; verified approved, approved, approved. Total 489. Resume after Basmath. Show three progress bars in one row (daily goal, today/total, overall), compact time estimates. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: basons, Bath-rabbim, Bath-sheba approved normal (unqualified approval). Commit 12fd96223d771f524032687cade4562474708ff2; verified approved, approved, approved. Total 492. Resume after Bath-sheba. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: Bath-shua approved Bat-shooa; Bavai and Bazlith approved originals. Commit 9d3833df210362895ba99b7c4bcce78d9aa3a6de; verified approved, approved, approved. Total 495. Resume after Bazlith. Label test blocks Originals and Respellings; keep progress in one row. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: Bazluth, Be, Bealiah approved originals (interpreted as batch approval); Be pronounced bee in isolation. Commit fea0f3e6e6430378a2f7e604ab3acda1dbdec91b; verified approved, approved, approved. Total 498. Resume after Bealiah. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: Bealoth, Bear, Beareth approved normal. Commit ca502030a3c7ffb27a1e384cd287a062fa427437; verified approved, approved, approved. Total 501. Resume after Beareth. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: Beasts, Beat, Beautiful approved normal. Commit 31d62008c77087001d58c55307f5418c069abe00; verified approved, approved, approved. Total 504. Resume after Beautiful. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: Beauty, Bebai, Because approved normal (unqualified approval). Commit 127d6168828cf0e2f8f903fba1b31bc8c1fdc12e; verified approved, approved, approved. Total 507. Resume after Because. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: Becher, Bechorath, Bedad approved normal (unqualified approval). Commit 2d346372a5e9cf95ee16a897dd407c1f2a3ee2cb; verified approved, approved, approved. Total 510. Resume after Bedad. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: Bedan, Bedeiah, Beeliada approved normal (unqualified approval). Commit 8f4a3a81b8aa2fee754542e38ce422e047360104; verified approved, approved, approved. Total 513. Resume after Beeliada. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: Beelzebub, Beer, Beera approved normal (unqualified approval). Commit 171c965edca3415e16a815a8df17cb9c81aff323; verified approved, approved, approved. Total 516. Resume after Beera. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: Beerah, Beer-elim, Beeri approved normal (unqualified approval). Commit a08c97a73f2ec483f05e1c6c58f82f57c04c3e65; verified approved, approved, approved. Total 519. Resume after Beeri. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: User explicitly confirms that approval means normal/original pronunciation unless they specify otherwise. Beer-lahai-roi, Beeroth, Beerothite approved normal. Commit 7ac21a527c0f9f56e6460cd9469891aff4f7e9b5; verified approved, approved, approved. Total 522. Resume after Beerothite. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: User requests only two progress graphs: today's goal and overall goal. Omit Today / Total graph. Keep estimated time remaining. Current pending batch Beerothites, Beer-sheba, Beesh-terah; no approval yet.

2026-12-14: Beerothites, Beer-sheba, Beesh-terah approved normal. Commit ab342118f91fc8d6070687d0e83ee42cd463f9c9; verified approved, approved, approved. Total 525. Resume after Beesh-terah. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: Before, Beforetime, Beginning approved normal. Commit 0e81a0c0aaebb4f3ec213e3fa15ba8c661d284c2; verified approved, approved, approved. Total 528. Resume after Beginning. All common words included, backtrack later; broader inventory reconciliation outstanding.

2026-12-14: Behind, Behold, Being approved normal. Commit dff896d4bf209019eb02f886bd6a5fffea8593cb; verified approved, approved, approved. Total 531. Resume after Being. All common words included, backtrack later; broader inventory reconciliation outstanding.


2026-12-14: Belial, Believe, Believest approved normal; commit 8c559066cad25955fcc94b30eaebf7cb0e953076; read-back verified approved, approved, approved. Total 539. Next Beloved, Belshazzar, Belteshazzar. All common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Beloved, Belshazzar, Belteshazzar approved normal; commit a51f010bf517d4c6c308f0d644d7e8baadf61394; read-back verified approved, approved, approved. Total 542. Next Ben, Benaiah, Ben-ammi. All common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Ben, Benaiah, Ben-ammi approved normal; commit 96796cfa1057624d9749c995230c60125e75e561; read-back verified approved, approved, approved. Total 545. Next Bene-berak, Bene-jaakan, Ben-hadad. All common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Bene-berak, Bene-jaakan, Ben-hadad approved normal; commit 85a4f5986dfaa7afd57a7802ff2e1b5ef9da2854; read-back verified approved, approved, approved. Total 548. Next Ben-hail, Ben-hanan, Beninu. All common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Ben-hail, Ben-hanan, Beninu approved normal; commit 98581e863da414b24ead8c1e275be538f72dd97b; read-back verified approved, approved, approved. Total 551. Next Benjamin, Benjamite, Benjamites. All common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Benjamin, Benjamite, Benjamites approved normal; commit 42cd3b0dc324de9e133c1c123cbfda9332188bb7; read-back verified approved, approved, approved. Total 554. Next Beno, Ben-oni, Ben-zoheth. All common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Beno, Ben-oni, Ben-zoheth approved normal; commit f05b204594ab57d0f462472f544301586d9c5545; read-back verified approved, approved, approved. Total 557. Next Beon, Beor, Bera. All common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Beon, Beor, Bera approved normal; commit 5c0d3bbafa00b87fcf65e7fd61235fc596fb4cfc; read-back verified approved, approved, approved. Total 560. Next Berachah, Berachiah, Beraiah. All common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Berachah, Berachiah, Beraiah approved normal; commit 8469e569483740f5d8b1f817818bf140b577ebd9; read-back verified approved, approved, approved. Total 563. Next Berea, Berechiah, Bered. All common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Berea and Berechiah approved originals; Bered approved Berrid. Commit c02ad6a6eb01b4db6bba356f9054f3a01776fc7c; read-back verified true. Total 566. Next Beri, Beriah, Beriites. Common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Beri, Beriah, Beriites approved originals. Commit 8954ee8a6937522cda75f1315d2674359d6b3c98; read-back verified true. Total 569. Next Berites, Berith, Bernice. Common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Berites, Berith, Bernice approved originals. Commit 40052c0c171eab058303656de0afe84d066530a5; read-back verified true. Total 572. Next Berodach-baladan, Berothah, Berothai. Common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Berodach-baladan, Berothah, Berothai approved originals. Commit 3128818510bb1d5ec68833261047fcfb32e4c5ec; read-back verified true. Total 575. Next Berothite, Besai, Beseech. Common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Berothite, Besai, Beseech approved originals. Commit 19db3bcb7d6418a59034509110a8556c1bd59cfe; read-back verified true. Total 578. Next Beside, Besides, Besodeiah. Common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Beside, Besides, Besodeiah approved originals. Commit 46fe40aad4c040a50c2dd10ce8ecead56b239d46; read-back verified true. Total 581. Next Besor, Betah, Beten. Common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Besor, Betah, Beten approved originals. Commit 63f2aa93c2cca59c1d5d062dab45bbea765148f0; read-back verified true. Total 584. Next Bethabara, Beth-anath, Beth-anoth. Common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Bethabara, Beth-anath, Beth-anoth approved originals. Commit b640c86130428f1836c4667a5b4740d9c1dcb128; read-back verified true. Total 587. Next Bethany, Beth-arabah, Beth-aram. Common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Bethany, Beth-arabah, Beth-aram approved originals. Commit 5c8a16388d976f7138b2f0d7320758fc85cf4a5b; read-back verified true. Total 590. Next Beth-arbel, Beth-aven, Beth-azmaveth. Common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Beth-arbel, Beth-aven, Beth-azmaveth approved originals. Commit 1a232409c73b2dc4b7c9f6bb3e694574f3e91ebe; read-back verified true. Total 593. Next Beth-baal-meon, Beth-barah, Beth-birei. Common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Beth-baal-meon, Beth-barah, Beth-birei approved originals. Commit 6e247297f5a4a05ceba5b55c550ada1891eac283; read-back verified true. Total 596. Next Beth-car, Beth-dagon, Beth-diblathaim. Common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Beth-dagon approved Bethdaygone; commit 09c9a9eb3bd2eb78dc8640d9a711233b18dcb6b9; read-back verified true. Total 597. Pending Beth-car, Beth-diblathaim. Common words included; broader vocabulary reconciliation outstanding.


2026-12-14: Reconciled 95 listener approvals after Beth-dagon through Canaanitess; register commit aff043474bbc944e1bf08520650e9bff36b682b0. Read-back verified 692 approved entries; no duplicates among recovered entries. Daily conversational count 571 not independently reconciled; denominator 12,143 provisional. Verify next targets against inventory and register; backtrack skipped ordinary words. IPA and recorded audio remain unverified where pending.


2026-12-14: Integrity reconciliation: Beth-eshcol excluded as unsupported candidate (commit b84eda5c8577560274ecafbece57b3dafec5b527; full PCE check pending). Recovered historical approvals Bethesda, Dabbasheth, Daberath originals and Dagon as Daygon (commit 55a3bd49712a820ddd62bc0f90974811287edda6); read-back verified 695 approved entries. Beth-her absent from name inventory; investigate before adding. Earlier Bethanee, bee-le-am and Sessareeah differ from later original approvals; retain latest unless user directs otherwise. Full conversation coverage, daily count and full vocabulary denominator not verified. Current review cursor Canaanitess; next inventory candidates Canaanitish, Candace, Canneh. Backtrack skipped entries and ordinary words; do not infer approvals.

2026-12-14: Explicit retest selection ORIGINAL for Bethany, Bileam, Caesarea; verified register commit 5f0a2f1c51a7c8f83989874b55548b2a970c6e85. Count unchanged 695. Earlier respellings superseded.

2026-12-14: Bethesda, Dabbasheth, Daberath original retests explicitly approved; read-back verified register commit 85921f72da255e4f02f89d5127c28b52526dccef. Count unchanged 695. Next uncertain retest Dagon.

2026-12-14: Daygon explicitly reconfirmed; register commit 6715841773e6e144c941bc8de627400c7e981a5e, count 695 unchanged. Historical conversation search identified uncertain Aaron, Aaronites, Abida, Abidan, Abimelech, Accho, Achshaph, Adadah, Akkub, Ahisamach, Ahishar, Ahithophel, Ahitub, Agar, Agag/Agagite. Retest unresolved selections and reconcile IPA separately. Historical search is not exhaustive. Resume new words after Canaanitess only after uncertainty review.

2026-12-14: User mandates comprehensive alphabetical retest of every previously approved word, in batches of three, including pending Aaron. Preserve approvals and IPA provenance; record explicit new retest evidence separately, no duplicate counts. Pause new-word cursor Canaanitess. Full retest baseline 695 approved plus Aaron pending; excluded Beth-eshcol not counted. Verify each batch against inventory and historical evidence; historical access incomplete. Start Aaron, Aaronites, Abiasaph (alphabetical register order).

2026-12-14: Comprehensive retest batch 1 Aaron, Aaronites, Abiasaph originals explicitly approved, read-back verified 7e874f169848d2eceb4c2be75abc7aab495675bd. Retested 3/696; approved 696 (Aaron newly approved). Next Abida, Abidan, Abimelech. IPA revalidation separate.

2026-12-14: Batch 2 partial: Abida uh-by-duh and Abidan uh-by-dan explicitly approved; Abimelech unresolved, unchanged. Register 30a3f51314e6c8c41281c98a2513d4535a997a02 read-back verified; 5/696 retested, 696 approvals. Always test actual saved playback respellings, save each explicit approval immediately, check normalized duplicate keys and read-back, update handoff every time. Original-only tests must not be represented as custom respelling tests.

2026-12-14: Abimelech original explicitly confirmed, read-back verified 7be7e6008cb26772a7f33a8c04b19d1a8261710c. Batch 2 complete; 6/696 retested, 696 approvals, zero normalized duplicate keys. Next abinadab, abishua, abishur. IPA validation remains separate.

2026-12-14: Batch 3 Abinadab, Abishua, Abishur originals explicitly approved. Register commit 8ab7182af4d62dd9ca99420503ae7627fe0a0ade; read-back verified=true; retested 9/696. Next abitub, abiud, abner.

2026-12-14: Batch 4 Abitub, Abiud, Abner originals selected; commit fd6fa4f082eefd3ec552a09a15cc1ae3e4a5a944 verified=true. Skip already comprehensively retested entries; also reconcile recent explicit historical retests before presenting them again. Next abraham, abram, accho.

2026-12-14: Batch 5 Abraham, Abram, Accho originals approved and replaced existing playback overrides in place. Seven recent explicit retests Bethany, Bileam, Caesarea, Bethesda, Dabbasheth, Daberath, Dagon reconciled into comprehensive count, not repeated. Register 7b2452788372f5c158d4edbeaf29cba5c55d5a42 verified=true; 22/696 retested; duplicates 0. Next achaia, achaicus, achan. Runtime integration and IPA verification separate.

2026-12-14: Batch 6 Achaia, Achaicus, Achan originals approved, replaced overrides; commit a4832885a1bfc7a50ec54702d9a63efce7eac72a verified=true; 25/696 retested, duplicates 0. Label each copy-paste block as original spelling or currently stored respelling; distinguish canonical override from inventory fallback. Next achbor, achim, achish.

2026-12-14: Batch 7 Achbor, Achim, Achish originals approved; canonical playback overrides replaced in place. Commit 125e0e4bb7413eeb4474e9c481d9abc7ea35d6a0 verified=true; 28/696 retested, duplicates 0. Next achshaph, adadah, adah.

2026-12-14: Batch 8 Achshaph, Adadah, Adah originals approved; canonical playback overrides replaced in place. Commit 9799f670cb423937f0892589600c0ecdf15807f8 verified=true; 31/696 retested, duplicates 0. Next adaiah, adalia, adam.

2026-12-14: Batch 9 Adaiah Uh-day-yuh, Adalia Uh-day-lee-uh, Adam original approved; canonical playback overrides updated in place. Commit 8b093bec12c574ee8d2b912efe41833cee412f61 verified=true; 34/696 retested, duplicates 0. Next adamah, adamant, adami.

2026-12-14: User reports wrong voice used; restart comprehensive retest from Aaron, ten words per batch. Prior 34 comprehensive confirmations invalidated, playback selections retained as candidates, 696 historical approvals not current-voice verified. Register d8a691482dfcccb70cd14af8d5ba8c2853adeed5. Confirm exact voice before counting new approvals.

2026-12-14: Voice restart batch 1: Aaron, Aaronites, Abiasaph, Abida, Abidan, Abimelech, Abinadab, Abishua, Abishur, Abitub originals approved; exact voice name not explicitly confirmed. Commit cafe50122c094a01946baf83d4a9905d5324db2b verified=true; 10/696 retested, duplicates 0. Next abiud, abner, abraham, abram, accho, achaia, achaicus, achan, achbor, achim.

2026-12-14: Voice restart batch 2 partial: five corrected Ach readings [["achaia","Akaya"],["achaicus","Akayicus"],["achan","Akan"],["achbor","Akbor"],["achim","Akim"]] explicitly approved. First five originals not explicitly approved; retain pending. Commit ec9a84a08fc0350b2adb7a997978dd23131a3830 verified=true; 15/696 retested, duplicates 0. UK IPA and exact voice name remain unverified. Next abiud, abner, abraham, abram, accho, achish, achshaph, adadah, adah, adaiah.

2026-12-14: Voice restart next ten: Abiud, Abner, Abraham, Abram, Accho, Achish, Achshaph, Adadah, Adah, Adaiah originals approved; exact voice name not explicitly confirmed. Commit ae8eb92d6f7bd3e1fe95ad1e89dd599dd2c1f40f verified=true; 25/696 retested, duplicates 0. Next adalia, adam, adamah, adamant, adami, adar, adbeel, addan, addar, addi.

2026-12-14: Mandatory root-family consistency check for all current and future pronunciation reviews. Cross-check linguistically related words against canonical approvals and inventory; preserve legitimate stress/vowel differences, do not infer common etymology from spelling alone. If a new selection conflicts with a previously approved related reading, notify user, list affected words and queue explicit retests; never silently overwrite or approve related words. Apply retrospectively to existing approvals. Adalia remains pending: user rejected adayleeah (aye sound); trial udayleeah not approved. No canonical reading changed.

2026-12-14: Adalia addayleeah explicitly approved and saved in place; 26/696 voice restart retests, duplicates 0. Other nine in prior batch still pending. Similar spelling candidates checked in inventory; etymological relationship and UK IPA not established, no related overrides changed. Commit 791855dd4739ea465faed274c6d5d443b90e8137.

2026-12-14: Adam and Adamah original spellings accepted together by listener ('Good'); root-family listening check passed by user. 26/696 retested; duplicates 0; verified=false; commit 3e39f09d92c49a543cf34a075533b823167f2047. Other eight pending; independent IPA verification pending.

Correction: subsequent canonical read-back confirmed Adam and Adamah; 28/696 retested. Earlier read-back was stale.

2026-12-14: Explicit eight-word approval [["adamant","Adamant"],["adami","Addam-e"],["adar","Addar"],["adbeel","Adbeel"],["addan","Addan"],["addar","Addar"],["addi","Add-e"],["addon","Addon"]]. Canonical readback true; 36/696 retests; duplicate keys 0. Adar/Addar intentionally share playback, distinct entries. Adami/Addi ending aligned by listener, not established shared etymology. Retrospective root audit of earlier 28 remains pending; independent UK IPA pending. Commit c6251dae16fdf370bb89eed0385e8ead6aeb82fe.

2026-12-14: Adin, Adina, Adino approved as [["adin","Addin"],["adina","Addina"],["adino","Addino"]]. Verified=true; 39/696 retested; duplicates 0. Initial vowel aligned by listener; UK IPA and etymology pending. Other seven pending; retrospective root audit pending. Commit 0900af5a3353aac369442f1334f839d94d5698c6.


2026-12-14: Root backtrack update — saved 21 explicit listener-approved respellings from the Aher/Ahi family into reports/pronunciation-audit/listener-approvals.json (Aher, Ahi, Ahiah, Ahiam, Ahian, Ahiezer, Ahihud, Ahijah, Ahikam, Ahilud, Ahimaaz, Ahiman, Ahimelech, Ahimoth, Ahinadab, Ahinoam, Ahio, Ahisamach, Ahishar, Ahithophel, Ahitub). Canonical playback_override replaced in place; per-entry root_backtrack status=listener_approved_respelling_saved. Register commit 30195e3a55e5b82a3774024a358150d6dc671d40. IPA remains unchanged and unverified; this is not a claim of phonetic/etymological verification. Ahoah and Ahohite are not present in the listener-approvals register and require inventory reconciliation before adding. Broader 125-entry retrospective root audit remains incomplete; do not mark overall backtrack complete.


2026-12-14: Adoni-root listening retest approved and saved for Adonibezek=Adonee-beh-zek, Adonijah=Adoneejah, Adonikam=Adoneekam, Adoniram=Adoneeram. Canonical playback_override replaced in place; comprehensive_retest round=root_consistency_backtrack status=approved; root_backtrack status=listener_approved_respelling_saved. Register commit 31fd139dc29c5fecb4127e77beb91b0f697309d3. IPA remains unchanged pending independent validation. This completes these four listener approvals only; full 125-entry retrospective root audit remains incomplete.


2026-12-14: App playback table reconciliation — applied 27 listener-approved respellings to ios/App/App/bible/pronunciation.json under `respelled` (Adonibezek, Adonijah, Adonikam, Adoniram; Aher/Ahi family entries; Ahoah=Ahhohah; Ahohite=Ahohite). Table revision p361. Added Ahoah and Ahohite to listener-approvals.json with explicit listener approval evidence and root_backtrack records. Register commit f081f1a56c146b7ca9116a27ecde91631b86a134; playback table commit cbfd48b292d38debd73e2a36c5ba4085b254e4f8. Both app targets share ios/App/App/bible/pronunciation.json in the repository. Read-back verification required before declaring this update complete. This reconciles the approved items discussed in the current backtrack; it does not complete the full 125-entry retrospective root audit. The remaining historical entries must be compared family-by-family, and IPA/audio verification remains separate.


2026-12-14: Root-audit reconciliation checkpoint (not completion). Canonical register has 699 entries; only 27 currently carry root_backtrack.status=listener_approved_respelling_saved. Playback table revision p361 includes 27 approved respellings and matches the register on read-back. Remaining 125-entry retrospective scope is not enumerated as a separate machine-readable list, so do not claim a completed 125/125 audit. Explicit follow-up conflict identified: Adonizedek has Adoni- spelling pattern but no listener-approved retest/root record; leave unchanged and queue for listening. Existing IPA for Adonibezek/Adonijah/Adonikam/Adoniram and Ahi-family entries still contains older divergent transcriptions (e.g. /biːzek/, /naɪ/, /haɪ/); preserve IPA provenance and do not silently rewrite it based on respellings. Current listener-approved playback overrides are the source of actual custom reading. Historical review status for most other entries is pending_browser_ryan; no new approvals inferred. Broader root families (including common words) require explicit etymological evidence and listener confirmation where playback differs. This checkpoint documents scope and prevents false completion claims.


Correction 2026-12-14: The 21 Aher/Ahi-family entries previously marked with root_backtrack were not also marked as current listener retests in the approval register. This has now been reconciled: review=approved, retest_status=listener_approved, and comprehensive_retest status=approved for all 21, based on the user's explicit approval of that batch. Register commit 24913a26f8ab26f9d9ab82395c6160253535293a; read-back verified all 21. This fixes the metadata inconsistency; it does not complete the remaining 125-entry audit.


2026-12-14 — FULL AUDIT RESTART, BATCH 1: User explicitly approved the original-spelling listening batch: Aaron, Aaronites, Abiasaph, Abida, Abidan, Abimelech, Abinadab, Abishua, Abishur, Abitub. Fresh-cycle markers written to both ryan-multilingual-retest.json and listener-approvals.json as cycle=full_restart_2026-12-14, batch=1. playback_text and playback_override set to the exact approved original spellings; previous respelling (notably Aaronites='ahrenites') superseded for this new cycle. Dictionary/IPA source revalidation and root-family comparison remain separate and must not be inferred from listener approval. Inventory commit d2ef4f679613fe51f820a9b15841b6aa28192cae; approval register commit 6e5a75c905df5b4d73e7172f5cc1f74b0d1ea9ed.


2026-12-14 — FULL AUDIT RESTART, BATCH 2: User explicitly approved original-spelling listening batch: Achim, Achish, Achshaph, Adadah, Adah, Adaiah, Adalia, Adam, Adamah, Adamant. Fresh-cycle markers written to inventory and approval register as cycle=full_restart_2026-12-14, batch=2; playback_text/playback_override set to exact approved original spellings. Listener approval does not by itself establish dictionary/IPA verification or shared-root status. Inventory commit 321391de524f3a9bc645f570aa4f43b9243c9777; approval register commit 2326bf9310ff078b28b7d8d2c0de96c05aa949ca.


2026-12-14 — FULL AUDIT RESTART, BATCH 3: User explicitly approved original-spelling listening batch: Adami, Adar, Adbeel, Addan, Addar, Addi, Addon, Ader, Adiel, Adin. Fresh-cycle markers written to inventory and approval register as cycle=full_restart_2026-12-14, batch=3; playback_text/playback_override set to exact approved original spellings. Listener approval does not by itself establish dictionary/IPA verification or shared-root status. Inventory commit 6b1984d49bda9c4e813f12a8c15ef61941140ef1; approval register commit ea0b2c0edb98ad887f2c8d5954174eb2a83a9761.


2026-12-14 — FULL AUDIT RESTART, BATCH 4: User explicitly approved listening batch: Adina, Adino, Adithaim, Adlai, Admah, Admatha, Adna, Adnah, Adoni-bezek, Adonijah. Fresh-cycle markers written to inventory and approval register as cycle=full_restart_2026-12-14, batch=4; playback_text/playback_override set to exact approved original spellings. Adoni-bezek inventory key is `adoni-bezek`, approval register key is `adonibezek`. Listener approval does not by itself establish dictionary/IPA verification or shared-root status. Inventory commit d6ac12092318bfacdc87025556c675989dc159d3; approval register commit 1dc00efa86f4f8e207452340ebdd8dc551af6f21.


2026-12-14 — FULL AUDIT RESTART, BATCH 5: User explicitly approved listening batch: Adonikam, Adoniram, Adoni-zedek, Adoraim, Adoram, Adrammelech, Adramyttium, Adriel, Adullam, Adullamite. Fresh-cycle markers written to inventory and approval register as cycle=full_restart_2026-12-14, batch=5; playback_text/playback_override set to exact approved original spellings. Adoni-zedek inventory key is `adoni-zedek`, approval register key is `adonizedek`. Listener approval does not by itself establish dictionary/IPA verification or shared-root status. Inventory commit 0cc29da2f42a30730a3bf439185ea287f343bade; approval register commit f364f78581d157d937ea53d7154db5c1b7ce28a0.


2026-12-14 — FULL BIBLE PRONUNCIATION PROJECT, RESTART BATCH 6: User approved Adummim, Aeneas, Aenon, Agabus, Agag, Agagite, Agar, Agrippa and Agur in original spelling; Agee approved as `Ag-ee`. Fresh-cycle markers written to inventory and approval register (cycle=full_restart_2026-12-14, batch=6). App pronunciation table updated with `agee: Ag-ee` (revision p362); other nine retain original spellings with no custom override. Inventory commit a2d4225499384cdacaab06d8658a1e479111eb12; register commit 934a9c92545ac5385fae71f0d5408bce069802f5; app pronunciation commit 7dc00d6d4681ba97386ebf68c182b4da04186c32. Project is now the full Bible pronunciation completion project, not the prior 125-word audit. Whole-Bible unique-word denominator still needs to be computed from the canonical PCE text; do not invent a denominator or mark full coverage until that inventory is generated.
