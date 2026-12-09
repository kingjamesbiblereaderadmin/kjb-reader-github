import { VERB_STEM_REPAIRS } from './verbStemRepairs.ts';
import { WIKTIONARY_REVIEWED_NAMES } from './wiktionaryReviewedNames.ts';
import { WIKTIONARY_ARCHAIC_SOURCE_REPAIRS } from './wiktionaryArchaic.ts';
import { MOBY_IPA } from './mobyIpa.ts';
import { MOBY_IPA_NAMES } from './mobyIpaNames.ts';
import { splitPossessive } from './speechPossessives.ts';

export const SPEECH_INPUT_REVISION = 'p10';
// Legacy dictionary keys identify recordings to REPLACE, not pronunciations
// to speak. Neither Moby IPA table is used in the active speech pipeline.
const changedSources = new Set([...WIKTIONARY_ARCHAIC_SOURCE_REPAIRS, ...Object.keys(WIKTIONARY_REVIEWED_NAMES), ...Object.keys(MOBY_IPA), ...Object.keys(MOBY_IPA_NAMES)]);
const sourceReplacement = text => [...text.matchAll(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g)].some(([word]) => {
  const root = splitPossessive(word).root.toLowerCase().replace(/-/g, '');
  return changedSources.has(root) || (root.endsWith('s') && changedSources.has(root.slice(0, -1))) || (root.endsWith('es') && changedSources.has(root.slice(0, -2)));
});
const verbs = new RegExp(`\\b(?:${Object.keys(VERB_STEM_REPAIRS).join('|')})(?:eth|est|edst)\\b`, 'i');
// Only units touched by these source fixes require a later recording. This
// neither starts recording nor claims that existing audio has been corrected.
export const needsSpeechInputRepair = text => /\b(?:sinai|arioch|antioch|jabbok|hukkok|maoch|ocran|read|lead|bow|learned|blessed|cursed|wound|liveth|livest|closest)\b/i.test(text) || verbs.test(text) || sourceReplacement(text);