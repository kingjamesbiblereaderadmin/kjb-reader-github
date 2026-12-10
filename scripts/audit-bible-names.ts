import { bibleNameInventory } from '../base44/shared/bibleNameAudit.ts';
import { auditWiktionaryNames } from '../base44/shared/wiktionaryNameAudit.ts';

const PAGE_SIZE = 50;
const PAUSE_MS = 5000; // conservative spacing for Wikimedia API requests

const inventory = await bibleNameInventory();
if (
  !Number.isInteger(inventory.books) ||
  !Number.isInteger(inventory.chapters) ||
  !Number.isInteger(inventory.verses) ||
  !Number.isInteger(inventory.notes) ||
  !Array.isArray(inventory.rows)
) {
  throw new Error('Invalid Bible name inventory shape: expected books, chapters, verses, notes and rows');
}
if (inventory.books !== 66 || inventory.chapters !== 1189 || inventory.verses !== 31102) {
  throw new Error(`Incomplete source inventory: ${inventory.books} books, ${inventory.chapters} chapters, ${inventory.verses} verses`);
}

const names = inventory.rows.filter((row) => row.knownName);
const results = [];
for (let offset = 0; offset < names.length; offset += PAGE_SIZE) {
  const batch = names.slice(offset, offset + PAGE_SIZE);
  const checked = await auditWiktionaryNames(batch);
  results.push(...checked);
  console.log(`Wiktionary checked ${Math.min(offset + batch.length, names.length)}/${names.length}`);
  if (offset + PAGE_SIZE < names.length) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
}

const counts = Object.fromEntries([...new Set(results.map((row) => row.status))].sort().map((status) => [status, results.filter((row) => row.status === status).length]));
const british = results.filter((row) => row.status === 'sourced_ipa' && row.accent === 'British/RP');
const unlabelled = results.filter((row) => row.status === 'sourced_ipa' && row.accent !== 'British/RP');
const missing = results.filter((row) => ['missing_entry', 'lookup_unresolved'].includes(row.status));
const noIpa = results.filter((row) => ['no_english_entry', 'no_usable_english_ipa', 'multiple_pronunciation_sections'].includes(row.status));

const report = {
  generatedAt: new Date().toISOString(),
  sourceCoverage: { books: inventory.books, chapters: inventory.chapters, verses: inventory.verses, speechUnits: inventory.verses + inventory.notes },
  scope: 'Known names from the repository PCE Bible speech inventory only. Capitalized candidates are not automatically treated as proper names.',
  totalKnownNames: names.length,
  counts,
  britishRpIpa: british.length,
  unlabelledEnglishIpa: unlabelled.length,
  missingOrUnresolved: missing.length,
  entriesNeedingReview: noIpa.length,
  recordingStarted: false,
  pronunciationVerified: false,
  note: 'This is a dictionary/source audit, not an audio listening audit. Exact-title misses are not proof that Wiktionary lacks an alternative spelling or appendix entry. No audio was generated, modified, or released.',
  items: results,
};

await Deno.mkdir('audit-output', { recursive: true });
await Deno.writeTextFile('audit-output/bible-name-wiktionary-audit.json', JSON.stringify(report, null, 2) + '\n');

const lines = [
  '# Whole-Bible Wiktionary name audit',
  '',
  `Generated: ${report.generatedAt}`,
  '',
  '## Source coverage',
  `- Books: ${inventory.books}`,
  `- Chapters: ${inventory.chapters}`,
  `- Verses: ${inventory.verses}`,
  `- Speech units (including titles, headings, superscriptions and colophons): ${inventory.verses + inventory.notes}`,
  '',
  '## Results',
  `- Known-name spellings checked: ${names.length}`,
  `- British/RP-labelled IPA: ${british.length}`,
  `- Unlabelled English IPA: ${unlabelled.length}`,
  `- Missing or unresolved exact titles: ${missing.length}`,
  `- Other entries needing review: ${noIpa.length}`,
  '',
  '### Status counts',
  ...Object.entries(counts).map(([status, count]) => `- ${status}: ${count}`),
  '',
  '## Items requiring review',
  ...results.filter((row) => row.status !== 'sourced_ipa' || row.accent !== 'British/RP').map((row) =>
    `- **${row.spelling}** — ${row.status}${row.accent ? ` (${row.accent})` : ''}${row.url ? ` — [Wiktionary revision] (${row.url})` : ''}`
  ),
  '',
  '## Safety',
  '- Recording started: no',
  '- Audio generated or changed: no',
  '- Release approved: no',
  '- This report does not establish that recorded audio has been listened to or verified.',
  '- Exact-title misses require follow-up for alternative spellings and the Wiktionary Biblical Names appendix.',
  '',
];
await Deno.writeTextFile('audit-output/bible-name-wiktionary-audit.md', lines.join('\n'));
console.log(JSON.stringify({
  totalKnownNames: names.length,
  britishRpIpa: british.length,
  unlabelledEnglishIpa: unlabelled.length,
  missingOrUnresolved: missing.length,
  entriesNeedingReview: noIpa.length,
  recordingStarted: false,
}, null, 2));
