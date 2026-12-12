// Read-only detailed review of every conflicting speech-table key.
// It separates notation-only candidates from mixed respelling/IPA entries and
// phonetic differences. No automatic winner is selected and no runtime table is changed.
import { PRONOUNCE, ETH_SILENT_E } from '../base44/shared/speechText.ts';
import { COMMON_NAME_IPA } from '../base44/shared/commonNameReadings.ts';
import { SPOKEN_NAME_IPA } from '../base44/shared/spokenNameCorrections.ts';
import { WIKTIONARY_IPA } from '../base44/shared/wiktionaryIpa.ts';
import { WIKTIONARY_ARCHAIC } from '../base44/shared/wiktionaryArchaic.ts';
import { WIKTIONARY_REVIEWED_NAMES } from '../base44/shared/wiktionaryReviewedNames.ts';
import { WIKTIONARY_GREEK_NAMES } from '../base44/shared/wiktionaryGreekNames.ts';
import { ED_SYLLABLE_IPA } from '../base44/shared/edSyllableIpa.ts';
import { SHORT_A_IPA } from '../base44/shared/shortAIpa.ts';
import { SENSE_IPA, SENSE_WORD_IPA } from '../base44/shared/senseReadings.ts';
import { SPEECH_READING_FIX_IPA } from '../base44/shared/speechReadingFixes.ts';
import { BIBLE_NAME_READINGS } from '../base44/shared/bibleNameReadings.ts';
import { BIBLE_NAME_READINGS_REST } from '../base44/shared/bibleNameReadingsRest.ts';
import { BIBLE_NAME_READINGS_REST2 } from '../base44/shared/bibleNameReadingsRest2.ts';
import { BIBLE_NAME_READINGS_REST3 } from '../base44/shared/bibleNameReadingsRest3.ts';
import { RARE_WORD_READINGS } from '../base44/shared/rareWordReadings.ts';
import { JOINED_WORD_READINGS } from '../base44/shared/joinedWordReadings.ts';

const sources: Array<[string, Record<string, unknown>]> = [
  ['COMMON_NAME_IPA', COMMON_NAME_IPA], ['SPOKEN_NAME_IPA', SPOKEN_NAME_IPA],
  ['WIKTIONARY_IPA', WIKTIONARY_IPA], ['WIKTIONARY_ARCHAIC', WIKTIONARY_ARCHAIC],
  ['WIKTIONARY_GREEK_NAMES', WIKTIONARY_GREEK_NAMES],
  ['WIKTIONARY_REVIEWED_NAMES', WIKTIONARY_REVIEWED_NAMES],
  ['ED_SYLLABLE_IPA', ED_SYLLABLE_IPA], ['SHORT_A_IPA', SHORT_A_IPA],
  ['SENSE_WORD_IPA', SENSE_WORD_IPA], ['SENSE_IPA', SENSE_IPA],
  ['SPEECH_READING_FIX_IPA', SPEECH_READING_FIX_IPA],
  ['PRONOUNCE', PRONOUNCE], ['BIBLE_NAME_READINGS', BIBLE_NAME_READINGS],
  ['BIBLE_NAME_READINGS_REST', BIBLE_NAME_READINGS_REST],
  ['BIBLE_NAME_READINGS_REST2', BIBLE_NAME_READINGS_REST2],
  ['BIBLE_NAME_READINGS_REST3', BIBLE_NAME_READINGS_REST3],
  ['RARE_WORD_READINGS', RARE_WORD_READINGS],
  ['JOINED_WORD_READINGS', JOINED_WORD_READINGS], ['ETH_SILENT_E', ETH_SILENT_E],
];
const ipaSources = new Set(sources.map(([name]) => name).filter(name =>
  !['PRONOUNCE','BIBLE_NAME_READINGS','BIBLE_NAME_READINGS_REST',
    'BIBLE_NAME_READINGS_REST2','BIBLE_NAME_READINGS_REST3','ETH_SILENT_E'].includes(name)));
