// Whole-source inventory, not a claim that capitalization identifies every
// proper noun. Known table names and additional capitalized candidates are
// reported separately. Actual listening is never marked verified by this scan.
import { BIBLE_NAME_READINGS } from './bibleNameReadings.ts';
import { BIBLE_NAME_READINGS_REST } from './bibleNameReadingsRest.ts';
import { BIBLE_NAME_READINGS_REST2 } from './bibleNameReadingsRest2.ts';
import { MOBY_IPA_NAMES } from './mobyIpaNames.ts';
import { WIKTIONARY_IPA } from './wiktionaryIpa.ts';
import { WIKTIONARY_ARCHAIC } from './wiktionaryArchaic.ts';
import { PRONOUNCE, IPA_NAMES, speechText } from './speechText.ts';
import { normalizeSpeechText } from './normalizeSpeechText.ts';
import { buildSsml } from './speechSsml.ts';
import { SPOKEN_NAME_CORRECTIONS } from './spokenNameCorrections.ts';
import { BIBLE_NAME_READINGS_REST3 } from './bibleNameReadingsRest3.ts';
import { RARE_WORD_READINGS } from './rareWordReadings.ts';
import { speechSourceInventory } from './speechSourceInventory.ts';
import { splitPossessive } from './speechPossessives.ts';
import { WIKTIONARY_REVIEWED_NAMES } from './wiktionaryReviewedNames.ts';
import { WIKTIONARY_GREEK_NAMES } from './wiktionaryGreekNames.ts';

const keyOf = (word: string) => splitPossessive(word).root.toLowerCase().replace(/-/g, '');
const explicit = new Set([...Object.keys(SPOKEN_NAME_CORRECTIONS), ...Object.keys(BIBLE_NAME_READINGS), ...Object.keys(BIBLE_NAME_READINGS_REST), ...Object.keys(BIBLE_NAME_READINGS_REST2), ...Object.keys(BIBLE_NAME_READINGS_REST3), ...Object.keys(RARE_WORD_READINGS), ...Object.keys(MOBY_IPA_NAMES), ...Object.keys(WIKTIONARY_REVIEWED_NAMES), ...Object.keys(WIKTIONARY_GREEK_NAMES)]);

export async function bibleNameInventory() {
  // Re-evaluate the active pipeline for each audit. A previous inventory must
  // never certify readings cached before a pronunciation-table correction.
  const sourceInventory = await speechSourceInventory();
  const { books, verses, chapters } = sourceInventory;
  const words = new Map<string, any>();
  const add = (text: string, ref: string) => {
    const clean = normalizeSpeechText(text);
    for (const match of clean.matchAll(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g)) {
      const spelling = splitPossessive(match[0]).root;
      const key = keyOf(spelling);
      let row = words.get(key);
      if (!row) { row = { key, spelling, occurrences: 0, capital: 0, lower: 0, internal: 0, references: [] }; words.set(key, row); }
      row.occurrences += 1;
      if (/^[A-Z]/.test(spelling)) { row.capital += 1; row.spelling = spelling; if (/\S/.test(clean.slice(0, match.index))) row.internal += 1; }
      else row.lower += 1;
      if (row.references.length < 3 && !row.references.includes(ref)) row.references.push(ref);
    }
  };
  for (const item of sourceInventory.items) {
    // Stanza labels have their own English letter-name sources. Do not
    // confuse HE/NUN/AIN with the pronoun or the Biblical personal names.
    if (item.kind !== 'stanza') add(item.text, item.ref);
  }
  const rows = [...words.values()].filter(row => explicit.has(row.key) || row.capital > 0).map(row => {
    const knownName = explicit.has(row.key) || (row.capital > 0 && !!PRONOUNCE[row.key]);
    // A bare Nun or Ain is a Psalm 119 stanza. In verses it is a name.
    const spoken = speechText(`${row.spelling} here.`).text.replace(/ here\.$/, '');
    const source = WIKTIONARY_REVIEWED_NAMES[row.key] || WIKTIONARY_GREEK_NAMES[row.key] || WIKTIONARY_ARCHAIC[row.key] || WIKTIONARY_IPA[row.key];
    const ipa = IPA_NAMES[row.key] || null;
    const ssml = buildSsml(spoken, 'en-GB-RyanNeural', IPA_NAMES);
    // Compare against the cited dictionary, not merely whichever pin won.
    // An app override must not masquerade as a verified dictionary reading.
    const dictionaryReachesEngine = !!source?.ipa && ssml.includes(`ph="${source.ipa.replace(/\u0361/g, '').replace(/ɹ/g, 'r')}"`);
    const sourceKind = source ? 'wiktionary' : SPOKEN_NAME_CORRECTIONS[row.key] ? 'app_authored_whole_word' : ipa ? 'unverified_app_ipa_or_derived' : PRONOUNCE[row.key] ? 'unverified_respelling' : 'unverified_voice_default';
    const sourceAccent = source?.accent || null;
    const sourceAccentVerified = sourceAccent === 'British/RP';
    return { ...row, knownName, candidateOnly: !knownName, sourceKind, sourceAccent, sourceAccentVerified, spoken, ipa, dictionaryReachesEngine, pronunciationVerified: false,
      ...(source ? { sourceEntry: source.entry || row.key, sourceRevision: source.revision } : {}) };
  }).sort((a, b) => a.key.localeCompare(b.key));
  return { books, chapters, verses, notes: sourceInventory.items.filter(item => item.kind !== 'verse').length, rows };
}