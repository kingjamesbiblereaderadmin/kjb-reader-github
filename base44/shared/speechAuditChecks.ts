// Structural checks only. These do not certify a name's pronunciation.
export function vowelNuclei(ipa) {
  return (ipa.match(/aɪ|eɪ|ɔɪ|aʊ|əʊ|iː|uː|ɑː|ɔː|ɜː|ɪə|eə|ʊə|[ɪɛæʌɒɔəaeiou]/g) || []).length;
}

export function writtenNuclei(syllable) {
  const lower = syllable.toLowerCase();
  const groups = (lower.match(/[aeiouy]+/g) || []).length;
  // A separate final e is silent in a closed long-vowel spelling, including
  // its non-sibilant plural. In "eye" and "lye" it shares a vowel group.
  const silentE = /[aeiouy].*[bcdfgklmnprtvz]es?$/.test(lower);
  return Math.max(0, groups - Number(silentE));
}

export function inventedVowel(syllable, ipa) {
  return vowelNuclei(ipa) > writtenNuclei(syllable);
}

// Check the checker with both valid and deliberately broken phonemes. Capital
// stress notation must not turn every stressed syllable into a false failure.
export function speechAuditRegressionIssues() {
  const cases = [
    ['EE', 'ˈiː', false], ['GAY', 'ˈɡeɪ', false], ['NAZ', 'ˈnæz', false],
    ['vites', 'vaɪts', false], ['vites', 'vaɪtɪs', true],
    ['lye', 'laɪ', false], ['lye', 'laɪɪ', true],
    ['PYOO', 'pjuː', false], ['PYOO', 'paɪuː', true],
    ['gatherers', 'ɡæðərəz', false],
  ];
  return cases.filter(([syllable, ipa, expected]) => inventedVowel(syllable, ipa) !== expected)
    .map(([syllable, ipa, expected]) => ({ syllable, ipa, expected }));
}