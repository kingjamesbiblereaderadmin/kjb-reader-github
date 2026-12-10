import test from 'node:test';
import assert from 'node:assert/strict';
import verseBandRects from './verseBandRects.js';

const clip = { left: 0, right: 340, top: 0, bottom: 600 };
const column = { left: 10, right: 150 };
test('the rule and wash share one rectangle extending beyond a two-line cap', () => {
  const rects = [
    { left: 10, right: 50, top: 20, bottom: 76 },
    { left: 52, right: 148, top: 23, bottom: 43 },
    { left: 52, right: 148, top: 51, bottom: 71 },
    { left: 12, right: 149, top: 79, bottom: 99 },
    { left: 12, right: 84, top: 107, bottom: 127 },
  ];
  assert.deepEqual(verseBandRects(rects, [column], clip, 6), [{ left: 10, top: 14, width: 140, height: 119 }]);
});
test('a continued verse gets separate straight rectangles, never a wash through the gutter', () => {
  const rects = [
    { left: 14, right: 145, top: 550, bottom: 580 },
    { left: 184, right: 306, top: 2, bottom: 32 },
    { left: 184, right: 245, top: 38, bottom: 68 },
  ];
  assert.deepEqual(verseBandRects(rects, [column, { left: 180, right: 320 }], clip, 6), [
    { left: 10, top: 544, width: 140, height: 42 }, { left: 180, top: 0, width: 140, height: 74 },
  ]);
});
test('hidden columns and the book tool rail never receive a rectangle', () => {
  assert.deepEqual(verseBandRects([{ left: 350, right: 460, top: 10, bottom: 90 }],
    [{ left: 345, right: 480 }], clip, 6), []);
});