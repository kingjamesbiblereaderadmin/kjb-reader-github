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
const clean = (t) => t.replace(/^¶\s*/, '').replace(/[\[\]]/g, '').replace(/­/g, '').replace(/\s+/g, ' ').trim();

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
console.log(`Wrote ${index.length} books to ${path.relative(root, out)}`);
