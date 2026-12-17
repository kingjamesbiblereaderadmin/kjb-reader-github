#!/usr/bin/env node
// Second pass: for words the first pass could not resolve (no entry / no English
// entry / no RP-labelled reading), look for a ROOT word and record the root's RP
// evidence as a clearly labelled `root-candidate`. Never an approval, never the
// word's own reading (inflections can shift sound: -eth, -ed, -s ...).
//
// Needs the first-pass output. Reuses its results when a root is already known
// (no extra request), so only genuinely new roots cost quota.
//   WIKIMEDIA_TOKEN=... node scripts/fetch-wiktionary-roots.mjs [--evidence path] [--out path] [--limit N] [--delay ms]

import fs from 'node:fs';
import { parseEnglish, lookup } from './fetch-wiktionary-rp.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const EVID = opt('evidence', 'reports/pronunciation-audit/wiktionary-rp-evidence.json');
const OUT = opt('out', 'reports/pronunciation-audit/wiktionary-rp-roots.json');
const LIMIT = Number(opt('limit', 0));
const DELAY = Number(opt('delay', 140));
const WORDS = 'reports/pronunciation-audit/unique-words.txt';

// Root named by Wiktionary itself: "archaic third-person singular ... form of love".
export function rootFromGloss(gloss) {
  const g = (gloss || '').split(/[;.]/)[0].trim();
  const m = g.match(/\b(?:form|plural|participle|person|tense|comparative|superlative|spelling|variant|alternative)\b[^]*?\bof\s+([A-Za-z][A-Za-z'-]*)\s*$/i);
  return m ? m[1].toLowerCase() : null;
}

// Suffix heuristics, ordered; only candidates that are real inventory words are tried.
const RULES = [
  ['eth', ['', 'e']], ['est', ['', 'e']], ['edst', ['', 'e']], ['dst', ['', 'e']], ['th', ['', 'e']],
  ['ied', ['y']], ['ies', ['y']], ['ed', ['', 'e']], ['es', ['', 'e']], ['ing', ['', 'e']], ['ly', ['']],
  ['ness', ['']], ['ers', ['', 'er']], ['er', ['', 'e']], ['s', ['']], ['d', ['']],
];
export function suffixCandidates(word, inv) {
  const out = [];
  for (const [suf, reps] of RULES) {
    if (!word.endsWith(suf) || word.length - suf.length < 3) continue;
    const stem = word.slice(0, -suf.length);
    for (const r of reps) for (const c of [stem + r, stem.length > 3 && stem.at(-1) === stem.at(-2) ? stem.slice(0, -1) + r : null]) {
      if (c && c !== word && inv.has(c) && !out.some((o) => o.root === c)) out.push({ root: c, via: `suffix:-${suf}` });
    }
  }
  return out.slice(0, 3);
}

async function main() {
  const token = process.env.WIKIMEDIA_TOKEN;
  if (!token) { console.error('Set WIKIMEDIA_TOKEN first.'); process.exit(1); }
  const evid = JSON.parse(fs.readFileSync(EVID, 'utf8'));
  const inv = new Set(fs.readFileSync(WORDS, 'utf8').split('\n').map((w) => w.trim()).filter(Boolean));
  let targets = Object.keys(evid).filter((w) => evid[w].status !== 'rp-found');
  if (LIMIT) targets = targets.slice(0, LIMIT);
  const out = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const cache = {}; // root -> { status, rp }
  const save = () => fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let requests = 0, n = 0;

  async function rootEvidence(root) {
    if (cache[root]) return cache[root];
    const known = evid[root];
    if (known) { cache[root] = { status: known.status, rp: known.entries.flatMap((e) => e.rp.map((r) => ({ etymology: e.etymology, ...r }))), source: 'first-pass' }; return cache[root]; }
    let art = null;
    for (const t of [root, root[0].toUpperCase() + root.slice(1)]) { art = await lookup(t, token); requests++; await sleep(DELAY); if (art) break; }
    const entries = art?.article_body?.html ? parseEnglish(art.article_body.html) : [];
    cache[root] = { status: !art ? 'no-entry' : entries.some((e) => e.rp.length) ? 'rp-found' : 'no-rp-labelled', rp: entries.flatMap((e) => e.rp.map((r) => ({ etymology: e.etymology, ...r }))), source: 'fetched' };
    return cache[root];
  }

  try {
    for (const w of targets) {
      if (out[w]) continue;
      const cands = [];
      for (const e of evid[w].entries || []) for (const s of e.senses || []) { const r = rootFromGloss(s.gloss); if (r && r !== w) cands.push({ root: r, via: 'gloss', gloss: s.gloss }); }
      for (const c of suffixCandidates(w, inv)) if (!cands.some((x) => x.root === c.root)) cands.push(c);
      const results = [];
      for (const c of cands.slice(0, 3)) results.push({ ...c, ...(await rootEvidence(c.root)) });
      out[w] = { label: 'root-candidate (NOT the word\'s own reading; verify before use)', ownStatus: evid[w].status, roots: results, flagged: results.every((r) => !r.rp.length) };
      if (++n % 100 === 0) { save(); console.log(`${n}/${targets.length}, requests: ${requests}`); }
    }
  } finally { save(); }
  const withRp = Object.values(out).filter((v) => v.roots.some((r) => r.rp.length)).length;
  console.log(`Done. ${Object.keys(out).length} words, ${withRp} with a root RP candidate, ${requests} new requests -> ${OUT}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
