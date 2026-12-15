// The verses whose text prints a word the dictionaries now say.
//
// The library was voiced from the printed text, so a reading pinned after a
// verse was recorded only reaches that verse when the verse is voiced again.
// Filing the new take under its own key (:p5) is what makes the audio index
// prefer it without the reader changing: a plain take ranks above every other
// revision, and a higher number wins, so p5 is served in place of p3 the moment
// it exists.
//
// Only the words that were pinned for the first time are targeted - the Old
// Testament names (mobyIpaNames.ts) and the archaic vocabulary
// (wiktionaryArchaic.ts). A verse whose words were already pinned when its take
// was made is left alone: voicing it again would pay for audio that is already
// right.

import { loadPceBible, BOOK_ORDER, processVerse } from './biblePceData.ts';
import { BOOK_CODES } from './bibleBookCodes.ts';
import { MOBY_IPA_NAMES } from './mobyIpaNames.ts';
import { WIKTIONARY_ARCHAIC } from './wiktionaryArchaic.ts';
import { BIBLE_NAME_READINGS } from './bibleNameReadings.ts';
import { BIBLE_NAME_READINGS_REST } from './bibleNameReadingsRest.ts';
import { BIBLE_NAME_READINGS_REST2 } from './bibleNameReadingsRest2.ts';
import { RARE_WORD_READINGS } from './rareWordReadings.ts';
import { isSplitVerbForm } from './verbEndings.ts';
import { normalizeSpeechText } from './normalizeSpeechText.ts';
import { needsWholeWordRepair, WHOLE_WORD_REVISION } from './spokenNameCorrections.ts';
import { COMMON_NAME_IPA } from './commonNameReadings.ts';
import { splitPossessive } from './speechPossessives.ts';
import { ED_SYLLABLE_WORDS, ED_SYLLABLE_RE, ED_REVISION } from './edSyllableIpa.ts';
import { SHORT_A_WORDS, SHORT_A_RE } from './shortAIpa.ts';
import { speechText, hasIpa, PRONOUNCE, DERIVED_IPA } from './speechText.ts';
import { SHORT_I_E } from './respellToIpa.ts';
import { BIBLE_NAME_READINGS_REST3 } from './bibleNameReadingsRest3.ts';
import { JOINED_WORD_WORDS, JOINED_ENGLISH_READINGS } from './joinedWordReadings.ts';
import { SPEECH_INPUT_REVISION, needsSpeechInputRepair } from './speechInputRevision.ts';
import { recordingCoverage } from './recordingCoverage.ts';
import { SPEECH_READING_FIXES, READING_REVOICE_WORDS, READING_FIXED_REVISION, NAME_READING_WORDS, NAME_READING_REVISION } from './speechReadingFixes.ts';
import { needsSenseRecording, SENSE_RECORDING_REVISION } from './senseRecordingRevision.ts';

