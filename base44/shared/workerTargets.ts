// The staging baseline: every unit the reader speaks, with the printed PCE text
// and a clean speech text that carries NO pronunciation overrides.
//
// This is deliberately separate from speechText.ts. That module applies the
// production IPA, respellings and aliases; the external worker must hear the
// Authorised Version as printed, so an engine's own decisions are never mixed
// with Azure's approvals. Formatting only is removed, and the documented
// expansions (a chapter number said as words) are spelled out below.
//
// Chapter numbers are ONE shared recording each (150 in all): every book's
// `GEN:3:chapter` is an alias of `PSA:3:chapter`, exactly as the handoff says,
// so the worker is never asked to voice the same "Chapter 3" 66 times.

import { speechSourceInventory } from './speechSourceInventory.ts';
import { normalizeSpeechText } from './normalizeSpeechText.ts';

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

export function numberToWords(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 150) return String(value);
  if (n < 20) return ONES[n] || 'zero';
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
  return 'one hundred' + (n % 100 ? ' and ' + numberToWords(n % 100) : '');
}

// A verse's speech text is the printed verse with formatting markers removed.
// A stanza name is sent exactly as printed: the Hebrew letter name is the
// engine's own reading, not a respelling from this app.
function speechFor(kind, text, chapter) {
  if (kind === 'chapter') return 'Chapter ' + numberToWords(chapter);
  if (kind === 'stanza') return String(text || '').replace(/[¶\[\]]/g, '').replace(/\s+/g, ' ').trim();
  return normalizeSpeechText(text);
}

function refParts(ref) {
  const [book, chapter, third] = String(ref).split(':');
  return {
    book,
    chapter: Number(chapter) || 0,
    verse: /^\d+$/.test(third || '') ? Number(third) : 0,
  };
}

let cached = null;

export function baselineTargets() {
  if (!cached) {
    cached = build().catch((error) => {
      cached = null;
      throw error;
    });
  }
  return cached;
}

async function build() {
  const source = await speechSourceInventory();
  const items = [];
  const chapters = new Map();
  for (const item of source.items) {
    const { book, chapter, verse } = refParts(item.ref);
    if (item.kind === 'chapter') {
      let unit = chapters.get(chapter);
      if (!unit) {
        unit = {
          ref: 'PSA:' + chapter + ':chapter',
          kind: 'chapter',
          book: 'PSA',
          chapter,
          verse: 0,
          text: 'Chapter ' + chapter,
          speech: speechFor('chapter', item.text, chapter),
          aliases: [],
        };
        chapters.set(chapter, unit);
        items.push(unit);
      }
      unit.aliases.push(item.ref);
      continue;
    }
    items.push({ ref: item.ref, kind: item.kind, book, chapter, verse, text: item.text,
      speech: speechFor(item.kind, item.text, chapter), aliases: [] });
  }
  const missing = items.filter((item) => !item.speech);
  if (missing.length) throw new Error('Baseline speech text is empty for ' + missing[0].ref);
  if (chapters.size !== 150) throw new Error('Expected 150 shared chapter announcements, found ' + chapters.size);
  const aliases = {};
  for (const unit of chapters.values()) for (const alias of unit.aliases) aliases[alias] = unit.ref;
  return { items, books: source.books, chapters: source.chapters, verses: source.verses,
    chapterAnnouncements: chapters.size, aliases };
}

// The units a run covers. Deterministic and in printed order, so a cursor is a
// complete resume point: the same slice comes back after any restart.
export async function scopeTargets({ scope, book, chapter } = {}) {
  const { items } = await baselineTargets();
  // A chapter number is one shared recording (book PSA), so a book or chapter
  // run must pull in the shared unit for the numbers that book actually has.
  if (scope === 'book' && book) {
    const numbers = new Set(items.filter((item) => item.book === book).map((item) => item.chapter));
    return items.filter((item) => item.book === book || (item.kind === 'chapter' && numbers.has(item.chapter)));
  }
  if (scope === 'chapter' && book) {
    const number = Number(chapter);
    return items.filter((item) => (item.book === book && item.chapter === number)
      || (item.chapter === 0 && item.book === book)
      || (item.kind === 'chapter' && item.chapter === number));
  }
  return items;
}

export const STAGING_VOICES = ['vibevoice-realtime-0.5b-baseline-mike'];

export const AUDIO_SPEC = {
  format: 'mp3',
  sample_rate: 24000,
  channels: 1,
  bitrate_kbps: 48,
  mode: 'cbr',
  loudness_normalisation: false,
  added_silence: false,
};