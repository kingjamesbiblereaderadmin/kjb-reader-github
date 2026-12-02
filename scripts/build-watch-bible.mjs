// Builds the Bible data the Apple Watch app reads: one small JSON file per book
// (ios/Watch/KJBWatch/bible/GEN.json ...), plus books.json (the book list).
// It runs the app's own PCE parser over the bundled text file, so the watch
// shows exactly the words the phone does. Re-run after the text changes:
//   node scripts/build-watch-bible.mjs
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'ios/Watch/KJBWatch/bible');
const tmp = path.join(root, 'node_modules/.cache/watch-parser.mjs');

await build({
  entryPoints: [path.join(root, 'src/lib/biblePceParser.js')],
  bundle: true, format: 'esm', platform: 'node', outfile: tmp, logLevel: 'error',
  alias: { '@': path.join(root, 'src') },
});
const { parsePceText } = await import(pathToFileURL(tmp).href + `?t=${Date.now()}`);
const books = (await import(pathToFileURL(path.join(root, 'src/lib/bibleData.js')).href).catch(() => null));

const log = console.log; console.log = () => {};
const data = parsePceText(readFileSync(path.join(root, 'ios/App/App/bible/pce-bible.txt'), 'utf8'));
console.log = log;

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
// The first words of a chapter are printed in capitals (IN the beginning, THE
// LORD is my shepherd). Set them in normal case, keeping LORD and GOD as printed.
const unshout = (t) => {
  const words = t.split(' ');
  const caps = (w) => /^[A-Z]{2,}[^a-z]*$/.test(w) || w === 'I';
  if (!caps(words[0]) || words[0] === 'I') return t;
  let i = 0;
  while (i < words.length && caps(words[i]) && words[i] !== 'I') {
    const bare = words[i].replace(/[^A-Za-z]/g, '');
    if (!['LORD', 'GOD'].includes(bare) || i === 0 && bare !== 'LORD' && bare !== 'GOD') {
      words[i] = words[i].charAt(0) + words[i].slice(1).toLowerCase();
      if (i > 0) words[i] = words[i].toLowerCase();
    }
    i += 1;
  }
  return words.join(' ');
};
const clean = (t) => unshout(t.replace(/^¶\s*/, '').replace(/[\[\]]/g, '').replace(/­/g, '').replace(/\s+/g, ' ').trim());

// Canonical order and short names come from the app's own book list.
const src = readFileSync(path.join(root, 'src/lib/bibleData.js'), 'utf8');
const list = [...src.matchAll(/name: "([^"]+)", shortName: "([^"]+)", apiName: "([^"]+)", abbr: "([A-Z0-9]+)", chapters: (\d+)/g)]
  .map((m) => ({ name: m[1], short: m[2], api: m[3], abbr: m[4], chapters: Number(m[5]) }));
const index = [];
for (const b of list) {
  const keys = Object.keys(data).find((k) => k.toLowerCase() === b.api.toLowerCase())
    || Object.keys(data).find((k) => k.toLowerCase() === b.short.toLowerCase());
  const chapters = [];
  for (let c = 1; c <= b.chapters; c++) {
    const verses = (data[keys]?.[c] || []).map((v) => ({ n: v.verse, t: clean(v.text), ...(v.heading ? { h: v.heading } : {}) }));
    chapters.push(verses);
  }
  const total = chapters.reduce((s, c) => s + c.length, 0);
  if (!keys || !total) throw new Error(`No text for ${b.short} (${keys})`);
  writeFileSync(path.join(out, `${b.abbr}.json`), JSON.stringify(chapters));
  index.push({ abbr: b.abbr, name: b.short, chapters: b.chapters, ot: index.length < 39 });
}
writeFileSync(path.join(out, 'books.json'), JSON.stringify(index));

// The Gospel page, as text blocks the watch can page through. It is taken from
// the app's own share text, without the web links a watch cannot open.
const gospelSrc = readFileSync(path.join(root, 'src/components/GospelContent.jsx'), 'utf8');
const from = gospelSrc.indexOf('return `\u271d HOW TO BE SAVED') >= 0 ? gospelSrc.indexOf('return `\u271d HOW TO BE SAVED') : gospelSrc.indexOf('return `✝ HOW TO BE SAVED');
const to = gospelSrc.indexOf('`;', from);
if (from < 0 || to < 0) throw new Error('Gospel text not found');
const blocks = gospelSrc.slice(from + 8, to)
  .split(/\n━+\n/)
  .map((block) => block.split('\n').filter((l) => !/^\$\{link/.test(l) && !/^<https?:/.test(l) && !/^<\$\{origin\}/.test(l)).join('\n').trim())
  .filter(Boolean);
// The closing block is only links and calls to open the website.
const last = blocks[blocks.length - 1];
blocks[blocks.length - 1] = last.split('\n\n').filter((p) => !/Watch|Read the full|📖|🎬|▶/.test(p)).join('\n\n').trim();
writeFileSync(path.join(out, 'gospel.json'), JSON.stringify(blocks.filter(Boolean)));
console.log(`Wrote ${index.length} books to ${path.relative(root, out)}`);
