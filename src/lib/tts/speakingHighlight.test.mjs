import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import bookStaticMarkup from '../bookStaticMarkup.js';

const implementation = (await readFile(new URL('./applyBookSpeaking.js', import.meta.url), 'utf8'))
  .replace(/^import paintDropcapSpeaking[^\n]+/m, 'const paintDropcapSpeaking = () => () => {};');
const { default: applyBookSpeaking } = await import(`data:text/javascript,${encodeURIComponent(implementation)}`);
const node = (dataset = {}, classes = []) => {
  const values = new Set(classes);
  return { dataset, classList: { add: (...names) => names.forEach((n) => values.add(n)),
    remove: (...names) => names.forEach((n) => values.delete(n)), contains: (n) => values.has(n) },
    closest: () => null, querySelectorAll: () => [] };
};
function fixture({ previous = false, hidden = false, key = 'REV:3', multi = false, tail = false } = {}) {
  const wrapper = node({ fbCurrent: key });
  const paragraph = node({}, ['kjb-fb-verse-speaking']);
  const span = node(tail ? { fbvTail: '1' } : { fbv: '1' }, ['kjb-fb-speaking']);
  paragraph.querySelectorAll = () => multi ? [span, node({ fbv: '2' })] : [span];
  span.closest = (selector) => selector.includes('data-fb-next') ? ((previous || hidden) ? {} : null)
    : selector === '[data-fb-current]' ? wrapper : selector === '.kjb-fb-verse' ? paragraph : null;
  const root = { querySelectorAll: (selector) => selector.startsWith('.kjb-fb-speaking') ? [span, paragraph] : [span] };
  return { root, paragraph, span };
}

test('pagination materialises clean scripture, never cached playback or selections', () => {
  const raw = '<div data-fb-current="REV:2"><p class="kjb-fb-verse kjb-fb-verse-speaking"><span class="kjb-fb-speaking kjb-fb-selected" data-fb-colour="yellow" data-kjb-measured-speaking="" data-fbv="1"><em>These</em> things</span></p></div>';
  const clean = bookStaticMarkup(raw);
  assert.equal(clean, '<div data-fb-current="REV:2"><p class="kjb-fb-verse"><span data-fbv="1"><em>These</em> things</span></p></div>');
  assert.equal(bookStaticMarkup(clean), clean);
});

test('a standalone verse has one paragraph paint owner, not a nested verse owner', () => {
  const { root, span, paragraph } = fixture();
  const clear = applyBookSpeaking(root, '[data-fbv="1"]', 'REV:3');
  assert.equal(span.classList.contains('kjb-fb-speaking'), false);
  assert.equal(paragraph.classList.contains('kjb-fb-speaking'), true);
  clear();
  assert.equal(paragraph.classList.contains('kjb-fb-speaking'), false);
});

test('a multi-verse paragraph marks only the spoken verse', () => {
  const { root, span, paragraph } = fixture({ multi: true });
  applyBookSpeaking(root, '[data-fbv="1"]', 'REV:3');
  assert.equal(span.classList.contains('kjb-fb-speaking'), true);
  assert.equal(paragraph.classList.contains('kjb-fb-speaking'), false);
});

for (const options of [{ previous: true }, { hidden: true }, { key: 'REV:2' }]) {
  test(`stale marks are removed from excluded chapter copies: ${JSON.stringify(options)}`, () => {
    const { root, span, paragraph } = fixture(options);
    applyBookSpeaking(root, '[data-fbv="1"]', 'REV:3');
    assert.equal(span.classList.contains('kjb-fb-speaking'), false);
    assert.equal(paragraph.classList.contains('kjb-fb-verse-speaking'), false);
  });
}

test('a continued verse tail also gets exactly one paint owner', () => {
  const { root, paragraph, span } = fixture({ tail: true });
  applyBookSpeaking(root, '[data-fbv="1"]', 'REV:3');
  assert.equal(paragraph.classList.contains('kjb-fb-speaking'), true);
  assert.equal(span.classList.contains('kjb-fb-speaking'), false);
});

test('chapter transition resolves the stored clip reference, never a new chapter index', async () => {
  const source = await readFile(new URL('../../hooks/useBibleTts.js', import.meta.url), 'utf8');
  const expression = source.match(/const current = ([^;]+);\n\s*\/\/ A verse number/)[1];
  const current = new Function('highlightClip', 'chapterKey', `return ${expression};`);
  const oldClip = { ref: 'REV:2:1', verse: 1, kind: 'verse' };
  assert.equal(current(oldClip, 'REV:3'), null);
  assert.equal(current(oldClip, 'REV:20'), null);
  assert.equal(current(oldClip, 'REV:2'), oldClip);
  assert.equal(current(null, 'REV:3'), null);
});