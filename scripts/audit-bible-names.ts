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

// Wiktionary's Biblical names appendix links many entries under a different
// spelling (for example, Abed-nego / Abednego and Beer-sheba / Beersheba).
// Use only title links from that appendix, and only automatic matches that
// differ by case, spacing, hyphenation or punctuation. Never infer IPA from
// the appendix: every candidate is fetched from its own English entry.
async function fetchAppendixTitles() {
  const titles: string[] = [];
  let continuation: string | undefined;
  do {
    const params = new URLSearchParams({
      action: 'query',
      prop: 'links',
      titles: 'Appendix:Biblical names',
      plnamespace: '0',
      pllimit: 'max',
      format: 'json',
      formatversion: '2',
      maxlag: '5',
    });
    if (continuation) params.set('plcontinue', continuation);
    let data: any;
    for (let attempt = 0; attempt < 7; attempt++) {
      const response = await fetch(`https://en.wiktionary.org/w/api.php?${params}`, {
        headers: { 'User-Agent': 'KJBReaderPronunciationAudit/1.2 (read-only source cross-reference)' },
        signal: AbortSignal.timeout(30000),
      });
      if (response.ok) {
        data = await response.json();
        if (!data.error) break;
        if (data.error.code !== 'maxlag' && data.error.code !== 'ratelimited') {
          throw new Error(`Wiktionary appendix lookup failed: ${data.error.code}`);
        }
      } else if (![429, 502, 503, 504].includes(response.status)) {
        throw new Error(`Wiktionary appendix lookup failed (${response.status})`);
      }
      if (attempt === 6) throw new Error('Wiktionary appendix remained rate-limited after 7 attempts.');
      const retryAfter = response.headers.get('retry-after');
      const seconds = retryAfter ? (Number(retryAfter) || 30) : 30 * 2 ** attempt;
      await new Promise((resolve) => setTimeout(resolve, Math.min(Math.max(seconds * 1000, 5000), 300000)));
    }
    titles.push(...(data.query?.pages?.[0]?.links || []).map((link: any) => link.title));
    continuation = data.continue?.plcontinue;
    if (continuation) await new Promise((resolve) => setTimeout(resolve, 1000));
  } while (continuation);
  return [...new Set(titles)];
}

const normalizeTitle = (value: string) => value.normalize('NFKD')
  .replace(/\p{Diacritic}/gu, '')
  .toLocaleLowerCase('en')
  .replace(/[^a-z0-9]/g, '');

const appendixTitles = await fetchAppendixTitles();
const appendixIndex = new Map<string, string[]>();
for (const title of appendixTitles) {
  const normalized = normalizeTitle(title);
  if (!normalized) continue;
  appendixIndex.set(normalized, [...(appendixIndex.get(normalized) || []), title]);
}
const appendixCandidates = new Map<string, string>();
for (const row of names) {
  const normalized = normalizeTitle(row.spelling);
  const candidates = appendixIndex.get(normalized) || [];
  // A unique title is safe to test; ambiguous normalized collisions remain open.
  if (candidates.length === 1 && candidates[0] !== row.spelling) {
    appendixCandidates.set(row.key, candidates[0]);
  }
}

const results = [];
for (let offset = 0; offset < names.length; offset += PAGE_SIZE) {
  const batch = names.slice(offset, offset + PAGE_SIZE);
  const checked = await auditWiktionaryNames(batch);
  results.push(...checked);
  console.log(`Wiktionary checked ${Math.min(offset + batch.length, names.length)}/${names.length}`);
  if (offset + PAGE_SIZE < names.length) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
}

// Retry exact-title misses against the appendix's unique punctuation/case
// variants. The alternate page must independently contain an English entry.
const directByKey = new Map(results.map((row: any) => [row.key, row]));
const retryNames = names
  .filter((row) => ['missing_entry', 'lookup_unresolved'].includes((directByKey.get(row.key) as any)?.status))
  .flatMap((row) => appendixCandidates.has(row.key)
    ? [{ key: row.key, spelling: appendixCandidates.get(row.key)! }]
    : []);
