import { speechSourceInventory } from './speechSourceInventory.ts';
import { pinCandidatesForBook } from './pinTargets.ts';
import { noteCandidatesForBook } from './noteTargets.ts';
import { BOOK_CODES } from './bibleBookCodes.ts';
import { PLAIN_REVISION } from './pronunciationTargets.ts';

// Every logical unit the player requests, resolved to its CURRENT expected
// take. Verses, notes and announcements are not interchangeable.
let cached;
export async function requiredRecordingTargets() {
  if (cached) return cached;
  const source = await speechSourceInventory();
  const revisions = new Map();
  for (const book of BOOK_CODES) {
    for (const row of await pinCandidatesForBook(book)) revisions.set(row.ref, row.expected);
    for (const row of await noteCandidatesForBook(book)) revisions.set(row.ref, row.expected);
  }
  const targets = source.items.map(item => ({ ...item,
    expected: revisions.get(item.ref) || (item.kind === 'verse' ? `${item.ref}:${PLAIN_REVISION}` : item.ref),
  }));
  if (new Set(targets.map(item => item.ref)).size !== targets.length) throw new Error('Duplicate logical speech references');
  cached = { ...source, targets };
  return cached;
}