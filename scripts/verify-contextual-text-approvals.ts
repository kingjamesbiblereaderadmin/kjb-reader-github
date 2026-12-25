// Verify the live renderer against the listener's occurrence-level ledger,
// not just dictionary coverage or the presence of a rule.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOOK_ORDER, parsePceText } from '../base44/shared/biblePceData.ts';
import { buildSsml } from '../base44/shared/speechSsml.ts';
import { speechText, IPA_NAMES } from '../base44/shared/speechText.ts';
import { contextVerseRef, CONTEXT_TEXT_VOICE, ACCURSED_READINGS, ACCURSED_VERSES } from '../base44/shared/approvedContextText.ts';

const read = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
export function verifyContextualTextApprovals() {
  const ledger = JSON.parse(read('reports/pronunciation-audit/listener-approvals-2026-12-25-accursed-accusation.json'));
  assert.equal(ledger.voice, CONTEXT_TEXT_VOICE);
  const prior = JSON.parse(read('reports/pronunciation-audit/contextual-listener-approvals.json'));
  assert.ok(prior.entries.some(row => row.word === 'accursed' && row.status === 'superseded' && row.method === 'original-spelling'));
  assert.ok(!prior.entries.some(row => row.word === 'accursed' && row.status === 'listener-approved'));
  assert.ok(prior.entries.some(row => row.word === 'accusation' && row.status === 'listener-approved' && row.method === 'original-spelling'));
  // The earlier ledger gives the baseline; the later one supersedes by occurrence.
  const later = JSON.parse(read('reports/pronunciation-audit/listener-approvals-2026-12-25-accursed-rahab.json'));
  assert.equal(later.voice, CONTEXT_TEXT_VOICE);
  const expected = new Map<string, string[]>();
  for (const rule of ledger.accursed.contextRules) {
    for (const [ref, occurrences] of Object.entries(rule.occurrences) as [string, number[]][]) {
      const code = contextVerseRef(ref);
      const keys = expected.get(code) || [];
      for (const n of occurrences) {
        assert.ok(Number.isInteger(n) && n > 0 && !keys[n - 1], ref + ' duplicate/invalid occurrence');
        keys[n - 1] = rule.method === 'sub' ? 'alias' : 'literal';
      }
      expected.set(code, keys);
    }
  }
  for (const row of later.approved.filter(row => row.word === 'accursed')) {
    expected.get(row.ref)![row.occurrence - 1] = row.reading;
    if (row.ipa) assert.equal(ACCURSED_READINGS[row.reading].text, row.ipa, row.ref);
  }
  for (const row of later.pending) expected.get(row.ref)![row.occurrence - 1] = 'pending';
  for (const [code, keys] of expected) assert.deepEqual(ACCURSED_VERSES[code], keys, code + ' canonical vs approved ledgers');
  assert.equal(Object.keys(ACCURSED_VERSES).length, expected.size);
  assert.equal(ledger.accusation.method, 'original');
  const accusationRefs = new Set<string>(ledger.accusation.references);
  assert.equal(accusationRefs.size, ledger.accusation.references.length);
  const corpus = parsePceText(read('ios/App/App/bible/pce-bible.txt'));
  const ipa = {...IPA_NAMES, accursed: 'incorrect-test-fallback', accusation: ledger.accusation.removeAutomaticIPA};
  const tally: Record<string, number> = {alias: 0, syllabifiedIpa: 0, ipa: 0, original: 0, pending: 0};
  let accusation = 0, accursedVerses = 0;
  for (const book of BOOK_ORDER) {
    assert.ok(corpus[book], book);
    for (const [chapter, verses] of Object.entries(corpus[book])) for (const verse of verses) {
      const ref = book + ' ' + chapter + ':' + verse.verse;
      const words = verse.text.match(/\baccursed\b/gi) || [];
      const accusations = verse.text.match(/\baccusation\b/gi) || [];
      if (!words.length && !accusations.length) continue;
      const plain = speechText(verse.text).text;
      // The reference-free rendering preserves all surrounding approvals.
      // Only the currently approved target tokens may differ in the ref-aware rendering.
      const baseline = buildSsml(plain, ledger.voice, ipa);
      assert.doesNotMatch(baseline, /<phoneme[^>]*>(?:accursed|accusation)<\/phoneme>/i, ref);
      if (words.length) {
        const code = contextVerseRef(ref);
        const keys = expected.get(code);
        assert.ok(keys, ref + ' unlisted accursed occurrence');
        assert.equal(keys.length, words.length, ref);
        let ordinal = 0;
        let desired = baseline.replace(/\baccursed\b/gi, word => {
          const key = keys[ordinal++];
          const reading = ACCURSED_READINGS[key];
          tally[key]++;
          if (reading.method === 'sub') return `<sub alias="${reading.text}">${word}</sub>`;
          if (reading.method === 'ipa') return `<phoneme alphabet="ipa" ph="${reading.text}">${word}</phoneme>`;
          return word;
        });
        assert.equal(ordinal, words.length, ref + ' rendered count');
        if (code === 'JOS:6:17') {
          const rahab = desired.replace(/<phoneme alphabet="ipa" ph="[^"]*">Rahab<\/phoneme>/, '<phoneme alphabet="ipa" ph="ˈreɪ.hæb">Rahab</phoneme>');
          assert.notEqual(rahab, desired, 'Rahab override in Joshua 6:17');
          desired = rahab;
        }
        if (code === 'JOS:6:17') desired = desired.replace(/<phoneme alphabet="ipa" ph="[^"]*">live<\/phoneme>/, 'live');
        if (code === '1CO:12:3') desired = desired.replace('calleth', '<phoneme alphabet="ipa" ph="ˈkɔːlɪθ">calleth</phoneme>');
        const actual = buildSsml(plain, ledger.voice, ipa, ref);
        assert.equal(actual, desired, ref + ' full verse');
        assert.equal(buildSsml(plain, ledger.voice, ipa, code + ':p999'), desired, ref + ' audio reference');
        assert.doesNotMatch(actual, /akurst|accur sid|accursèd|Rayhab/i, ref);
        // Do not propagate a Dragon listening approval to other voices.
        assert.doesNotMatch(buildSsml(plain, 'en-GB-RyanNeural', ipa, code), /<sub alias="accursid">|ə\.ˈkɜː|ˈreɪ\.hæb/, ref);
        expected.delete(code);
        accursedVerses++;
      }
      if (accusations.length) {
        assert.ok(accusationRefs.delete(ref), ref + ' unapproved accusation occurrence');
        assert.equal(accusations.length, 1, ref);
        assert.equal(buildSsml(plain, ledger.voice, ipa, ref), baseline, ref + ' original spelling');
        assert.equal((baseline.match(/\baccusation\b/gi) || []).length, 1, ref);
        accusation++;
      }
    }
  }
  assert.equal(expected.size, 0, 'Unconsumed Accursed ledger occurrences');
  assert.equal(accusationRefs.size, 0, 'Unconsumed Accusation ledger occurrences');
  assert.deepEqual(tally, {alias: 9, syllabifiedIpa: 2, ipa: 1, original: 2, pending: 6});
  assert.equal(Object.values(tally).reduce((a, b) => a + b), ledger.accursed.total);
  assert.equal(accursedVerses, 15);
  assert.equal(accusation, ledger.accusation.total);
  const front = JSON.parse(read('ios/Watch/KJBWatch/bible/frontmatter.json'));
  assert.doesNotMatch(JSON.stringify(front), /\b(?:accursed|accusation)\b/i, 'Front matter requires separate approval if a target appears');
  assert.throws(() => buildSsml('the accursed thing', CONTEXT_TEXT_VOICE, ipa, 'JOS:6:18'), /occurrence count mismatch/);
  assert.doesNotMatch(buildSsml('the accursed thing', CONTEXT_TEXT_VOICE, ipa, 'JOS:6:18:heading'), /<sub |ə\.ˈkɜː/);
  return {books: BOOK_ORDER.length, accursed: tally, accusation, accursedVerses, total: ledger.accursed.total + accusation, frontMatterMatches: 0};
}