const retryByKey = new Map<string, any>();
for (let offset = 0; offset < retryNames.length; offset += PAGE_SIZE) {
  const batch = retryNames.slice(offset, offset + PAGE_SIZE);
  const checked = await auditWiktionaryNames(batch);
  for (const row of checked) retryByKey.set(row.key, row);
  console.log(`Appendix title variants checked ${Math.min(offset + batch.length, retryNames.length)}/${retryNames.length}`);
  if (offset + PAGE_SIZE < retryNames.length) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
}

for (let index = 0; index < results.length; index++) {
  const original = results[index] as any;
  const alternate = retryByKey.get(original.key);
  if (!alternate || ['missing_entry', 'lookup_unresolved'].includes(alternate.status)) continue;
  results[index] = {
    ...alternate,
    spelling: original.spelling,
    appendixMatch: alternate.spelling,
    resolution: 'Wiktionary Appendix:Biblical names link; punctuation/case-normalized title match',
  };
}

const counts = Object.fromEntries([...new Set(results.map((row) => row.status))].sort().map((status) => [status, results.filter((row) => row.status === status).length]));
const british = results.filter((row) => row.status === 'sourced_ipa' && row.accent === 'British/RP');
const unlabelled = results.filter((row) => row.status === 'sourced_ipa' && row.accent !== 'British/RP');
const missing = results.filter((row) => ['missing_entry', 'lookup_unresolved'].includes(row.status));
const appendixResolved = results.filter((row: any) => row.resolution === 'Wiktionary Appendix:Biblical names link; punctuation/case-normalized title match');

const noIpa = results.filter((row) => ['no_english_entry', 'no_usable_english_ipa', 'multiple_pronunciation_sections'].includes(row.status));

// Pattern assistance is deliberately a review aid, never a pronunciation
// generator. It links unresolved spellings to existing Wiktionary English
// entries with source IPA when they share visible spelling structures.
const normalizeName = (value: string) => value.normalize('NFKD')
  .replace(/\\p{Diacritic}/gu, '').toLocaleLowerCase('en')
  .replace(/[^a-z]/g, '');
const confirmedSourceEntries = results.filter((row: any) =>
  row.status === 'sourced_ipa' && typeof row.sourceIpa === 'string' && row.sourceIpa.length > 0
);
function patternMatches(target: string, candidate: string) {
  const a = normalizeName(target);
  const b = normalizeName(candidate);
  const reasons: string[] = [];
  let score = 0;
  for (const length of [6, 5, 4, 3]) {
    if (a.length >= length && b.length >= length && a.endsWith(b.slice(-length)) && b.endsWith(a.slice(-length))) {
      // Exact shared suffix only; shorter common endings carry less weight.
      const weight = length >= 5 ? 5 : length === 4 ? 4 : 2;
      if (!reasons.some(reason => reason.startsWith('shared suffix'))) {
        reasons.push(`shared suffix -${a.slice(-length)}`);
        score += weight;
      }
      break;
    }
  }
  for (const length of [4, 3]) {
    if (a.length >= length && b.length >= length && a.startsWith(b.slice(0, length)) && b.startsWith(a.slice(0, length))) {
      const weight = length === 4 ? 3 : 2;
      if (!reasons.some(reason => reason.startsWith('shared prefix'))) {
        reasons.push(`shared prefix ${a.slice(0, length)}-`);
        score += weight;
      }
      break;
    }
  }
  const aParts = target.toLocaleLowerCase('en').split(/[-\\s]+/).filter(part => part.length >= 4);
  const bParts = candidate.toLocaleLowerCase('en').split(/[-\\s]+/).filter(part => part.length >= 4);
  const shared = aParts.find(part => bParts.includes(part));
  if (shared && !reasons.some(reason => reason.includes(shared))) {
    reasons.push(`shared name element ${shared}`);
    score += 4;
  }
  return { score, reasons };
}
const patternReviewItems = missing.map((row: any) => {
  const candidates = confirmedSourceEntries.map((source: any) => {
    const match = patternMatches(row.spelling, source.spelling);
    return { source, ...match };
  }).filter(item => item.score >= 4)
    .sort((a, b) =>
      Number(b.source.accent === 'British/RP') - Number(a.source.accent === 'British/RP') ||
      b.score - a.score || a.source.spelling.localeCompare(b.source.spelling)
    ).slice(0, 5)
    .map(({ source, score, reasons }) => ({
      spelling: source.spelling, sourceEntry: source.entry, sourceIpa: source.sourceIpa,
      accent: source.accent, url: source.url, score, matchReasons: reasons,
    }));
  return { spelling: row.spelling, status: row.status, candidates };
});
const patternSuffixGroups = Object.entries(missing.reduce((groups: Record<string, number>, row: any) => {
  const normalized = normalizeName(row.spelling);
  if (normalized.length < 4) return groups;
  const suffix = normalized.slice(-3);
  groups[suffix] = (groups[suffix] || 0) + 1;
  return groups;
}, {})).map(([suffix, count]) => ({ suffix: `-${suffix}`, count }))
  .sort((a, b) => b.count - a.count || a.suffix.localeCompare(b.suffix));
