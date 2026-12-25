// Listener-approved synthesis-only text readings. These are exact verse/word
// occurrence decisions for Ryan Dragon HD; never substitute them in PCE display
// text or enable extra overrides for the native device voices.
import { BOOK_CODES, resolveBibleBook } from './bibleBookCodes.ts';
import { BOOK_ORDER } from './biblePceData.ts';
export const CONTEXT_TEXT_VOICE = 'en-GB-Ryan:DragonHDLatestNeural';
// sub: keep the printed word and give the voice an alias for it.
// direct-respelling: send the respelling in place of the word.
// ipa: an IPA phoneme, sent exactly as approved (syllable dots included).
// original: the printed spelling alone, overriding any broader word rule.
export type ContextTextAction = 'sub' | 'direct-respelling' | 'ipa' | 'original';
export interface ContextTextReading { method: ContextTextAction; text: string }
export interface ContextTextRule {
  word: string; // lower case, one whole speech token
  readings: Readonly<Record<string, ContextTextReading>>;
  // One reading key for every occurrence of the word in the verse, in order.
  verses: Readonly<Record<string, readonly string[]>>;
}
export const ACCURSED_READINGS: Readonly<Record<string, ContextTextReading>> = {
  alias: { method: 'sub', text: 'accursid' },
  syllabifiedIpa: { method: 'ipa', text: 'ə.ˈkɜː.sɪd' },
  ipa: { method: 'ipa', text: 'əˈkɜːsɪd' },
  original: { method: 'original', text: '' },
  // Not listening-approved: spoken from the printed spelling until reviewed.
  pending: { method: 'original', text: '' },
};
export const ACCURSED_VERSES: Readonly<Record<string, readonly string[]>> = {
  'DEU:21:23': ['pending'],
  'JOS:6:17': ['syllabifiedIpa'],
  'JOS:6:18': ['alias', 'pending', 'alias'],
  'JOS:7:1': ['syllabifiedIpa', 'original'],
  'JOS:7:11': ['alias'],
  'JOS:7:12': ['pending', 'alias'],
  'JOS:7:13': ['alias', 'alias'],
  'JOS:7:15': ['alias'],
  'JOS:22:20': ['alias'],
  '1CH:2:7': ['alias'],
  'ISA:65:20': ['pending'],
  'ROM:9:3': ['pending'],
  '1CO:12:3': ['original'],
  'GAL:1:8': ['ipa'],
  'GAL:1:9': ['pending'],
};
export const CONTEXT_TEXT_RULES: readonly ContextTextRule[] = [
  { word: 'accursed', readings: ACCURSED_READINGS, verses: ACCURSED_VERSES },
  // Approved for this verse only; other occurrences of Rahab are unchanged.
  { word: 'rahab', readings: { syllabifiedIpa: { method: 'ipa', text: 'ˈreɪ.hæb' } }, verses: { 'JOS:6:17': ['syllabifiedIpa'] } },
  // The approved Joshua 6:17 sample has no phoneme on "live".
  { word: 'live', readings: { original: { method: 'original', text: '' } }, verses: { 'JOS:6:17': ['original'] } },
  { word: 'calleth', readings: { ipa: { method: 'ipa', text: 'ˈkɔːlɪθ' } }, verses: { '1CO:12:3': ['ipa'] } },
];
export const SPEECH_TOKEN = /[A-Za-z]+(?:[-'][A-Za-z]+)*(?:(?<=[sS])'(?=\W|$))?/g;

export function contextVerseRef(ref: string): string {
  // Full reference, canonical/abbreviated book code, optional audio revision.
  // Do not confuse headings or notes with verse references.
  const m = ref.trim().match(/^(.+?)[ :](\d+):(\d+)(?::p\d+)?$/i);
  if (!m) return '';
  const book = resolveBibleBook(m[1]);
  const code = book && BOOK_CODES[BOOK_ORDER.indexOf(book)];
  return code ? `${code}:${Number(m[2])}:${Number(m[3])}` : '';
}

// Whole-verse token offsets, computed once before tone segmentation. Reject a
// partial or mismatched verse rather than shifting a later occurrence's reading,
// and reject two rules that claim the same word.
export function approvedTextActions(text: string, voice: string, ref: string,
  rules: readonly ContextTextRule[] = CONTEXT_TEXT_RULES): ReadonlyMap<number, ContextTextReading> {
  const actions = new Map<number, ContextTextReading>();
  const verse = voice === CONTEXT_TEXT_VOICE ? contextVerseRef(ref) : '';
  if (!verse) return actions;
  const tokens = [...text.matchAll(SPEECH_TOKEN)];
  for (const rule of rules) {
    const readings = rule.verses[verse];
    if (!readings) continue;
    const hits = tokens.filter(m => m[0].toLowerCase() === rule.word);
    if (hits.length !== readings.length) throw new Error(`Approved ${rule.word} occurrence count mismatch: ${ref}`);
    hits.forEach((hit, i) => {
      const reading = rule.readings[readings[i]];
      if (!reading) throw new Error(`Approved ${rule.word} has no ${readings[i]} reading: ${ref}`);
      if (actions.has(hit.index!)) throw new Error(`Conflicting context rules for ${rule.word}: ${ref}`);
      actions.set(hit.index!, reading);
    });
  }
  return actions;
}
