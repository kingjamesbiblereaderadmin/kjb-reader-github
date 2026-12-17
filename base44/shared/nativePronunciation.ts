// The pronunciation tables handed to the device voices on Apple Watch, Apple TV
// and Vision Pro.
//
// The recorded library and the device voices must say a name the same way, so
// this assembles the tables the recorder already speaks from (speechText.ts,
// heteronyms.ts, verbEndings.ts) rather than keeping a second copy that drifts.
// Nothing here invents a reading: it only collects what those files hold.
//
// Pronunciation.swift reads the result as pronunciation.json in the app bundle.

import { RESPELL } from './heteronyms.ts';
import { PRONOUNCE, ETH_SILENT_E, IPA_NAMES, LISTENER_RESPELL_OVERRIDES } from './speechText.ts';
import { possessiveRespelling } from './speechPossessives.ts';
import { EST_VERBS, NON_VERB_WORDS } from './verbEndings.ts';

// The corrections the native apps carry. Bump when a table changes so the
// version shown in the app's settings says which readings it is speaking.
const REVISION = 'p52';

export function nativePronunciationTables() {
  // The respellings are written with capitals on the stressed syllable, which
  // is easier to read and edit; the voice is handed the lower-case form, as the
  // recorder is.
  const plain: Record<string, string> = {};
  for (const [word, reading] of Object.entries(PRONOUNCE)) {
    if (IPA_NAMES[word.toLowerCase()]) continue;
    plain[word.toLowerCase()] = String(reading).toLowerCase();
  }
  // "naked" for the device voices only: Pronunciation.swift leaves the word as
  // printed, and no table carried a reading for it. A respelling rather than an
  // IPA pin, because the watch hands the engine plain text and drops IPA. Kept
  // out of the shared tables so the recorded library's speech input, and so its
  // recordings, do not change. Reading: Wiktionary, naked /ˈneɪkɪd/.
  if (!IPA_NAMES.naked && !plain.naked) plain.naked = 'nay-kid';
  const eth: Record<string, string> = {};
  for (const [word, reading] of Object.entries(ETH_SILENT_E)) {
    if (IPA_NAMES[word.toLowerCase()]) continue;
    eth[word.toLowerCase()] = String(reading).toLowerCase();
  }
  const est: Record<string, string> = {};
  for (const [word, reading] of Object.entries(EST_VERBS)) {
    if (IPA_NAMES[word.toLowerCase()]) continue;
    est[word.toLowerCase()] = String(reading).toLowerCase();
  }
  const respelled: Record<string, string> = {};
  for (const [word, reading] of Object.entries(RESPELL)) {
    if (IPA_NAMES[word.toLowerCase()]) continue;
    respelled[word.toLowerCase()] = String(reading).toLowerCase();
  }

  // Retain active listener-approved names in the same native speech-only table.
  for (const [word, reading] of Object.entries(LISTENER_RESPELL_OVERRIDES)) {
    const spoken = reading.toLowerCase();
    respelled[word] = spoken;
    respelled[`${word}'s`] = possessiveRespelling(spoken, "'s");
    if (word.endsWith('s')) respelled[`${word}'`] = spoken;
  }

  return {
    revision: REVISION,
    // Words the sentence decides: "whoso readeth" against "have ye not read".
    respelled,
    // The pinned IPA: names and archaic words the voice would otherwise guess.
    ipa: IPA_NAMES,
    // The app's own readings for the words no dictionary transcribes.
    plain,
    eth,
    est,
    nonVerbs: NON_VERB_WORDS,
  };
}