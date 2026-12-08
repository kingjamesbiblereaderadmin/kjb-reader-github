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
// The source encodes apostrophes and paragraph marks as placeholder bytes
// (U+FFFD / U+00B6). The website turns them into ' and a pilcrow before it
// renders; do the same here so the watch and TV show real apostrophes and
// paragraph marks instead of a black diamond.
// Owner 2026-12-04: the source is a windows-1252 file. Read as UTF-8, every
// byte above 127 arrived as U+FFFD — the ae ligature of "Jud\u00e6a" and the
// curly apostrophe alike — and the old placeholder rule then printed the
// ligature as an apostrophe, so the apps showed and said "Jud'a". Decode the
// file as what it is: the ligature is kept as the KJB prints it, and only the
// curly quotes become plain apostrophes.
const sourceText = new TextDecoder('windows-1252')
  .decode(readFileSync(path.join(root, 'ios/App/App/bible/pce-bible.txt')));

// Node decodes some of the windows-1252 punctuation to its C1 control code
// (0x92 arrives as U+0092, not U+2019), so both spellings are set here.
const normaliseMarks = (text) => text
  .replace(/[\u2018\u2019\u0091\u0092]/g, "'")
  .replace(/[\u201C\u201D\u0093\u0094]/g, '"')
  .replace(/\u0097/g, '\u2014')
  .replace(/\uFFFD/g, '');

const data = parsePceText(normaliseMarks(sourceText));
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
// Owner 2026-12-03: the watch, TV and vision apps must render the words
// exactly as the website does, so the chapter-opening capitals stay as
// printed and the [bracketed] supplied words keep their markers so the
// views can set them in italic instead of printing the brackets.
// The paragraph mark is kept: the website prints it, so the platforms do too.
const clean = (t) => t.replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim();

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
  // Owner 2026-12-04: the book's own PCE title travels with the list, so the
  // reader can head a chapter and announce it as the source prints it. A
  // rebuild used to drop it and leave only the plain name.
  index.push({
    abbr: b.abbr,
    name: b.short,
    chapters: b.chapters,
    ot: index.length < 39,
    ...(b.name && b.name !== b.short ? { full: b.name } : {}),
  });
}
writeFileSync(path.join(out, 'books.json'), JSON.stringify(index));

// --- front matter the phone draws itself -------------------------------------
// Psalm superscriptions, book colophons, the closing end markers and the two
// testament title pages all live outside the verse text on the phone, so they
// are exported here and drawn by the watch views in the same places.
const subsMod = await import(pathToFileURL(path.join(root, 'src/lib/bibleSubscripts.js')).href);
const byName = new Map();
for (const b of list) { byName.set(b.short.toLowerCase(), b.abbr); byName.set(b.api.toLowerCase(), b.abbr); }
const keyToAbbr = (key) => {
  const [name, chapter] = [key.slice(0, key.lastIndexOf(':')), key.slice(key.lastIndexOf(':') + 1)];
  const abbr = byName.get(name.toLowerCase());
  return abbr ? `${abbr}:${chapter}` : null;
};
const remap = (source) => {
  const outMap = {};
  for (const [key, value] of Object.entries(source || {})) {
    const mapped = keyToAbbr(key);
    if (mapped) outMap[mapped] = String(value).replace(/¶\s*/g, '').trim();
  }
  return outMap;
};
const frontMatter = {
  subscripts: remap(subsMod.SUBSCRIPTS),
  colophons: remap(subsMod.COLOPHONS),
  ends: { 'MAL:4': 'The End of the Prophets', 'REV:22': 'The End' },
  testaments: {
    old: ['THE', 'HOLY BIBLE', 'CONTAINING THE', 'OLD AND NEW TESTAMENTS',
      'TRANSLATED OUT OF THE ORIGINAL TONGUES: AND WITH',
      'THE FORMER TRANSLATIONS DILIGENTLY COMPARED',
      "AND REVISED, BY HIS MAJESTY'S SPECIAL COMMAND",
      'APPOINTED TO BE READ IN CHURCHES', 'AUTHORISED KING JAMES BIBLE'],
    // Owner 2026-12-04: the printed editions set NEW TESTAMENT on one line,
    // side by side, not stacked.
    new: ['THE', 'NEW TESTAMENT', 'OF', 'OUR LORD AND SAVIOUR', 'JESUS CHRIST',
      'TRANSLATED OUT OF THE ORIGINAL GREEK: AND WITH',
      'THE FORMER TRANSLATIONS DILIGENTLY COMPARED',
      "AND REVISED, BY HIS MAJESTY'S SPECIAL COMMAND",
      'APPOINTED TO BE READ IN CHURCHES'],
  },
};
writeFileSync(path.join(out, 'frontmatter.json'), JSON.stringify(frontMatter));


// The Gospel page, as text blocks the watch can page through. It is taken from
// the app's own share text, without the web links a watch cannot open.
const gospelSrc = readFileSync(path.join(root, 'src/components/GospelContent.jsx'), 'utf8');
const from = gospelSrc.indexOf('return `\u271d HOW TO BE SAVED') >= 0 ? gospelSrc.indexOf('return `\u271d HOW TO BE SAVED') : gospelSrc.indexOf('return `✝ HOW TO BE SAVED');
const to = gospelSrc.indexOf('`;', from);
if (from < 0 || to < 0) throw new Error('Gospel text not found');
const blocks = gospelSrc.slice(from + 8, to)
  .split(/\n━+\n/)
  .map((block) => block.split('\n').filter((l) => !/^\$\{link/.test(l) && !/^<https?:/.test(l) && !/^<\$\{origin\}/.test(l)
    // Link labels whose URL is dropped (a watch cannot open them) would be left
    // dangling, so the label goes with the link.
    && !/^(📖|▶|🎬)|^(Watch the Gospel|Read the full gospel)/.test(l)).join('\n').trim())
  .filter(Boolean);
// Owner 2026-12-02: the watch keeps the WHOLE How to be saved text. Only the
// lines that are web links are dropped, because a watch cannot open them; the
// closing paragraph stays so the page ends the same way it does on the phone.
writeFileSync(path.join(out, 'gospel.json'), JSON.stringify(blocks.filter(Boolean)));
console.log(`Wrote ${index.length} books to ${path.relative(root, out)}`);