const valueOf = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'ipa' in value) return String((value as {ipa: unknown}).ipa);
  if (value && typeof value === 'object' && 'soundsLike' in value) return String((value as {soundsLike: unknown}).soundsLike);
  return JSON.stringify(value);
};
const rows = new Map<string, Array<{source:string; value:string; kind:string}>>();
for (const [source, map] of sources) {
  for (const [key, raw] of Object.entries(map)) {
    const kind = source === 'ETH_SILENT_E' ? 'text_rule'
      : ipaSources.has(source) ? 'ipa'
      : 'respelling';
    const item = { source, value: valueOf(raw), kind };
    rows.set(key.toLowerCase(), [...(rows.get(key.toLowerCase()) ?? []), item]);
  }
}
const stripNotation = (s: string) => s.replace(/[.ˈˌ]/g, '').replace(/\s+/g, '');
const reviews = [...rows.entries()].flatMap(([word, entries]) => {
  const distinct = [...new Set(entries.map(e => e.value))];
  if (distinct.length < 2) return [];
  const kinds = new Set(entries.map(e => e.kind));
  let classification: string;
  if (kinds.has('text_rule')) classification = 'text-rule-collision-not-pronunciation-conflict';
  else if (kinds.has('respelling') && kinds.has('ipa')) classification = 'mixed-ipa-and-app-respelling-manual-review';
  else if (entries.every(e => e.kind === 'ipa') && new Set(entries.map(e => stripNotation(e.value))).size === 1)
    classification = 'notation-only-candidate-confirm-before-merging';
  else classification = 'phonetic-difference-review';
  return [{word, classification, entries, distinctValues: distinct}];
}).sort((a,b) => a.word.localeCompare(b.word));
const counts = Object.fromEntries([...new Set(reviews.map(r => r.classification))]
  .map(k => [k, reviews.filter(r => r.classification === k).length]));
const report = {
  generatedAt: new Date().toISOString(),
  mode: 'read-only; no winner selected',
  totalConflicts: reviews.length,
  counts,
  reviews,
  reviewRules: [
    'A different spelling format is not automatically a different pronunciation.',
    'Dots and stress marks are ignored only to identify possible notation-only candidates; this is not an approval to merge.',
    'IPA and app respellings are not directly comparable without reviewing the intended spoken reading.',
    'A text transformation rule is not a pronunciation and must not compete with IPA.',
    'Dictionary source labels do not establish British/RP unless the individual entry metadata explicitly says so.',
    'No entry is changed, approved, or marked acoustically verified by this report.',
  ],
  safety: { runtimeChanged:false, audioChanged:false, recordingsGenerated:false, releaseChanged:false },
};
await Deno.mkdir('audit-output', {recursive:true});
await Deno.writeTextFile('audit-output/speech-conflict-review.json', JSON.stringify(report,null,2)+'\n');
const md = [
  '# Speech pronunciation conflict review',
  '',
  `Generated: ${report.generatedAt}`,
  '',
  `Total flagged conflicts: **${report.totalConflicts}**`,
  '',
  '## Classification counts',
  ...Object.entries(counts).map(([k,v]) => `- **${k}**: ${v}`),
  '',
  '## Entry-by-entry review',
  ...reviews.flatMap(r => [
    `### ${r.word}`,
    `**Classification:** ${r.classification}`,
    ...r.entries.map(e => `- ${e.source} (${e.kind}): \`${e.value}\``),
    '',
  ]),
  '## Review safeguards',
  ...report.reviewRules.map(rule => `- ${rule}`),
  '',
  '- This report does not change runtime pronunciations or audio.',
];
await Deno.writeTextFile('audit-output/speech-conflict-review.md', md.join('\n'));
console.log(JSON.stringify({totalConflicts:report.totalConflicts,counts},null,2));
