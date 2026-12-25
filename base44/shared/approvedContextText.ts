// Listener-approved synthesis-only text actions. These are exact verse/word
// occurrence decisions for Ryan Dragon HD; never substitute them in PCE display
// text or enable extra overrides for the native device voices.
import { BOOK_CODES, resolveBibleBook } from './bibleBookCodes.ts';
import { BOOK_ORDER } from './biblePceData.ts';
export const CONTEXT_TEXT_VOICE = 'en-GB-Ryan:DragonHDLatestNeural';
export type ContextTextAction = 'sub' | 'direct-respelling';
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
// partial or mismatched verse rather than shifting a later occurrence's reading.
export function approvedTextActions(text: string, voice: string, ref: string): ReadonlyMap<number, ContextTextAction> {
  const actions = new Map<number, ContextTextAction>();
  if (voice !== CONTEXT_TEXT_VOICE) return actions;
  const readings = ACCURSED_ACTIONS[contextVerseRef(ref)];
  if (!readings) return actions;
  const hits = [...text.matchAll(SPEECH_TOKEN)].filter(m => m[0].toLowerCase() === 'accursed');
  if (hits.length !== readings.length) throw new Error('Approved accursed occurrence count mismatch: ' + ref);
  for (let i = 0; i < readings.length; i++) actions.set(hits[i].index!, readings[i]);
  return actions;
}
