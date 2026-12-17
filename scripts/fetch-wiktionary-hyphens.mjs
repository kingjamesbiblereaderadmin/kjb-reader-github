#!/usr/bin/env node
// Third pass: the 266 hyphenated KJV names (hyphenated-words.json). Wiktionary rarely
// spells them with the KJV hyphen (Abed-nego -> Abednego), so try several spellings.
// Evidence only: a match under a different spelling is labelled `variant-spelling`
// and must be verified; the KJV spelling's own reading is never inferred.
//   WIKIMEDIA_TOKEN=... node scripts/fetch-wiktionary-hyphens.mjs [--limit N] [--out path] [--delay ms]
import fs from 'node:fs';
import { parseEnglish, lookup } from './fetch-wiktionary-rp.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const OUT = opt('out', 'reports/pronunciation-audit/wiktionary-rp-hyphens.json');
const LIMIT = Number(opt('limit', 0));
const DELAY = Number(opt('delay', 140));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function variants(word) {
  const parts = word.split('-').filter(Boolean);
  const list = [
    { title: cap(parts.join('')), kind: 'joined' },
    { title: parts.map(cap).join('-'), kind: 'hyphenated' },
    { title: parts.map(cap).join(' '), kind: 'spaced' },
    { title: cap(word), kind: 'as-written' },
  ];
  return list.filter((v, i) => list.findIndex((x) => x.title === v.title) === i);
}

async function main() {
  const token = process.env.WIKIMEDIA_TOKEN;
  if (!token) { console.error('Set WIKIMEDIA_TOKEN first.'); process.exit(1); }
  let words = JSON.parse(fs.readFileSync('reports/pronunciation-audit/hyphenated-words.json', 'utf8')).map((x) => x.word);
  if (LIMIT) words = words.slice(0, LIMIT);
  const out = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const save = () => fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  let requests = 0, n = 0;
  try {
    for (const w of words) {
      if (out[w]) continue;
      let hit = null;
      for (const v of variants(w)) {
        const art = await lookup(v.title, token); requests++;
        await new Promise((r) => setTimeout(r, DELAY));
        const entries = art?.article_body?.html ? parseEnglish(art.article_body.html) : [];
        if (entries.length) { hit = { ...v, url: art.url, entries }; break; }
      }
      out[w] = hit
        ? { status: hit.entries.some((e) => e.rp.length) ? 'rp-found' : 'no-rp-labelled', matchedTitle: hit.title, matchKind: hit.kind,
            label: hit.title.toLowerCase() === w ? 'exact-spelling' : 'variant-spelling (differs from KJV; verify)', url: hit.url, entries: hit.entries }
        : { status: 'no-entry', tried: variants(w).map((v) => v.title) };
      if (++n % 50 === 0) { save(); console.log(`${n}/${words.length}, requests: ${requests}`); }
    }
  } finally { save(); }
  const c = {}; for (const v of Object.values(out)) c[v.status] = (c[v.status] || 0) + 1;
  console.log('Done.', c, `${requests} requests ->`, OUT);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