const patternCandidateCount = patternReviewItems.filter(item => item.candidates.length > 0).length;


const report = {
  generatedAt: new Date().toISOString(),
  sourceCoverage: { books: inventory.books, chapters: inventory.chapters, verses: inventory.verses, speechUnits: inventory.verses + inventory.notes },
  scope: 'Known names from the repository PCE Bible speech inventory only. Capitalized candidates are not automatically treated as proper names.',
  totalKnownNames: names.length,
  appendixLinkedTitles: appendixTitles.length,
  appendixVariantCandidates: retryNames.length,
  appendixResolvedNames: appendixResolved.length,
  counts,
  britishRpIpa: british.length,
  unlabelledEnglishIpa: unlabelled.length,
  missingOrUnresolved: missing.length,
  entriesNeedingReview: noIpa.length,
  patternReview: {
    method: 'orthographic similarity only: shared suffixes, prefixes and repeated name elements',
    unresolvedNamesReviewed: patternReviewItems.length,
    namesWithSourceComparisons: patternCandidateCount,
    namesWithoutUsefulPatternMatch: patternReviewItems.length - patternCandidateCount,
    sourcePool: confirmedSourceEntries.length,
    pronunciationGenerated: false,
    candidatesAreNotVerification: true,
    suffixGroups: patternSuffixGroups,
    items: patternReviewItems,
  },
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
  `- Missing or unresolved after appendix cross-reference: ${missing.length}`,
  `- Resolved via appendix title variants: ${appendixResolved.length}`,
  `- Other entries needing review: ${noIpa.length}`,
  '',
  '## Pattern-assisted review (not pronunciation verification)',
  `- Missing/unresolved names analysed: ${patternReviewItems.length}`,
  `- Names with at least one comparable Wiktionary English IPA entry: ${patternCandidateCount}`,
  `- Names without a useful spelling-pattern match: ${patternReviewItems.length - patternCandidateCount}`,
  `- Comparison pool: ${confirmedSourceEntries.length} entries with English IPA`,
  '- Pattern matches use spelling only (shared suffix, prefix or repeated name element). They do not infer IPA and cannot approve audio.',
  '',
  '### Most frequent unresolved spelling endings',
  ...patternSuffixGroups.slice(0, 30).map(group => `- ${group.suffix}: ${group.count}`),
  '',
  '### Pattern candidates for manual review',
  ...patternReviewItems.filter(item => item.candidates.length > 0).map(item =>
    `- **${item.spelling}** (${item.status}): ${item.candidates.map(candidate => `${candidate.spelling} / ${candidate.sourceIpa}/ [${candidate.accent}; ${candidate.matchReasons.join(', ')}]`).join('; ')}`
  ),
  '',
  '### Status counts',
  ...Object.entries(counts).map(([status, count]) => `- ${status}: ${count}`),
  '',
  '## Items requiring review',
  ...results.filter((row) => row.status !== 'sourced_ipa' || row.accent !== 'British/RP').map((row: any) =>
    `- **${row.spelling}** — ${row.status}${row.resolution ? ` [via ${row.appendixMatch}]` : ''}${row.accent ? ` (${row.accent})` : ''}${row.url ? ` — [Wiktionary revision] (${row.url})` : ''}`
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
