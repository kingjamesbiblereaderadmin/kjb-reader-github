import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedVowel, speechAuditRegressionIssues } from './speechAuditChecks.ts';

test('audit distinguishes capital stress notation from invented vowels', () => {
  assert.deepEqual(speechAuditRegressionIssues(), []);
  assert.equal(inventedVowel('GAY', 'ˈɡeɪ'), false);
  assert.equal(inventedVowel('vites', 'vaɪtɪs'), true);
});

