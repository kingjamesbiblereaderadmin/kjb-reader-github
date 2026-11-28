import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import bookBreakPoints from './bookBreakPoints.js';
import markBookHyphen from './markBookHyphen.js';
import { injectShyHtml } from '../../../lib/softHyphens.js';

globalThis.NodeFilter = { SHOW_TEXT: 4 };
function root(parts) {
  const nodes = parts.map(([value, excluded = false, scripture = true]) => ({
    nodeValue: value,
    parentElement: { closest(selector) { return selector === '.kjb-verse-text' ? scripture : excluded; } },
  }));
  return { textContent: nodes.map(node => node.nodeValue).join(''), nodes };
}
globalThis.document = {
  createTreeWalker(element) {
    const nodes = element.nodes;
    let index = 0;
    return { nextNode: () => nodes[index++] || null };
  },
};

test('Column cuts include discretionary hyphens, not only spaces', () => {
  const element = root([['The be\u00adgin\u00adning was']]);
  const points = bookBreakPoints(element);
  assert(points.includes(7));
  assert(points.includes(11));
  assert(points.includes(element.textContent.length));
});
test('Hyphen cuts leave two letters each side, except a three-letter word', () => {
  // A three-letter word has no 2/2 split, so at a page cut it may break 2/1 or
  // 1/2 — the same exception a justified line takes, so the page still fills.
  assert(bookBreakPoints(root([['ma\u00adn']])).includes(3));
  assert(bookBreakPoints(root([['m\u00adan']])).includes(2));
  assert(bookBreakPoints(root([['ma\u00adde']])).includes(3));
  // Two letters cannot: "i-" / "n" reads as a clipped letter.
  assert(!bookBreakPoints(root([['i\u00adn']])).includes(2));
  // A longer word never leaves a single letter behind.
  assert(!bookBreakPoints(root([['n\u00adning']])).includes(2));
});
test('Italic text-node boundaries do not cut a whole word', () => {
  assert(!bookBreakPoints(root([['be'], ['ginning']])).includes(2));
});
test('A verse number and leading spaces cannot become a column by themselves', () => {
  const points = bookBreakPoints(root([['12', true], [' '], ['¶', true], [' '], ['ma\u00adde']]));
  assert(points.every(point => point > 5));
});
test('Drop-cap numbers and letters are not cut points', () => {
  const points = bookBreakPoints(root([['1', true], ['I', true], ['N the beginning']]));
  assert(!points.includes(1));
  assert(!points.includes(2));
});
test('Hyphenating markup preserves tags and every scripture letter', () => {
  const html = '<em class="word">beginning</em> and';
  const output = injectShyHtml(html, {});
  assert.equal(output.replace(/\u00ad/g, ''), html);
  assert(output.includes('\u00ad'));
  // A three-letter word gets break points too, so a narrow column fills to the
  // edge instead of dropping it whole and stretching one gap.
  assert(output.includes(' a\u00adn\u00add'));
});

class Text {
  constructor(value) { this.nodeValue = value; }
  get length() { return this.nodeValue.length; }
  get textContent() { return this.nodeValue; }
  splitText(at) {
    const rest = new Text(this.nodeValue.slice(at));
    this.nodeValue = this.nodeValue.slice(0, at);
    const parent = this.parentNode;
    rest.parentNode = parent;
    parent.children.splice(parent.children.indexOf(this) + 1, 0, rest);
    return rest;
  }
  replaceWith(node) {
    const parent = this.parentNode;
    parent.children.splice(parent.children.indexOf(this), 1, node);
    node.parentNode = parent;
  }
}
class Element {
  constructor() { this.children = []; this.attributes = {}; }
  append(...nodes) {
    for (const node of nodes) {
      if (node.parentNode) {
        const old = node.parentNode.children;
        const index = old.indexOf(node);
        if (index >= 0) old.splice(index, 1);
      }
      node.parentNode = this;
      this.children.push(node);
    }
  }
  setAttribute(key, value) { this.attributes[key] = value; }
  get textContent() { return this.children.map(node => node.textContent).join(''); }
  get nodes() { return this.children.flatMap(node => node instanceof Text ? [node] : node.nodes); }
}
document.createElement = () => new Element();
test('Printed column dashes stay out of copied text and keep the final letter', () => {
  const paragraph = new Element();
  paragraph.append(new Text('be\u00adgin\u00ad'));
  markBookHyphen(paragraph);
  assert.equal(paragraph.textContent, 'be\u00adgin');
  const unit = paragraph.children[1];
  assert.equal(unit.className, 'kjb-fb-hyphen-end');
  assert.equal(unit.children[0].textContent, 'n');
  assert.equal(unit.children[1].attributes['aria-hidden'], 'true');
  assert.equal(unit.children[1].textContent, '');
});

// Exercise the real merger without requiring the app's browser-only import alias.
const source = fs.readFileSync(new URL('../../../lib/tts/bookFragmentWords.js', import.meta.url), 'utf8')
  .replace("import verseWords from '@/lib/tts/verseWords';", 'const verseWords = element => element.words;');
const { joinFragmentWords } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const word = (name, start = 0, end = 1) => ({ range: name, ranges: [name], start, end });
test('Two column halves retain one recorded word index', () => {
  const words = joinFragmentWords([
    { words: [word('begin')], length: 5, verse: '1', hyphenEnd: true },
    { words: [word('ning', 0, .4), word('was', .5, 1)], length: 10, verse: '1' },
  ]);
  assert.equal(words.length, 2);
  assert.deepEqual(words[0].ranges, ['begin', 'ning']);
  assert.equal(words[1].index, 1);
  assert.equal(words[0].start, 0);
  assert.equal(words[0].end, .6);
});
test('Multiple cuts in one word retain one timestamp', () => {
  const words = joinFragmentWords([
    { words: [word('be')], length: 2, verse: '1', hyphenEnd: true },
    { words: [word('gin')], length: 3, verse: '1', hyphenEnd: true },
    { words: [word('ning')], length: 4, verse: '1' },
  ]);
  assert.equal(words.length, 1);
  assert.deepEqual(words[0].ranges, ['be', 'gin', 'ning']);
  assert.equal(words[0].end, 1);
});
test('Ordinary word boundaries do not merge words', () => {
  assert.equal(joinFragmentWords([
    { words: [word('first')], length: 5, verse: '1' },
    { words: [word('second')], length: 6, verse: '1' },
  ]).length, 2);
});
test('Different verses never merge, even beside a hyphen', () => {
  assert.equal(joinFragmentWords([
    { words: [word('first')], length: 5, verse: '1', hyphenEnd: true },
    { words: [word('second')], length: 6, verse: '2' },
  ]).length, 2);
});
test('Empty passages remain safe', () => {
  assert.deepEqual(joinFragmentWords([]), []);
  assert.deepEqual(joinFragmentWords([{ words: [], length: 0 }]), []);
});