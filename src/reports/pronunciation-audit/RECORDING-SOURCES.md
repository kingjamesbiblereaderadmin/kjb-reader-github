# What the recorded library uses for pronunciation

Checked 2026-12-08 against the code that actually voices the recordings.

The recorded clips are produced by `base44/functions/voiceToGithub/entry.ts`,
which calls `speechText()` in `base44/shared/speechText.ts` and then
`synthesizeSpeech()` in `base44/shared/azureSpeech.ts`. Wiktionary is now the
first source: a word in `base44/shared/wiktionaryIpa.ts` keeps its printed
spelling and is sent to the engine as an IPA phoneme tag.

## From Wiktionary (primary source)

| What | Where | In the recordings |
| --- | --- | --- |
| 17 corrected words, each with entry and revision | `base44/shared/wiktionaryIpa.ts` | Yes, as IPA phoneme tags |
| 22 Hebrew stanza names, ALEPH to TAU | `base44/shared/stanzaPronunciations.ts` | Yes, via `normalizeSpeechText.ts`, in Psalm 119 |

The 17 words: baal, doth, ephod, hallowed, jubile, maketh, omer, pharaoh,
phoebe, saith, selah, shew, shewn, shibboleth, sojourn, sojourner, teraphim.

Selection rule: where an entry prints several British (RP) or UK
transcriptions, the first one printed is used. The tie bar (U+0361) is dropped
and ɹ is written r for the speech engine; nothing else is altered.

## From Moby Pronunciator II (public domain, second source)

| What | Where | In the recordings |
| --- | --- | --- |
| 89 corrected words Wiktionary has no pronunciation for | `base44/shared/mobyIpa.ts` | Yes, as IPA phoneme tags |

Source: *Moby Pronunciator II* by Grady Ward, 177,267 entries, released into the
public domain and published as Project Gutenberg eBook 3205
(https://www.gutenberg.org/ebooks/3205). Public domain carries no attribution
requirement; it is credited anyway.

The 89 include Enos (`ˈiːnəs`, i.e. EE-nos), Hezekiah, Nebuchadnezzar,
Melchizedek, Jehoshaphat, Isaiah, Nehemiah, Habakkuk, Pharaoh and Bartholomew.

Moby's ASCII phone set is converted to IPA for a British voice: `(@)`→eə,
`@r`→ɜː, `eI`→eɪ, `aI`→aɪ, `oU`→əʊ, `AU`→aʊ, `Oi`→ɔɪ, `dZ`→dʒ, `tS`→tʃ,
`&`→æ, `A`→ɒ, `O`→ɒ, `E`→e, `I`→ɪ, `U`→ʊ, `N`→ŋ, `S`→ʃ, `T`→θ, `D`→ð,
`Z`→ʒ, `@`→ə, `i`→iː, `u`→uː, `-`→aɪə, `'`→ˈ, `,`→ˌ. Square brackets (optional
phones) are dropped. Moby's r is American: it is kept only before a vowel, and
after a vowel before a consonant it colours that vowel (ɒr→ɑː, ər→ɜː, iːr→ɪə)
before being dropped, with a final -er becoming ə.

Two honest caveats: Moby is a 1993 American database, and its proper-name
entries came from a synthesiser-generated list its own notes describe as
unproofed. It is therefore coverage and corroboration, not a guarantee. Ten
entries where it is wrong or too American to follow (methuselah, zerubbabel,
gamaliel, gerah, ephod, baal, shew, cornelius, syracuse, sojourn) are recorded in
`MOBY_DIVERGENCES` with the reason and keep the app's own reading.

Where both dictionaries have a word, Wiktionary wins: `IPA_NAMES` spreads Moby
first and Wiktionary over it.

No copyrighted dictionary is used, and no Strong's data is used anywhere in the
speech pipeline.

## Not from Wiktionary

| What | Count | Where |
| --- | --- | --- |
| Corrected words with no Wiktionary pronunciation at all | 204 of 221 | `PRONOUNCE` in `base44/shared/speechText.ts` |
| Context rules for words the AV spells alike | 22 entries plus part-of-speech branches | `RESPELL` and `say()` in `base44/shared/heteronyms.ts` |
| Written syllable breaks for -eth verbs | 154 | `ETH_SILENT_E` in `base44/shared/speechText.ts` |
| General -eth and -est splitting | rule | `base44/shared/verbEndings.ts` |

The 204 are the real limit, not a shortcut. Two of them were checked line by
line and recorded with their revision in `WIKTIONARY_NO_ENGLISH_PRONUNCIATION`
(`base44/shared/wiktionaryIpa.ts`):

- **Enos**, en.wiktionary.org/wiki/Enos, revision 96194133: the English entry
  has an etymology, a proper-noun section, a translations table and anagrams.
  It has no pronunciation section. The only one on the page belongs to Old
  Czech.
- **Methuselah**, en.wiktionary.org/wiki/Methuselah, revision 95938488: the
  pronunciation section contains nothing but `{{rfp|en}}`, Wiktionary's marker
  for a pronunciation still wanted.

Neither word can be cited to Wiktionary, so both keep the app's own respelling.
The same is true of Hezekiah, Sennacherib, Nebuchadnezzar, Melchizedek,
Zerubbabel, Mephibosheth and Jehoshaphat, among others.

For reference, Wiktionary does give Enoch as `/ˈiːnək/`, `/ˈiːnɒk/` (revision
95939037). That is the neighbouring Hebrew name, not Enos, so it is not used as
Enos's pronunciation.

## Cache and re-recording

A clip's key is the verse reference (`BOOK:CH:V:p3`), not its text, so changing
a pronunciation never invalidates audio already recorded. The Wiktionary values
apply to clips made from now on. An earlier verse is only voiced again when its
clip is removed or its key changes.

## Not used for the recordings

`base44/functions/ttsVerse/entry.ts` holds 68 IPA pins. That function voices
verses the library has no clip for, and generation in it is currently switched
off, so those pins do not reach the recorded library.
