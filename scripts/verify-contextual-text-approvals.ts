// Verify the live renderer against the listener's occurrence-level ledger,
// not just dictionary coverage or the presence of a rule.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOOK_ORDER, parsePceText } from '../base44/shared/biblePceData.ts';
import { buildSsml } from '../base44/shared/speechSsml.ts';
import { speechText, IPA_NAMES } from '../base44/shared/speechText.ts';
import { contextVerseRef, CONTEXT_TEXT_VOICE, ACCURSED_ACTIONS, ACCURSED_ALIAS, ACCURSED_LITERAL, type ContextTextAction } from '../base44/shared/approvedContextText.ts';

const read = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
export function verifyContextualTextApprovals() {
  const ledger = JSON.parse(read('reports/pronunciation-audit/listener-approvals-2026-12-25-accursed-accusation.json'));
  assert.equal(ledger.voice, CONTEXT_TEXT_VOICE);
  const prior = JSON.parse(read('reports/pronunciation-audit/contextual-listener-approvals.json'));
  assert.ok(prior.entries.some(row => row.word === 'accursed' && row.status === 'superseded' && row.method === 'original-spelling'));
  assert.ok(!prior.entries.some(row => row.word === 'accursed' && row.status === 'listener-approved'));
  assert.ok(prior.entries.some(row => row.word === 'accusation' && row.status === 'listener-approved' && row.method === 'original-spelling'));
  const expected = new Map<string, ContextTextAction[]>();
  for (const rule of ledger.accursed.contextRules) {
    assert.ok(rule.method === 'sub' || rule.method === 'direct-respelling');
    assert.equal(rule.method === 'sub' ? rule.alias : rule.text, rule.method === 'sub' ? ACCURSED_ALIAS : ACCURSED_LITERAL);
    for (const [ref, occurrences] of Object.entries(rule.occurrences) as [string, number[]][]) {
      const actions = expected.get(ref) || [];
      for (const n of occurrences) {
        assert.ok(Number.isInteger(n) && n > 0 && !actions[n - 1], ref + ' duplicate/invalid occurrence');
        actions[n - 1] = rule.method;
      }
      expected.set(ref, actions);
    }
  }
  for (const [ref, actions] of expected) {
    assert.ok(Array.from(actions).every(Boolean), ref + ' missing ordinal');
    assert.deepEqual(ACCURSED_ACTIONS[contextVerseRef(ref)], actions, ref + ' canonical vs approved ledger');
  }
  assert.equal(Object.keys(ACCURSED_ACTIONS).length, expected.size);
  assert.equal(ledger.accusation.method, 'original');
  const accusationRefs = new Set<string>(ledger.accusation.references);
  assert.equal(accusationRefs.size, ledger.accusation.references.length);
  const corpus = parsePceText(read('ios/App/App/bible/pce-bible.txt'));
  const ipa = {...IPA_NAMES, accursed: 'incorrect-test-fallback', accusation: ledger.accusation.removeAutomaticIPA};
  let sub = 0, literal = 0, original = 0, accursedVerses = 0;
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
        const actions = expected.get(ref);
        assert.ok(actions, ref + ' unapproved accursed occurrence');
        assert.equal(actions.length, words.length, ref);
        let ordinal = 0;
        const desired = baseline.replace(/\baccursed\b/gi, word => {
          const action = actions[ordinal++];
          if (action === 'sub') { sub++; return `<sub alias="${ACCURSED_ALIAS}">${word}</sub>`; }
          assert.equal(action, 'direct-respelling', ref);
          literal++;
          return ACCURSED_LITERAL;
        });
        assert.equal(ordinal, words.length, ref + ' rendered count');
        assert.equal(buildSsml(plain, ledger.voice, ipa, ref), desired, ref + ' full verse');
        assert.equal(buildSsml(plain, ledger.voice, ipa, contextVerseRef(ref) + ':p999'), desired, ref + ' audio reference');
        // Do not propagate a Dragon listening approval to other voices.
        assert.doesNotMatch(buildSsml(plain, 'en-GB-RyanNeural', ipa, contextVerseRef(ref)), /<sub alias="accursid">|\bakurst\b/i, ref);
        expected.delete(ref);
        accursedVerses++;
      }
      if (accusations.length) {
        assert.ok(accusationRefs.delete(ref), ref + ' unapproved accusation occurrence');
        assert.equal(accusations.length, 1, ref);
        assert.equal(buildSsml(plain, ledger.voice, ipa, ref), baseline, ref + ' original spelling');
        assert.equal((baseline.match(/\baccusation\b/gi) || []).length, 1, ref);
        original++;
      }
    }
  }
  assert.equal(expected.size, 0, 'Unconsumed Accursed ledger occurrences');
  assert.equal(accusationRefs.size, 0, 'Unconsumed Accusation ledger occurrences');
  assert.deepEqual({sub, literal, original, accursedVerses}, {sub: 11, literal: 9, original: 10, accursedVerses: 15});
  assert.equal(sub + literal, ledger.accursed.total);
  assert.equal(original, ledger.accusation.total);
  const front = JSON.parse(read('ios/Watch/KJBWatch/bible/frontmatter.json'));
  assert.doesNotMatch(JSON.stringify(front), /\b(?:accursed|accusation)\b/i, 'Front matter requires separate approval if a target appears');
  assert.throws(() => buildSsml('the accursed thing', CONTEXT_TEXT_VOICE, ipa, 'JOS:6:18'), /occurrence count mismatch/);
  assert.doesNotMatch(buildSsml('the accursed thing', CONTEXT_TEXT_VOICE, ipa, 'JOS:6:18:heading'), /<sub |\bakurst\b/);
  return {books: BOOK_ORDER.length, sub, literal, original, accursedVerses, total: sub + literal + original, frontMatterMatches: 0};
}
