import { auditSpeechInputs } from './auditSpeechInputs.ts';
import { bibleNameInventory } from './bibleNameAudit.ts';

// No paid synthesis, recordings, writes or release dispatches. Kept separate
// from recording coverage: missing audio must not circularly block recording.
export async function pronunciationReadiness() {
  const [inputs, names] = await Promise.all([auditSpeechInputs(), bibleNameInventory()]);
  const sourceGaps = names.rows.filter(row => row.knownName &&
    (row.sourceKind !== 'wiktionary' || !row.sourceRevision || !row.dictionaryReachesEngine));
  // The active recorder uses en-GB-RyanNeural. An unlabelled Wiktionary
  // English transcription is not evidence of British/RP pronunciation.
  // Keep it visible as an accent gap instead of silently treating it as UK.
  const accentGaps = names.rows.filter(row => row.knownName && row.sourceKind === 'wiktionary' && !row.sourceAccentVerified);
  const unreadable = names.rows.filter(row => row.knownName && row.sourceKind === 'unverified_voice_default');
  const blockers = [];
  if (!inputs.inputChecksPassed) blockers.push('speech_input_checks_failed');
  if (inputs.stanzaSourceGaps.length) blockers.push('stanza_pronunciations_need_sources');
  if (sourceGaps.length) blockers.push('pronunciation_sources_unverified');
  if (accentGaps.length) blockers.push('british_accent_not_verified');
  if (unreadable.length) blockers.push('names_without_a_reading');
  if (!inputs.allSensesVerified) blockers.push('sense_or_verb_regressions_failing');
  return { ready: blockers.length === 0, blockers, inputs, sourceGaps, accentGaps, unreadable };
}