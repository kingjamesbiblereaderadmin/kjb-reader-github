// The pronunciation tables handed to the device voices on Apple Watch, Apple TV
// and Vision Pro.
//
// The recorded library and the device voices must say a name the same way, so
// this assembles the tables the recorder already speaks from (speechText.ts,
// heteronyms.ts, verbEndings.ts) rather than keeping a second copy that drifts.
// Nothing here invents a reading: it only collects what those files hold.
//
// Pronunciation.swift reads the result as pronunciation.json in the app bundle.

import { isApprovedWord, APPROVED_IPA_RULES, APPROVED_WORDS } from './approvedContextSsml.ts';
import { RESPELL } from './heteronyms.ts';
import { PRONOUNCE, ETH_SILENT_E, IPA_NAMES } from './speechText.ts';
import { EST_VERBS, NON_VERB_WORDS } from './verbEndings.ts';

// The corrections the native apps carry. Bump when a table changes so the
// version shown in the app's settings says which readings it is speaking.
const REVISION = 'listener-2026-12-19-r1';

export function nativePronunciationTables() {
  // The respellings are written with capitals on the stressed syllable, which
  // is easier to read and edit; the voice is handed the lower-case form, as the
  // recorder is.
  const plain: Record<string, string> = {};
  for (const [word, reading] of Object.entries(PRONOUNCE)) {
    if (isApprovedWord(word) || IPA_NAMES[word.toLowerCase()]) continue;
    plain[word.toLowerCase()] = String(reading).toLowerCase();
  }
  const eth: Record<string, string> = {};
  for (const [word, reading] of Object.entries(ETH_SILENT_E)) {
    if (isApprovedWord(word) || IPA_NAMES[word.toLowerCase()]) continue;
    eth[word.toLowerCase()] = String(reading).toLowerCase();
  }
  const est: Record<string, string> = {};
  for (const [word, reading] of Object.entries(EST_VERBS)) {
    if (isApprovedWord(word) || IPA_NAMES[word.toLowerCase()]) continue;
    est[word.toLowerCase()] = String(reading).toLowerCase();
  }
  const respelled: Record<string, string> = {};
  for (const [word, reading] of Object.entries(RESPELL)) {
    if (isApprovedWord(word) || IPA_NAMES[word.toLowerCase()]) continue;
    respelled[word.toLowerCase()] = String(reading).toLowerCase();
  }

  const ipa = Object.fromEntries(Object.entries(IPA_NAMES).filter(([word]) => !isApprovedWord(word)));
  for (const rule of APPROVED_IPA_RULES) {
    // Context-sensitive readings stay in the contextual engine.
    if (!rule.before && !rule.after && !APPROVED_IPA_RULES.some(other => other.word === rule.word && (other.before || other.after))) {
      ipa[rule.word] = rule.ipa;
    }
  }
  return {
    revision: REVISION,
    // Words the sentence decides: "whoso readeth" against "have ye not read".
    respelled,
    // The pinned IPA: names and archaic words the voice would otherwise guess.
    ipa,
    // The app's own readings for the words no dictionary transcribes.
    plain,
    eth,
    est,
    nonVerbs: NON_VERB_WORDS,
    approvedWords: APPROVED_WORDS,
    approvedRules: APPROVED_IPA_RULES,
  };
}