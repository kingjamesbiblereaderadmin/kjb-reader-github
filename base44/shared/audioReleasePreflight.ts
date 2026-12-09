import { requiredRecordingTargets } from './requiredRecordingTargets.ts';
import { recordingCoverage } from './recordingCoverage.ts';
import { auditSpeechInputs } from './auditSpeechInputs.ts';
import { bibleNameInventory } from './bibleNameAudit.ts';

// Read-only release preflight. Completing a recording queue is NOT evidence
// that a rare name or every grammatical sense has been independently checked.
export async function audioReleasePreflight(db) {
  const [inventory, inputs, names] = await Promise.all([
    requiredRecordingTargets(), auditSpeechInputs(), bibleNameInventory(),
  ]);
  const coverage = await recordingCoverage(db, inventory.targets);
  const sourceGaps = names.rows.filter(row => row.knownName &&
    (row.sourceKind !== 'wiktionary' || !row.sourceRevision || !row.dictionaryReachesEngine));
  // A name with an app-authored reading is spoken as intended, so it is not a
  // blocker. Only a name with no reading at all would be read off its letters.
  const unreadable = names.rows.filter(row => row.knownName && row.sourceKind === 'unverified_voice_default');
  const pendingByKind = {};
  for (const item of coverage.pending) pendingByKind[item.kind] = (pendingByKind[item.kind] || 0) + 1;
  const blockers = [];
  if (!inputs.inputChecksPassed) blockers.push('speech_input_checks_failed');
  if (inputs.stanzaSourceGaps.length) blockers.push('stanza_pronunciations_need_sources');
  if (unreadable.length) blockers.push('names_without_a_reading');
  if (!inputs.allSensesVerified) blockers.push('sense_or_verb_regressions_failing');
  if (coverage.pending.length) blockers.push('current_recordings_missing');
  if (coverage.untimed) blockers.push('current_recordings_need_word_timing');
  return {
    ready: blockers.length === 0, blockers, checkedAt: new Date().toISOString(),
    books: inventory.books, chapters: inventory.chapters, verses: inventory.verses,
    checkedInputs: inventory.targets.length, counts: inputs.counts,
    remaining: coverage.pending.length, pendingByKind,
    pendingSamples: coverage.pending.slice(0, 20).map(({ ref, expected, kind }) => ({ ref, expected, kind })),
    untimed: coverage.untimed, recordingsComplete: coverage.complete,
    latestByBook: coverage.latestByBook,
    inputChecksPassed: inputs.inputChecksPassed, inputIssueCount: inputs.issueCount,
    stanzaSourceGaps: inputs.stanzaSourceGaps,
    rareWordAndNameReviewCount: sourceGaps.length,
    rareWordAndNameReviewSamples: sourceGaps.slice(0, 20).map(({ spelling, sourceKind, references }) => ({ spelling, sourceKind, references })),
    unreadableNameCount: unreadable.length,
    unreadableNameSamples: unreadable.slice(0, 40).map(({ spelling, references }) => ({ spelling, references })),
    pronunciationVerified: false, allSensesVerified: inputs.allSensesVerified,
    note: 'Mechanical input checks and exact recording coverage do not certify every pronunciation. Unresolved sources and contextual review block release; no speech generation or build dispatch is performed by this check.',
  };
}