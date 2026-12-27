// Word audit uses every matching printed verse, never a sample cap.
import { verseAudioRef } from './recordedVerseLookup.js';

export function buildWordList(books, bible, versesForChapter) {
  const words = new Map();
  for (const book of books) {
    const chapters = bible[book.apiName] || {};
    for (const chapter of Object.keys(chapters).map(Number).filter(n => Number.isInteger(n) && n > 0).sort((a,b) => a-b)) {
      for (const { verse, text } of (versesForChapter?.(book.apiName, chapter) ?? chapters[chapter])) {
        if (!Number.isInteger(Number(verse)) || Number(verse) < 1) continue;
        const plain = text.replace(/[[\]¶]/g, '').replace(/[\u2019\uFFFD\u000F]/g, "'");
        const tokens = plain.match(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g) || [];
        for (const word of new Set(tokens.map(t => t.toLowerCase().replace(/'s$/, '')))) {
          const entry = words.get(word) || { word, count: 0, refs: [] };
          entry.refs.push({ ref: verseAudioRef(book.abbr, chapter, Number(verse)), book: book.shortName,
            chapter, verse: Number(verse), text, auditWord: word });
          entry.count++;
          words.set(word, entry);
        }
      }
    }
  }
  return [...words.values()].sort((a,b) => a.word.localeCompare(b.word));
}

export const displayRef = row => row.book + ' ' + row.chapter + ':' + row.verse;

// Old marks were made while listening to a single verse. Never assume that
// those passes applied to every verse. Preserve the exact recorded context.
export function migrateMarks(marks, words) {
  const index = new Map(words.map(row => [row.word, row]));
  return Object.fromEntries(Object.entries(marks).map(([word, mark]) => {
    if (!mark?.result || mark.verses) return [word, mark];
    const verse = index.get(word)?.refs.find(r => r.ref === mark.ref || displayRef(r) === mark.ref);
    if (!verse) return [word, mark];
    return [word, { allPassed: false, verses: { [verse.ref]: { result: mark.result, ipa: mark.ipa || '', label: displayRef(verse) } } }];
  }));
}

export function verseMark(mark, ref) {
  return mark?.verses?.[ref] ?? (mark?.allPassed ? { result: 'pass' } : undefined);
}

export function markVerse(mark, verse, result, ipa = '') {
  const next = { allPassed: !!mark?.allPassed, verses: { ...mark?.verses } };
  if (result === 'unmarked' && !next.allPassed) delete next.verses[verse.ref];
  else next.verses[verse.ref] = { result, ipa, label: displayRef(verse) };
  return next;
}

export function passAll(mark) {
  // Retain explicit contextual fixes; they must be resolved individually.
  return { allPassed: true, verses: Object.fromEntries(Object.entries(mark?.verses || {}).filter(([, m]) => m.result === 'fix')) };
}

export function reviewCounts(row, mark) {
  if (!mark?.allPassed && !mark?.verses) return { passed: 0, fixes: 0, remaining: row.count };
  let passed = 0, fixes = 0;
  for (const verse of row.refs) {
    const result = verseMark(mark, verse.ref)?.result;
    if (result === 'pass') passed++;
    if (result === 'fix') fixes++;
  }
  return { passed, fixes, remaining: row.count - passed - fixes };
}

export function fixLines(marks) {
  return Object.entries(marks).sort(([a], [b]) => a.localeCompare(b)).flatMap(([word, mark]) => {
    if (mark?.result === 'fix' && !mark.verses) return [word + ' | ' + mark.ref + ' | ' + (mark.ipa || 'no IPA yet')];
    return Object.entries(mark?.verses || {}).filter(([, m]) => m.result === 'fix')
      .map(([ref, m]) => word + ' | ' + (m.label || ref) + ' | ' + (m.ipa || 'no IPA yet'));
  });
}
