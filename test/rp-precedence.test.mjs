import test from 'node:test';
import assert from 'node:assert/strict';
import { rpCorrections } from '../base44/shared/groupedRpBatch/corrections.js';

// Mirrors how the trial engine merges corrections into saved overrides.
const merge = (saved, targets) => {
  const out = { ...saved };
  for (const c of rpCorrections(targets)) out[c.word + '#' + c.occurrence] = c.ipa;
  return out;
};
const target = { word: 'record', occurrence: 1, ipa: 'rɪˈkɔːd' };

for (const [name, old] of [['IPA', 'ˈrɛkɔːd'], ['respelling', 'direct:reck-ord'], ['original spelling', 'original:']]) {
  test('RP overrides an earlier ' + name + ' approval', () => {
    assert.equal(merge({ 'record#1': old }, [target])['record#1'], target.ipa);
  });
}

test('unrelated approvals are preserved', () => {
  const saved = { 'record#2': 'ˈrɛkɔːd', 'rahab#1': 'ˈreɪhæb' };
  assert.deepEqual(merge(saved, [target]), { ...saved, 'record#1': target.ipa });
});

test('keep targets do not replace earlier decisions', () => {
  assert.deepEqual(merge({ 'hast#1': 'original:' }, [{ word: 'hast', occurrence: 1, keep: true }]), { 'hast#1': 'original:' });
});

test('heteronym occurrences keep their own readings', () => {
  const out = merge({}, [target, { word: 'record', occurrence: 2, ipa: 'ˈrɛkɔːd' }]);
  assert.equal(out['record#1'], 'rɪˈkɔːd');
  assert.equal(out['record#2'], 'ˈrɛkɔːd');
});
