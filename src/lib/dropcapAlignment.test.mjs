import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDropcapAlignment } from './dropcapAlignment.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.000001, `${actual} != ${expected}`);
const faces = [
  { name: 'book serif', firstBaseline: 1.08, secondBaseline: 2.58, firstAscent: 0.81, capAscent: 0.72, capDescent: 0, capHalf: 0.32, boxHeight: 2.97 },
  { name: 'read lines', firstBaseline: 1.2, secondBaseline: 2.825, firstAscent: 0.79, capAscent: 0.7, capDescent: 0, capHalf: 0.34, boxHeight: 3.22 },
  { name: 'read paragraphs', firstBaseline: 1.4, secondBaseline: 3.4, firstAscent: 0.85, capAscent: 0.68, capDescent: 0, capHalf: 0.27, boxHeight: 3.97 },
  { name: 'accessibility face', firstBaseline: 1.35, secondBaseline: 3.05, firstAscent: 0.9, capAscent: 0.65, capDescent: 0, capHalf: 0.18, boxHeight: 3.37 },
  { name: 'rounded or descending letter', firstBaseline: 1.1, secondBaseline: 2.6, firstAscent: 0.8, capAscent: 0.74, capDescent: 0.04, capHalf: 0.31, boxHeight: 2.97 },
];
for (const input of faces) test(`aligns both visible edges for ${input.name}`, () => {
  const result = calculateDropcapAlignment(input);
  const baseline = result.height / 2 + result.size * input.capHalf + result.offset * result.size;
  near(baseline - result.size * input.capAscent, input.firstBaseline - input.firstAscent);
  near(baseline + result.size * input.capDescent, input.secondBaseline);
  near(result.size * result.leading, input.boxHeight);
  for (const zoom of [0.8, 1, 1.5, 2, 3]) near((baseline + result.size * input.capDescent) * zoom, input.secondBaseline * zoom);
});
test('does not replace the fallback with invalid metrics', () => {
  assert.equal(calculateDropcapAlignment({ ...faces[0], capAscent: NaN }), null);
  assert.equal(calculateDropcapAlignment({ ...faces[0], capAscent: 0 }), null);
  assert.equal(calculateDropcapAlignment({ ...faces[0], secondBaseline: 0 }), null);
});