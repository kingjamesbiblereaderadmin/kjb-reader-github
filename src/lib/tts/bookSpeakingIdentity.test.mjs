import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import bookSpeakingRef from './bookSpeakingRef.js';
import stampBookClips from '../../components/bible/pagination/stampBookClips.js';

const identity = await readFile(new URL('./bookSpeakingRef.js', import.meta.url), 'utf8');
const stylesSource = (await readFile(new URL('./bookSpeakingStyles.js', import.meta.url), 'utf8'))
  .replace("'@/lib/tts/bookSpeakingRef'", JSON.stringify(`data:text/javascript,${encodeURIComponent(identity)}`));
const { default: styles } = await import(`data:text/javascript,${encodeURIComponent(stylesSource)}`);

test('every spoken section has a full book, chapter and clip identity', () => {
  for (const [selector, suffix] of [['intro', 'intro'], ['end', 'end'], ['[data-fbv="5"]', '5'],
    ['[data-fb-heading="9"]', 'h9'], ['[data-fb-sec="sub"]', 'sub'], ['[data-fb-sec="col"]', 'col']]) {
    assert.equal(bookSpeakingRef(selector, 'REV:6'), `REV:6:${suffix}`);
  }
  assert.equal(bookSpeakingRef('[data-fbv="5"]', 'REV:5'), 'REV:5:5');
  assert.equal(bookSpeakingRef('', 'REV:6'), '');
  assert.equal(bookSpeakingRef('[data-fbv="5"]', 'invalid'), '');
});

test('one live rule cannot retain the previous chapter or previous verse', () => {
  const before = styles('[data-fb-heading="13"]', 'REV:5');
  const after = styles('[data-fb-heading="5"]', 'REV:6');
  assert.ok(before.includes('[data-fb-clip="REV:5:h13"]'));
  assert.ok(after.includes('[data-fb-clip="REV:6:h5"]'));
  assert.ok(!after.includes('REV:5:13'));
  assert.ok(!after.includes('REV:5:5'));
  assert.ok(!after.includes('kjb-fb-speaking'));
  assert.ok(after.includes('[data-fb-previous] *'));
  assert.ok(after.includes('[data-fb-next] *'));
  assert.ok(after.includes(':not([data-fb-clip="REV:6:h5"] [data-fb-clip="REV:6:h5"])'));
  assert.ok(after.includes('box-decoration-break: slice'));
  assert.equal(styles('', 'REV:6'), '');
});

test('the chapter announcement washes whole blocks, never inline heading spans', () => {
  const intro = styles('intro', 'REV:7');
  assert.ok(intro.includes('.kjb-fb-title'));
  assert.ok(intro.includes('.kjb-fb-chapter'));
  assert.ok(!intro.includes('.kjb-fb-heading-text'));
  const verse = styles('[data-fbv="1"]', 'REV:7');
  assert.equal(verse, '', 'verse rectangles replace every legacy inline wash');
  assert.ok(!verse.includes('.kjb-fb-title'));
});

test('pagination stamps adjacent chapters separately, including continued verse tails', () => {
  const passage = (key, next = false) => {
    const verse = { dataset: { fbv: '5' } }, tail = { dataset: { fbvTail: '5' } };
    const paragraph = { dataset: {}, querySelectorAll: () => [verse, tail] };
    return { verse, tail, paragraph, dataset: next ? { fbNext: key } : { fbCurrent: key },
      querySelectorAll: (selector) => selector === '[data-fbv], [data-fbv-tail]' ? [verse, tail]
        : selector === '.kjb-fb-verse' ? [paragraph] : [] };
  };
  const previous = passage('REV:5'), next = passage('REV:6', true);
  stampBookClips({ children: [previous, next] });
  for (const part of ['verse', 'tail', 'paragraph']) {
    assert.equal(previous[part].dataset.fbClip, 'REV:5:5');
    assert.equal(next[part].dataset.fbClip, 'REV:6:5');
  }
});

test('obsolete class-only playback backgrounds no longer exist in book styles', async () => {
  const css = await readFile(new URL('../../components/bible/flipbook.css', import.meta.url), 'utf8');
  assert.ok(!/\.kjb-fb-(?:speaking|verse-speaking|first-speaking)\b/.test(css));
});