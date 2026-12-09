import { VERB_STEM_REPAIRS } from './verbStemRepairs.ts';
import { WIKTIONARY_REVIEWED_NAMES } from './wiktionaryReviewedNames.ts';
import { WIKTIONARY_ARCHAIC_SOURCE_REPAIRS } from './wiktionaryArchaic.ts';
import { MOBY_IPA } from './mobyIpa.ts';
import { MOBY_IPA_NAMES } from './mobyIpaNames.ts';
import { splitPossessive } from './speechPossessives.ts';
import { PRONOUNCE } from './speechText.ts';

export const SPEECH_INPUT_REVISION = 'p11';
// The Greek names of the New Testament now read from Wiktionary
// (wiktionaryGreekNames.ts) instead of an app-written reading, where the two
// actually differ. Only those are listed: a name the dictionary agrees with the
// app on sounds exactly as it did, so voicing its verses again would spend
// money on audio that is already right.
const GREEK_SOURCE_REPLACEMENTS = [
  'zebedee', 'mary', 'magdalene', 'timaeus', 'alexander', 'apelles', 'nereus', 'candace',
  'lucius', 'tiberius', 'judaea', 'samaria', 'bethlehem', 'bethesda', 'arimathea', 'abilene',
  'philadelphia', 'macedonia', 'macedonian', 'athens', 'areopagus', 'armageddon', 'jezebel',
  'beelzebub', 'pharisee', 'scythian', 'italian', 'egyptian',
  'mammon', 'epicurean', 'grecian', 'corinthian', 'thessalonian', 'galatian',
];
// A written reading whose syllables include a word of its own ("AN-tee-ok") or
// a single letter is read as that word or letter by the voice, which is what
// came out as "AN-tee-okay". Every such reading is now phonemes, so those
// verses are voiced again.
const misreadableRespellings = Object.entries(PRONOUNCE)
  .filter(([, reading]) => reading.includes('-') && reading.toLowerCase().split('-').some(segment => segment.length === 1 || segment === 'ok' || segment === 'okay'))
  .map(([word]) => word.replace(/-/g, ''));
// Legacy dictionary keys identify recordings to REPLACE, not pronunciations
// to speak. Neither Moby IPA table is used in the active speech pipeline.
const changedSources = new Set([...WIKTIONARY_ARCHAIC_SOURCE_REPAIRS, ...Object.keys(WIKTIONARY_REVIEWED_NAMES), ...GREEK_SOURCE_REPLACEMENTS, ...misreadableRespellings, ...Object.keys(MOBY_IPA), ...Object.keys(MOBY_IPA_NAMES)]);
const sourceReplacement = text => [...text.matchAll(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g)].some(([word]) => {
  const root = splitPossessive(word).root.toLowerCase().replace(/-/g, '');
  return changedSources.has(root) || (root.endsWith('s') && changedSources.has(root.slice(0, -1))) || (root.endsWith('es') && changedSources.has(root.slice(0, -2)));
});
const verbs = new RegExp(`\\b(?:${Object.keys(VERB_STEM_REPAIRS).join('|')})(?:eth|est|edst)\\b`, 'i');
// Only units touched by these source fixes require a later recording. This
// neither starts recording nor claims that existing audio has been corrected.
export const needsSpeechInputRepair = text => /\b(?:sinai|arioch|antioch|jabbok|hukkok|maoch|ocran|read|lead|bow|learned|blessed|cursed|wound|liveth|livest|closest)\b/i.test(text) || verbs.test(text) || sourceReplacement(text);