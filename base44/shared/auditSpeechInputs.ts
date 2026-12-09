import { speechSourceInventory } from './speechSourceInventory.ts';
import { speechText, IPA_NAMES } from './speechText.ts';
import { buildSsml } from './speechSsml.ts';
import { STANZA_PRONUNCIATIONS } from './stanzaPronunciations.ts';
import { SPEECH_INPUT_EXAMPLES } from './speechInputExamples.ts';
import { SPEECH_INPUT_REVISION } from './speechInputRevision.ts';
import { VERB_STEM_REPAIRS } from './verbStemRepairs.ts';

const brokenStem = new RegExp(`\\b(?:${Object.keys(VERB_STEM_REPAIRS).join('|')})-(?:ith|ist)\\b`, 'gi');

// Mechanical full-source preflight. Passing does not certify every semantic
// choice or every rare-name pronunciation, and never starts speech generation.
export async function auditSpeechInputs(sampleRefs = []) {
  const source = await speechSourceInventory();
  const counts = {};
  const issues = [];
  const samples = [];
  let issueCount = 0;
  let senseIssueCount = 0;
  let checkedWordOccurrences = 0;
  const uniqueWords = new Set();
  const issue = (ref, kind, detail) => { issueCount += 1; if (issues.length < 50) issues.push({ ref, kind, detail }); };
  for (const item of source.items) {
    counts[item.kind] = (counts[item.kind] || 0) + 1;
    for (const [word] of item.text.matchAll(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g)) {
      checkedWordOccurrences += 1;
      uniqueWords.add(word.toLowerCase());
    }
    const spoken = speechText(item.text).text;
    const ssml = buildSsml(spoken, 'en-GB-RyanNeural', IPA_NAMES);
    if (!spoken) issue(item.ref, 'empty_input', 'Speech input is empty');
    for (const [token] of spoken.matchAll(brokenStem)) issue(item.ref, 'truncated_verb_stem', token);
    // A respelling is only safe while each of its syllables is a syllable. A
    // segment that is a word of its own is read as that word: "AN-tee-ok" came
    // out "AN-tee-okay", and a one-letter segment is read as a letter name.
    // Those words need a whole-word IPA instead, so this fails the audit.
    for (const [token] of spoken.matchAll(/[A-Za-z]+(?:-[A-Za-z]+)+/g)) {
      for (const segment of token.toLowerCase().split('-')) {
        if (segment === 'ok' || segment === 'okay' || segment.length === 1) issue(item.ref, 'misreadable_respelling_segment', `${token} (${segment})`);
      }
    }
    for (const [token] of spoken.matchAll(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g)) {
      if (/^[A-Z]{2,}$/.test(token) || /[A-Z]/.test(token.slice(1))) issue(item.ref, 'acronym_shaped_token', token);
    }
    if (/[\uFFFD\u000F\u00B6\[\]]/.test(spoken)) issue(item.ref, 'unremoved_markup', spoken);
    if (/\b[A-Za-z]+\s+'s\b|\b[A-Za-z]+-s\b/.test(spoken)) issue(item.ref, 'detached_possessive', spoken);
    if (/\bSinai\b/.test(item.text) && !ssml.includes('ph="ˈsaɪˌnaɪ">Sinai</phoneme>')) issue(item.ref, 'sinai_pin_missing', spoken);
    if (item.kind === 'stanza' && ((ssml.match(/<phoneme /g) || []).length !== 1 || /<say-as\b/.test(ssml))) {
      issue(item.ref, 'stanza_not_one_phonetic_word', spoken);
    }
    if (sampleRefs.includes(item.ref)) samples.push({ ...item, spoken, ssml });
  }
  for (const [input, expected] of SPEECH_INPUT_EXAMPLES) {
    const actual = speechText(input).text;
    if (actual !== expected) { senseIssueCount += 1; issue('regression', 'sense_or_verb', { input, expected, actual }); }
  }
  // A stanza with no cited English IPA is only a gap when it also has no
  // documented English reading. CHETH, TETH and SAMECH carry a cited Hebrew
  // letter-name entry beside an app-authored English reading, so they are
  // sourced, not missing.
  const stanzaSourceGaps = Object.entries(STANZA_PRONUNCIATIONS).filter(([, entry]) => !entry.ipa && !entry.spokenIpa).map(([name, entry]) => ({ name, sourceEntry: entry.entry, sourceRevision: entry.revision }));
  const stanzaEnglishReadings = Object.entries(STANZA_PRONUNCIATIONS).filter(([, entry]) => entry.spokenIpa).map(([name, entry]) => ({ name, spoken: entry.spoken, spokenIpa: entry.spokenIpa, citedIpa: entry.ipa, sourceEntry: entry.entry, sourceRevision: entry.revision, hebrew: entry.hebrew || null, appAuthoredEnglish: entry.ipa !== entry.spokenIpa }));
  return { checkedAt: new Date().toISOString(), revision: SPEECH_INPUT_REVISION, books: source.books, chapters: source.chapters, verses: source.verses,
    checkedInputs: source.items.length, checkedWordOccurrences, uniqueSourceWords: uniqueWords.size,
    counts, regressionCases: SPEECH_INPUT_EXAMPLES.length,
    inputChecksPassed: issueCount === 0, issueCount, issues, samples, stanzaSourceGaps, stanzaEnglishReadings,
    pronunciationVerified: false, allSensesVerified: senseIssueCount === 0, senseIssueCount, recordingStarted: false,
    note: 'Checks cover source completeness, spelling-triggering capitals, markup, possessives, Sinai IPA and every listed sense/verb regression (read/lead/bow/sow/tear/wound/learned, prophesy/incense/shew, livest/liveth, -eth stems). allSensesVerified means those regressions all pass; it is not a human listening review. No Azure call was made.' };
}