export const PIN_REVISION = 'p5';
// Only compounds that were actually derived, not ones already sourced in IPA.
// One targeted take replaces all earlier compound-converter mistakes.
export const ENGLISH_COMPOUND_REVISION = 'p21';
// The approved whole-word doeth → dooeth reading must replace every older take.
export const DOETH_REVISION = 'p22';
const needsDoethFix = (text: string) => /\bdoeth\b/i.test(text);
const ENGLISH_COMPOUND_WORDS = new Set(Object.keys(JOINED_ENGLISH_READINGS).filter(word => !hasIpa(word)));
const needsEnglishCompoundFix = (text: string) => {
  for (const match of text.matchAll(/[A-Za-z][A-Za-z'-]*/g)) {
    if (ENGLISH_COMPOUND_WORDS.has(splitPossessive(match[0]).root.toLowerCase())) return true;
  }
  return false;
};
// The silent-e verbs the "-eth" / "-est" tables were missing. Their takes were
// voiced with the stem closed ("us-eth", "riz-est"), which shortens the vowel -
// the same fault that made "ruleth" say "rawleth". A verse printing one is
// voiced again under this key, which the audio index serves above every older
// take, so the corrected reading replaces the old one without the reader
// changing.
export const CORRECTION_REVISION = 'p12';
const SILENT_E_FIXED = new Set([
  'baketh', 'baptizeth', 'declareth', 'liketh', 'loseth', 'maketh', 'riseth', 'useth', 'waketh', 'wipeth',
  'abodest', 'approvest', 'baptizest', 'barest', 'becamest', 'blasphemest', 'despisest', 'hirest',
  'inquirest', 'opposest', 'persecutest', 'requirest', 'risest', 'smitest', 'usest', 'writest',
  'pleaseth', 'trembleth', 'stumbleth', 'kindleth', 'handleth', 'coupleth', 'sprinkleth',
  'meddleth', 'intermeddleth', 'entangleth', 'bridleth', 'lotheth',
  'smotest', 'weavest', 'treasurest',
  'promisedst', 'desiredst', 'defiledst', 'chargedst', 'provokedst', 'sacrificedst',
  'executedst', 'humbledst', 'preparedst', 'refusedst', 'receivedst',
]);
const needsSilentEFix = (text: string) => {
  for (const match of text.matchAll(WORD_RE)) {
    if (SILENT_E_FIXED.has(splitPossessive(match[0]).root.toLowerCase())) return true;
  }
  return false;
};
// The "-ieth" verbs whose stem is printed with i ("studieth", "prophesieth").
// They used to be split "studi-ith", and "studi" is not a word the voice can
// read, so the stem keeps its y now ("study-ith"). A verse printing one is
// voiced again under this key.
export const Y_STEM_REVISION = 'p13';
const Y_STEM_FIXED = new Set([
  'envieth', 'glorieth', 'marrieth', 'occupieth', 'pitieth',
  'prophesieth', 'studieth', 'supplieth', 'wearieth',
]);
const needsYStemFix = (text: string) => {
  for (const match of text.matchAll(WORD_RE)) {
    if (Y_STEM_FIXED.has(splitPossessive(match[0]).root.toLowerCase())) return true;
  }
  return false;
};
// The words a listener reported sounding wrong (speechReadingFixes.ts): the
// reading was converted from a respelling into mangled phonemes, so the take
// recorded from it says the word wrong. A verse printing one is voiced again
// under the newest key.
const READING_REVOICE = new Set(READING_REVOICE_WORDS);
const needsReadingFix = (text: string) => {
  for (const match of text.matchAll(WORD_RE)) {
    if (READING_REVOICE.has(splitPossessive(match[0]).root.toLowerCase())) return true;
  }
  return false;
};
// Every reading the converter used to mangle, so the verses printing one can be
// voiced again. Two faults, both fixed in respellToIpa.ts: an unstressed written
// e was reduced to /ɪ/ ("Elizabeth" came out "ɪlɪzəbɪθ", "Melchizedek"
// "mɪlˈkɪzədɪk", "Mizpeh" "ˈmɪzpɪ"), and a g was softened before e, i or y
// ("Gibeon" "dʒɪbiən", "Gethsemane" "dʒeθˈseməni", even "hunger" "hʌndʒə").
// The takes already filed were voiced from those readings, so each verse
// printing such a word is filed under this key instead.
export const CORRECTED_READING_REVISION = 'p18';
const CORRECTED_READING_WORDS = (() => {
  const set = new Set<string>();
  for (const [word, reading] of Object.entries(PRONOUNCE)) {
    if (!reading.includes('-')) continue;
    const hit = reading.split('-').some((syllable) => {
      if (/[A-Z]/.test(syllable)) return false;
      const lower = syllable.trim().toLowerCase();
      if (/g[ei]|gy/.test(lower)) return true;
      if (/(?:ee|ea|ey|er|ye|ie)/.test(lower)) return false;
      if (SHORT_I_E.has(lower) || lower.endsWith('es')) return false;
      return /e[bcdfghjklmnpqrstvwxyz]/.test(lower);
    });
    if (!hit) continue;
    set.add(word);
    set.add(`${word}s`);
    if (/s$/.test(word)) set.add(`${word}es`);
  }
  return set;
})();
const needsCorrectedReading = (text: string) => {
  for (const match of text.matchAll(WORD_RE)) {
    if (CORRECTED_READING_WORDS.has(splitPossessive(match[0]).root.toLowerCase())) return true;
  }
  return false;
};

// "Refuse" as a noun — "the refuse of the wheat" (Amos 8:6), "the offscouring
// and refuse" (Lamentations 3:45) — had no rule settling its sense, so the voice
// said the verb ("re-FYOOZ") over a heap of chaff. The noun's reading is pinned
// now (senseReadings.ts), so a verse that prints it is voiced again under this
// key. Every verb use ("refuse to let him go") keeps the take it already has.
export const REFUSE_FIXED_REVISION = 'p19';
const needsRefuseFix = (text: string) => /\brefuse\s+(?:of|in)\b/i.test(text);

// The names the Authorised Version ends in "-ites" (Levites, Jebusites,
// Kohathites, Benjamites and the rest). Their readings are written in syllables
// ("LEE-vites"), and the converter was making the plural "es" a syllable of its
// own, so every one of them was voiced "LEE-vy-tiss" — an extra syllable that
// is not in the name. The converter keeps the plural to one syllable now, so a
// verse printing one of these names is voiced again under this key.
export const ITES_FIXED_REVISION = 'p20';
const ITES_FIXED_WORDS = (() => {
  const set = new Set<string>();
  for (const [word, reading] of Object.entries(PRONOUNCE)) {
    // Only a reading the converter actually derives: a name with a dictionary
    // transcription never went through the syllable rules.
    if (!Object.prototype.hasOwnProperty.call(DERIVED_IPA, word)) continue;
    const last = reading.split('-').pop() || '';
    // The "-ites" plural the converter was making two syllables of, and every
    // reading written with a bare y ("BIG-vy", "MAH-lye", "TAL-my"), which it
    // was reading /i/ instead of /aɪ/ — "BIG-vee", "MAH-lee". Both are the
    // converter's own rules, so the whole family is found here rather than by
    // listing names.
    const pluralEs = /[aeiou][bcdfgklmprtv]es$/i.test(last);
    const yVowel = /y(?![aeiou])/i.test(reading);
    if (pluralEs || yVowel) {
      set.add(word);
      set.add(`${word}s`);
    }
  }
  // Arah: read "AY-ruh", and the reader hears it as "AY-roo". Its reading is
  // the open "ah" now ("AH-rah"), which no rule finds, so it is named here.
  set.add('arah');
  return set;
})();
const needsItesFix = (text: string) => {
  for (const match of text.matchAll(WORD_RE)) {
    if (ITES_FIXED_WORDS.has(splitPossessive(match[0]).root.toLowerCase())) return true;
  }
  return false;
};

// The names whose takes were heard being spelled out (speechReadingFixes.ts).
// "Abed-nego" is printed with a hyphen and spoken as one word, so the text is
// tested with its hyphens removed as well as printed.
const NAME_READING = new Set(NAME_READING_WORDS);
const needsNameReading = (text: string) => {
  for (const form of [text, text.replace(/-/g, '')]) {
    for (const match of form.matchAll(WORD_RE)) {
      if (NAME_READING.has(splitPossessive(match[0]).root.toLowerCase())) return true;
    }
  }
  return false;
};
// The words whose reading changed after the sweep of every verb ending in the
// text: the nouns and place names the -eth rule used to split ("teeth" read
// "te-ith", "Moresheth-gath" read "moresh-ith-gath"), the stems left with no
// vowel of their own ("rattl-ith", "trickl-ith"), and the silent-e stems the
// -est and -edst tables were missing ("movedst", "valuest", "fleeth"). A verse
// printing one is voiced again under this key.
export const STEM_FIXED_REVISION = 'p14';
const STEM_FIXED = new Set(['teeth', 'moresheth', 'zareth', 'fleeth', 'valuest', 'movedst', 'subduedst']);
const needsStemFix = (text: string) => {
  for (const match of text.matchAll(WORD_RE)) {
    const word = splitPossessive(match[0]).root.toLowerCase();
    if (STEM_FIXED.has(word)) return true;
    // A verb stem with a syllabic l ("rattleth") is the same fault the list
    // above names, found by rule so a word never listed is caught too.
    if (/^[a-z]{4,}eth$/.test(word) && /[^aeiouy]{2}l$/.test(word.slice(0, -3))) return true;
  }
  return false;
};
// A compound name printed with a hyphen ("Kirjath-jearim", "Beth-el") is pinned
// under its joined spelling. Its reading only reaches the voice now that the
// SSML lookup tries the joined form, so every take recorded before this reads
// the two halves off their letters ("JEER-im" for Jearim).
const COMPOUND_RE = /[A-Za-z]+(?:-[A-Za-z]+)+/g;
const needsCompoundPin = (text: string) => {
  for (const match of text.matchAll(COMPOUND_RE)) {
    const printed = match[0].toLowerCase();
    if (!hasIpa(printed) && hasIpa(printed.replace(/-/g, ''))) return true;
  }
  return false;
};
// The reading of the archaic endings ("come-ith", "pleas-ist") and the short
// "a" (pass, last, after). A verse carrying either needs a take voiced after
// those changed, and the newest key is what the audio index serves, so it is
// checked before the older revisions.
export const READING_REVISION = 'p7';
const SPLIT_ENDING = /-(?:ith|ist|idst)\b/;
const needsNewReading = (text: string) => SHORT_A_RE.test(text) || SPLIT_ENDING.test(speechText(text).text);

// Every form of every pinned word: the word itself, its plural, and the "-es"
// plural of a word that already ends in s. A plural is the same word with an
// English ending (speechText.ts derives its IPA), so a verse reading "the
// Jebusites" is re-voiced along with one reading "the Jebusite".
// The archaic spellings given an app respelling (speechText.ts, PRONOUNCE)
// after the audit of every word in the text. They are targeted too: a verse
// already recorded read the letters of "musick" or "subtil", so it needs a take
// that says the word.
const ARCHAIC_RESPELLED = [
  'musick', 'publick', 'publickly', 'rasor', 'subtil', 'lothe', 'catterpiller',
  'caterpiller', 'catterpillers', 'caterpillers', 'chesnut', 'cuckow', 'villany',
  'lunatick', 'heretick', 'havock', 'intreaty', 'intreaties', 'expences', 'pluckt',
  'fetcht', 'forsomuch', 'handywork', 'suretiship', 'crookbackt', 'motheaten',
  'dryshod', 'selfwill', 'selfwilled', 'mighties', 'counsellers', 'seatward',
  'handstaves', 'firstfruit', 'firstripe', 'mercyseat', 'winefat', 'townclerk',
  'bishoprick', 'bondservice', 'lookingglasses', 'couchingplace', 'fallowdeer',
  'eveningtide', 'hungerbitten', 'swaddlingband', 'winterhouse', 'restingplace',
  'feedingplace', 'covenantbreakers', 'unblameable', 'unblameably', 'unreproveable',
  // The readings taken from the watchOS app (speechText.ts): words the voice
  // read off their letters, now spelled for it on both platforms.
  'chedorlaomer', 'esaias', 'hereticks', 'jubile', 'melchisedec', 'mephibosheth',
  'mizpah', 'selah', 'shibboleth', 'tirhakah', 'urim',
];

const PINNED = (() => {
  const set = new Set<string>();
  // The Bible's proper names (bibleNameReadings.ts) are pinned for the same
  // reason: a verse that prints one was recorded before the reading existed.
  for (const word of [...ED_SYLLABLE_WORDS, ...SHORT_A_WORDS, ...Object.keys(WIKTIONARY_ARCHAIC), ...Object.keys(MOBY_IPA_NAMES), ...ARCHAIC_RESPELLED, ...JOINED_WORD_WORDS, ...Object.keys(BIBLE_NAME_READINGS), ...Object.keys(BIBLE_NAME_READINGS_REST3), ...Object.keys(BIBLE_NAME_READINGS_REST), ...Object.keys(BIBLE_NAME_READINGS_REST2), ...Object.keys(RARE_WORD_READINGS)]) {
    set.add(word);
    set.add(`${word}s`);
    if (/s$/.test(word)) set.add(`${word}es`);
  }
  return set;
})();

const WORD_RE = /[A-Za-z][A-Za-z'-]*/g;

// The words pinned after the library's last pass: the last of the Old Testament
// names (bibleNameReadingsRest3.ts), the joined AV spellings
// (joinedWordReadings.ts), "unlearned", and the wilderness of Sin. A verse
// printing one of them was voiced from a table that did not have it yet, so it
// is filed under a newer key (:p8) whatever else it prints. That is what makes
// the audio index serve the new take in place of the p5 one the verse already
// has: a plain re-walk would find the old take and skip the verse.
export const LATEST_REVISION = 'p8';
const LATEST_PINS = new Set<string>([
  ...Object.keys(BIBLE_NAME_READINGS_REST3),
  ...JOINED_WORD_WORDS,
  'unlearned',
]);

const needsLatestPin = (text: string) => {
  // "Sin" capitalised is the place (Exodus 16:1, Ezekiel 30:15), said "Seen".
  if (/\bSin\b/.test(text)) return true;
  for (const match of text.matchAll(WORD_RE)) {
    if (LATEST_PINS.has(splitPossessive(match[0]).root.toLowerCase())) return true;
  }
  return false;
};

// Every name given its own reading in commonNameReadings.ts. The library was
// voiced before those readings existed, so a verse printing one has to be
// voiced once more or the reader keeps hearing the letters. Hyphenated names
// ("Beth-el") are keyed joined, so the text is also tested with its hyphens
// removed.
const COMMON_NAME_RE = new RegExp(`\\b(?:${Object.keys(COMMON_NAME_IPA).join('|')})\\b`, 'i');
const needsCommonName = (text: string) => COMMON_NAME_RE.test(text) || COMMON_NAME_RE.test(text.replace(/-/g, ''));

// The Authorised Version hyphenates compound names ("Beth-lehem", "Beth-el",
// "En-gedi", "Obed-edom"). The spoken text joins each one into a single word,
// but the library was recorded before it did, so a verse printing one is voiced
// again to say the name whole.
const HYPHEN_NAME = /\b[A-Z][A-Za-z']*(?:-[A-Za-z']+)+\b/;

export function pinnedIn(text: string) {
  text = normalizeSpeechText(text);
  // A verse printing one of the corrected silent-e verbs is a candidate in its
  // own right. It used to count only through the words it prints besides, so a
  // verse whose only such word was "coupleth" or "trembleth" (Exodus 26:10,
  // Psalm 104:32) was never queued and kept its old take.
  if (needsDoethFix(text) || needsItesFix(text) || needsCorrectedReading(text) || needsNameReading(text) || needsSenseRecording(text) || needsReadingFix(text) || needsStemFix(text) || needsYStemFix(text) || needsSilentEFix(text) || needsSpeechInputRepair(text) || needsWholeWordRepair(text) || needsCommonName(text) || HYPHEN_NAME.test(text)) return true;
  for (const match of text.matchAll(WORD_RE)) {
    const word = splitPossessive(match[0]).root.toLowerCase();
    // A verse printing a pinned word, or an archaic verb whose -est / -edst
    // ending the voice used to run together, needs a take voiced from the
    // corrected reading.
    if (PINNED.has(word) || isSplitVerbForm(word)) return true;
  }
  return false;
}

// Which verses of a book print a pinned word. Reading the book's whole text
// costs more than voicing a wave, and the answer only changes when the readings
// do, so a warm worker keeps it: a run that picks the same book up again goes
// straight to voicing instead of re-reading it.
const candidateCache = new Map<string, { ref: string; text: string; expected: string }[]>();
// Keyed by revision as well as book: a warm worker that read a book before the
// readings changed would otherwise keep handing out its old candidate list,
// filing new takes under the old revision key. With the revision in the key, a
// bump (p10 -> p11) reads the text again and files the corrected reading.
const candidateKey = (bookCode: string) => `${DOETH_REVISION}:${ENGLISH_COMPOUND_REVISION}:${ITES_FIXED_REVISION}:${REFUSE_FIXED_REVISION}:${CORRECTED_READING_REVISION}:${SENSE_RECORDING_REVISION}:${SPEECH_INPUT_REVISION}:${CORRECTION_REVISION}:${READING_FIXED_REVISION}:${bookCode}`;

export async function pinCandidatesForBook(bookCode: string) {
  const cached = candidateCache.get(candidateKey(bookCode));
  if (cached) return cached;
  const bible: any = await loadPceBible();
  const index = BOOK_CODES.indexOf(bookCode);
  if (index < 0) throw new Error(`Unknown book code: ${bookCode}`);
  const book = BOOK_ORDER[index];
  const candidates: { ref: string; text: string; expected: string }[] = [];
  Object.entries(bible[book] || {}).forEach(([chapter, verses]) => {
    if (!Array.isArray(verses)) return;
    verses.forEach((verse: any) => {
      const text = processVerse(verse, { book, chapter: Number(chapter) }).text;
      if (!pinnedIn(text)) return;
      const ref = `${bookCode}:${chapter}:${verse.verse}`;
      const normalized = normalizeSpeechText(text);
      // The newest reading first: a take voiced under it carries every fix, so
      // a verse that prints an old pinned word as well is filed under the newer
      // key rather than being left on audio recorded before the fix.
      const revision = needsDoethFix(normalized)
         ? DOETH_REVISION
         : needsEnglishCompoundFix(normalized)
        ? ENGLISH_COMPOUND_REVISION
        : needsItesFix(normalized)
        ? ITES_FIXED_REVISION
        : needsRefuseFix(normalized)
        ? REFUSE_FIXED_REVISION
        : needsCorrectedReading(normalized)
        ? CORRECTED_READING_REVISION
        : needsNameReading(normalized)
        ? NAME_READING_REVISION
        : needsSenseRecording(normalized)
        ? SENSE_RECORDING_REVISION
        : needsReadingFix(normalized)
        ? READING_FIXED_REVISION
        : needsStemFix(normalized)
        ? STEM_FIXED_REVISION
        : needsYStemFix(normalized)
        ? Y_STEM_REVISION
        : needsSilentEFix(normalized) || needsCompoundPin(normalized)
        ? CORRECTION_REVISION
        : needsSpeechInputRepair(normalized)
        ? SPEECH_INPUT_REVISION
        : needsLatestPin(normalized)
        ? LATEST_REVISION
        : needsNewReading(normalized)
          ? READING_REVISION
          : ED_SYLLABLE_RE.test(normalized)
            ? ED_REVISION
            : needsWholeWordRepair(normalized) || needsCommonName(normalized) ? WHOLE_WORD_REVISION : PIN_REVISION;
      candidates.push({ ref, text, expected: `${ref}:${revision}` });
    });
  });
  candidateCache.set(candidateKey(bookCode), candidates);
  return candidates;
}

// How many verses the corrected-name pass will voice in all. Counted once from
// the text (no database calls) and kept, so "verses left to voice" can include
// the re-voice without walking the whole Bible on every call.
export async function totalPinCandidates(db: any) {
  const page = await db.entities.TtsStat.filter({ key: 'pins_total' }, { limit: 1 });
  const row = (page.items || page)[0];
  if (row && Number(row.verses) > 0) return Number(row.verses);
  let total = 0;
  for (const code of BOOK_CODES) total += (await pinCandidatesForBook(code)).length;
  const body = { key: 'pins_total', verses: total, updated: new Date().toISOString() };
  if (row) await db.entities.TtsStat.update(row.id, body);
  else await db.entities.TtsStat.create(body);
  return total;
}

// The corrected-name pass walks the Bible book by book and clears its cursor
// when the last book is done. Nothing is packed, built or sent to Google Play
// until that has happened: a pack built mid-pass carries the old takes and the
// release would ship without the corrected pronunciations.
export async function pinPassProgress(db: any) {
  const page = await db.entities.TtsStat.filter({ key: 'pins_queue' }, { limit: 1 });
  const row = (page.items || page)[0];
  let remaining = 0;
  let senseRemaining = 0;
  let senseTotal = 0;
  // Count exact missing references. Old p5 takes must not count as repaired p6
  // takes, and duplicate rows must not make the remaining count hit zero early.
  for (let at = 0; at < BOOK_CODES.length; at += 6) {
    const books = await Promise.all(BOOK_CODES.slice(at, at + 6).map(code => pinTargetsForBook(db, code)));
    remaining += books.reduce((total, book) => total + book.pending.length, 0);
    for (const book of books) {
      senseTotal += book.candidates.filter(item => item.expected.endsWith(`:${SENSE_RECORDING_REVISION}`)).length;
      senseRemaining += book.pending.filter(item => item.expected.endsWith(`:${SENSE_RECORDING_REVISION}`)).length;
    }
  }
  return { remaining, complete: !!row && (row.book || '') === '' && remaining === 0,
    senseRevision: SENSE_RECORDING_REVISION, senseTotal, senseRemaining };
}

export async function namesPassComplete(db: any) {
  return (await pinPassProgress(db)).complete;
}

export async function pinTargetsForBook(db: any, bookCode: string) {
  // The list of verses is cached; which of them already have their take is
  // asked of the database every time, so a verse is never voiced twice.
  const candidates = await pinCandidatesForBook(bookCode);
  const coverage = await recordingCoverage(db, candidates);
  return { candidates, pending: coverage.pending };
}