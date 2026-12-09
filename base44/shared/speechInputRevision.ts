import { VERB_STEM_REPAIRS } from './verbStemRepairs.ts';

export const SPEECH_INPUT_REVISION = 'p9';
const verbs = new RegExp(`\\b(?:${Object.keys(VERB_STEM_REPAIRS).join('|')})(?:eth|est|edst)\\b`, 'i');
// Only units touched by these source fixes require a later recording. This
// neither starts recording nor claims that existing audio has been corrected.
export const needsSpeechInputRepair = text => /\b(?:sinai|read|lead|learned|blessed|cursed|wound|liveth|livest|closest)\b/i.test(text) || verbs.test(text);