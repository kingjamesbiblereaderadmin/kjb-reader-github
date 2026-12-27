import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWordList, migrateMarks, markVerse, passAll, verseMark, reviewCounts, fixLines } from './wordAudit.js';
const books = [{ abbr: 'GEN', apiName: 'Genesis', shortName: 'Genesis' }, { abbr: 'REV', apiName: 'Revelation', shortName: 'Revelation' }];
const bible = { Genesis: { 1: Array.from({length: 7}, (_, i) => ({ verse: i+1, text: 'Bow, bow.' })) },
  Revelation: {22: [{ verse: 21, text: 'Bow.' }]} };
const row = buildWordList(books, bible).find(x => x.word === 'bow');
test('all matching verses in canonical order, repeated word counted once per verse', () => {
  assert.equal(row.count, 8);
  assert.equal(row.refs.length, 8);
  assert.equal(row.refs[7].ref, 'REV:22:21');
});
test('pass one verse does not pass others and contextual fixes export independently', () => {
  let mark = markVerse(undefined, row.refs[0], 'pass');
  mark = markVerse(mark, row.refs[1], 'fix', 'baʊ');
  mark = markVerse(mark, row.refs[2], 'fix', 'bəʊ');
  assert.deepEqual(reviewCounts(row, mark), { passed: 1, fixes: 2, remaining: 5 });
  assert.equal(verseMark(mark,row.refs[3].ref), undefined);
  assert.deepEqual(fixLines({bow:mark}), ['bow | Genesis 1:2 | baʊ','bow | Genesis 1:3 | bəʊ']);
  mark = passAll(mark);
  assert.deepEqual(reviewCounts(row,mark), {passed: 6, fixes: 2, remaining: 0});
  mark = markVerse(mark, row.refs[1], 'pass');
  mark = markVerse(mark, row.refs[0], 'unmarked');
  assert.deepEqual(reviewCounts(row,mark), {passed: 6, fixes: 1, remaining: 1});
});
test('legacy single-verse pass and fix are not mistaken for all-verse approval', () => {
  for (const result of ['pass','fix']) {
    const migrated = migrateMarks({bow: {result, ref:'Genesis 1:6', ipa:'baʊ'}}, [row]).bow;
    assert.equal(verseMark(migrated,'GEN:1:6').result,result);
    assert.equal(reviewCounts(row,migrated).remaining,7);
  }
});
