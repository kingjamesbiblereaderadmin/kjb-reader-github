// Listener-approved synthesis-only text readings. These are exact verse/word
// occurrence decisions for Ryan Dragon HD; never substitute them in PCE display
// text or enable extra overrides for the native device voices.
import { BOOK_CODES, resolveBibleBook } from './bibleBookCodes.ts';
import { BOOK_ORDER } from './biblePceData.ts';
export const CONTEXT_TEXT_VOICE = 'en-GB-Ryan:DragonHDLatestNeural';
// sub: keep the printed word and give the voice an alias for it.
// direct-respelling: send the respelling in place of the word.
export type ContextTextAction = 'sub' | 'direct-respelling';
export interface ContextTextReading { method: ContextTextAction; text: string }
export interface ContextTextRule {
  word: string; // lower case, one whole speech token
  spoken: Partial<Record<ContextTextAction, string>>;
  // One action for every occurrence of the word in the verse, in reading order.
  verses: Readonly<Record<string, readonly ContextTextAction[]>>;
}
export const ACCURSED_ACTIONS: Readonly<Record<string, readonly ContextTextAction[]>> = {
  'DEU:21:23': ['direct-respelling'],
  'JOS:6:17': ['direct-respelling'],
  'JOS:6:18': ['sub', 'direct-respelling', 'sub'],
  'JOS:7:1': ['sub', 'sub'],
  'JOS:7:11': ['sub'],
  'JOS:7:12': ['direct-respelling', 'sub'],
  'JOS:7:13': ['sub', 'sub'],
  'JOS:7:15': ['sub'],
  'JOS:22:20': ['sub'],
  '1CH:2:7': ['sub'],
  'ISA:65:20': ['direct-respelling'],
  'ROM:9:3': ['direct-respelling'],
  '1CO:12:3': ['direct-respelling'],
  'GAL:1:8': ['direct-respelling'],
  'GAL:1:9': ['direct-respelling'],
};
export const ACCURSED_ALIAS = 'accursid';
export const ACCURSED_LITERAL = 'akurst';
export const CONTEXT_TEXT_RULES: readonly ContextTextRule[] = [
  { word: 'accursed', spoken: { sub: ACCURSED_ALIAS, 'direct-respelling': ACCURSED_LITERAL }, verses: ACCURSED_ACTIONS },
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
      const method = readings[i];
      const spoken = rule.spoken[method];
      if (!spoken) throw new Error(`Approved ${rule.word} has no ${method} reading: ${ref}`);
      if (actions.has(hit.index!)) throw new Error(`Conflicting context rules for ${rule.word}: ${ref}`);
      actions.set(hit.index!, { method, text: spoken });
    });
  }
  return actions;
}
