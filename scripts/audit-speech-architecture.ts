// Read-only inventory of the live speech pipeline's pronunciation sources.
// This reports collisions and precedence; it does not alter speech, audio or releases.
import {
  PRONOUNCE, IPA_NAMES, DERIVED_IPA, ETH_SILENT_E,
} from '../base44/shared/speechText.ts';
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
import { JOINED_WORD_READINGS, JOINED_ENGLISH_READINGS } from '../base44/shared/joinedWordReadings.ts';

type Entry = { key: string; value: string; source: string };
const rawSources: Array<[string, Record<string, unknown>]> = [
  ['COMMON_NAME_IPA', COMMON_NAME_IPA],
  ['SPOKEN_NAME_IPA', SPOKEN_NAME_IPA],
  ['WIKTIONARY_IPA', WIKTIONARY_IPA],
  ['WIKTIONARY_ARCHAIC', WIKTIONARY_ARCHAIC],
  ['WIKTIONARY_GREEK_NAMES', WIKTIONARY_GREEK_NAMES],
  ['WIKTIONARY_REVIEWED_NAMES', WIKTIONARY_REVIEWED_NAMES],
  ['ED_SYLLABLE_IPA', ED_SYLLABLE_IPA],
  ['SHORT_A_IPA', SHORT_A_IPA],
  ['SENSE_WORD_IPA', SENSE_WORD_IPA],
  ['SENSE_IPA', SENSE_IPA],
  ['SPEECH_READING_FIX_IPA', SPEECH_READING_FIX_IPA],
  ['PRONOUNCE', PRONOUNCE],
  ['BIBLE_NAME_READINGS', BIBLE_NAME_READINGS],
  ['BIBLE_NAME_READINGS_REST', BIBLE_NAME_READINGS_REST],
  ['BIBLE_NAME_READINGS_REST2', BIBLE_NAME_READINGS_REST2],
  ['BIBLE_NAME_READINGS_REST3', BIBLE_NAME_READINGS_REST3],
  ['RARE_WORD_READINGS', RARE_WORD_READINGS],
  ['JOINED_WORD_READINGS', JOINED_WORD_READINGS],
  ['ETH_SILENT_E', ETH_SILENT_E],
];
const valueOf = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'ipa' in value) return String((value as {ipa: unknown}).ipa);
  if (value && typeof value === 'object' && 'soundsLike' in value) return String((value as {soundsLike: unknown}).soundsLike);
  return JSON.stringify(value);
};
const entries: Entry[] = rawSources.flatMap(([source, map]) =>
  Object.entries(map).map(([key, value]) => ({ key: key.toLowerCase(), value: valueOf(value), source }))
);
const byKey = new Map<string, Entry[]>();
for (const entry of entries) byKey.set(entry.key, [...(byKey.get(entry.key) ?? []), entry]);
const collisions = [...byKey.entries()]
  .filter(([, rows]) => rows.length > 1)
  .map(([key, rows]) => ({
    key,
    sources: rows.map(row => row.source),
    distinctValues: [...new Set(rows.map(row => row.value))],
    conflicting: new Set(rows.map(row => row.value)).size > 1,
  }))
  .sort((a, b) => a.key.localeCompare(b.key));
const finalExplicit = Object.keys(IPA_NAMES);
const derivedKeys = Object.keys(DERIVED_IPA);
const derivedShadowed = derivedKeys.filter(key => rawSources
  .filter(([source]) => source !== 'PRONOUNCE')
  .some(([, map]) => Object.prototype.hasOwnProperty.call(map, key)));
const report = {
  generatedAt: new Date().toISOString(),
  mode: 'read-only',
  pipeline: [
    'normalizeSpeechText(raw)',
    'applyHeteronyms(normalizedText, hasIpa)',
    'respell(text): exact-token PRONOUNCE fallback only when no IPA exists',
    'splitEth -> splitPastSt -> splitEstVerbs -> splitEndingVowel',
    'buildSsml: exact-token lookup in final IPA_NAMES; unpinned tokens pass as text to en-GB neural voice',
  ],
  sourceLayers: rawSources.map(([source, map]) => ({
    source,
    entries: Object.keys(map).length,
    role: source === 'PRONOUNCE' ? 'app-authored spoken-text respelling; may be converted to IPA'
      : source.startsWith('WIKTIONARY') ? 'dictionary-derived IPA data; inspect per-entry metadata for accent/source'
      : source === 'ETH_SILENT_E' ? 'grammatical text transformation, not IPA'
      : 'app-authored or reviewed pronunciation layer; provenance must be checked per entry',
  })),
  totals: {
    rawSourceEntries: entries.length,
    uniqueKeysAcrossSources: byKey.size,
    duplicateKeysAcrossSources: collisions.length,
    conflictingDuplicateKeys: collisions.filter(row => row.conflicting).length,
    finalIpaKeysIncludingGeneratedPlurals: finalExplicit.length,
    derivedIpaKeys: derivedKeys.length,
    derivedKeysAlsoPresentInOtherExplicitSource: derivedShadowed.length,
    ethRuleKeys: Object.keys(ETH_SILENT_E).length,
    joinedEnglishReadingsExcludedFromDerivedIpa: Object.keys(JOINED_ENGLISH_READINGS).length,
  },
  collisions,
  safety: {
    audioChanged: false,
    recordingsGenerated: false,
    releaseChanged: false,
    note: 'A source collision is not automatically an error. This report exposes precedence and conflicting values for human review; it does not choose a pronunciation or certify accent/acoustics.',
  },
};
await Deno.mkdir('audit-output', { recursive: true });
await Deno.writeTextFile('audit-output/speech-architecture-audit.json', JSON.stringify(report, null, 2) + '\n');
const md = [
  '# KJB Reader speech architecture audit',
  '',
  `Generated: ${report.generatedAt}`,
  '',
  '## Runtime path',
  ...report.pipeline.map((step, i) => `${i + 1}. ${step}`),
  '',
  '## Inventory',
  ...report.sourceLayers.map(row => `- **${row.source}** — ${row.entries} entries; ${row.role}`),
  '',
  '## Collision summary',
  ...Object.entries(report.totals).map(([key, value]) => `- ${key}: ${value}`),
  '',
  '## Conflicting values requiring review',
  ...collisions.filter(row => row.conflicting).map(row => `- **${row.key}** — ${row.sources.join(', ')}; values: ${row.distinctValues.join(' | ')}`),
  '',
  '## Safety',
  '- No speech tables or runtime behavior are modified by this audit.',
  '- No audio is generated, re-voiced, deleted or released.',
  '- A pattern-derived respelling is not dictionary evidence.',
  '- An IPA value without explicit British/RP evidence is not certified as British/RP.',
  '- This is a source/precedence audit, not an acoustic listening audit.',
  '',
];
await Deno.writeTextFile('audit-output/speech-architecture-audit.md', md.join('\n'));
console.log(JSON.stringify(report.totals, null, 2));
