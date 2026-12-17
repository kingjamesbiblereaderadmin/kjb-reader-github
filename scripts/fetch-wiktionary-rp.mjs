#!/usr/bin/env node
// Collects British RP pronunciation EVIDENCE from Wiktionary via the Wikimedia
// Enterprise On-demand API, for every word in the KJB unique-word inventory.
//
// Evidence only: output never touches runtime overrides or listener approvals
// (see docs/pronunciation-backtrack-2026-12-15.md: no automatic Wiktionary fallback).
// Words with no entry / no RP reading are flagged, not guessed.
//
// Usage (token stays in your shell, never in the repo):
//   WIKIMEDIA_TOKEN=... node scripts/fetch-wiktionary-rp.mjs --sample 5
//   WIKIMEDIA_TOKEN=... node scripts/fetch-wiktionary-rp.mjs            # full run, resumable
// Options: --limit N  --out path  --raw-dir dir (save raw responses)  --delay ms
//
// Free plan: 10 req/s and a monthly request cap; default delay keeps ~7 req/s.
// Names are tried lowercase, then Capitalised (Wiktionary titles proper nouns capitalised).

import fs from 'node:fs';
import path from 'node:path';

const API = 'https://api.enterprise.wikimedia.com/v2/articles/';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const WORDS = opt('words', 'reports/pronunciation-audit/unique-words.txt');
const sample = Number(opt('sample', 0));
const limit = Number(opt('limit', 0));
const OUT = opt('out', 'reports/pronunciation-audit/wiktionary-rp-evidence.json');
const RAW = opt('raw-dir', sample ? 'reports/pronunciation-audit/wiktionary-raw-sample' : '');
const DELAY = Number(opt('delay', 140));

const RP_RE = /\b(RP|Received Pronunciation|UK|British|Southern England)\b/i;
const POS_RE = /^(Noun|Verb|Adjective|Adverb|Proper noun|Pronoun|Preposition|Conjunction|Interjection|Determiner|Particle|Numeral|Article|Contraction|Prefix|Suffix)\b/i;

const decode = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ');
const text = (html) => decode(html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

// Parse Wiktionary HTML -> English entries with RP / other-accent IPA and first glosses.
export function parseEnglish(html) {
  const parts = html.split(/(<h[2-4][^>]*>[\s\S]*?<\/h[2-4]>)/i);
  let inEnglish = false;
  let etym = 'Etymology';
  const entries = new Map();
  const get = (k) => { if (!entries.has(k)) entries.set(k, { etymology: k, rp: [], other: [], senses: [] }); return entries.get(k); };
  for (let i = 1; i < parts.length; i += 2) {
    const level = Number(parts[i].match(/<h([2-4])/i)[1]);
    const title = text(parts[i]).replace(/\[edit\]/i, '').trim();
    const body = parts[i + 1] || '';
    if (level === 2) { inEnglish = title === 'English'; etym = 'Etymology'; continue; }
    if (!inEnglish) continue;
    if (/^Etymology/i.test(title)) { etym = title; continue; }
    if (/^Pronunciation/i.test(title)) {
      const e = get(etym);
      for (const li of body.split(/<li[\s>]/i).slice(1)) {
        const t = text(li.split(/<\/li>/i)[0].replace(/^[^>]*>/, ''));
        const ipas = [...t.matchAll(/(?:\/[^\/\s][^\/]*\/|\[[^\]\s][^\]]*\])/g)].map((m) => m[0]);
        if (!ipas.length) continue;
        const label = (t.match(/^\(?([^:()]*(?:\([^)]*\))?[^:]*?)\)?\s*(?:IPA|Audio|Rhymes)/i) || [])[1] || t.slice(0, 40);
        const rec = { accent: label.trim(), ipa: [...new Set(ipas)] };
        (RP_RE.test(t.slice(0, t.search(/\/|\[/))) ? e.rp : e.other).push(rec);
      }
      continue;
    }
    if (POS_RE.test(title)) {
      const li = body.match(/<ol[\s\S]*?<li[^>]*>([\s\S]*?)(?:<\/li>|<ul|<ol)/i);
      get(etym).senses.push({ pos: title, gloss: li ? text(li[1]).split(/\s\[/)[0].slice(0, 160) : '' });
    }
  }
  return [...entries.values()].filter((e) => e.rp.length || e.other.length || e.senses.length);
}

export async function lookup(title, token) {
  const res = await fetch(API + encodeURIComponent(title.replace(/ /g, '_')), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      filters: [{ field: 'is_part_of.identifier', value: 'enwiktionary' }],
      fields: ['name', 'url', 'date_modified', 'article_body'],
      limit: 1,
    }),
  });
  if (res.status === 401) throw new Error('401: token expired/invalid. Get a fresh access token and re-run (progress is saved).');
  if (res.status === 429) throw new Error('429: monthly cap or rate limit hit. Progress saved; re-run later.');
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  const data = await res.json();
  return Array.isArray(data) ? data[0] ?? null : data;
}

async function main() {
  const token = process.env.WIKIMEDIA_TOKEN;
  if (!token) { console.error('Set WIKIMEDIA_TOKEN in your shell first.'); process.exit(1); }
  let words = fs.readFileSync(WORDS, 'utf8').split('\n').map((w) => w.trim()).filter(Boolean);
  if (sample) words = words.filter((_, i) => i % Math.floor(words.length / sample) === 0).slice(0, sample);
  if (limit) words = words.slice(0, limit);
  const out = fs.existsSync(OUT) && !sample ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  if (RAW) fs.mkdirSync(RAW, { recursive: true });
  const save = () => fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  let n = 0;
  try {
    for (const w of words) {
      if (out[w]) continue;
      let art = null; let tried = w;
      const cap = w[0].toUpperCase() + w.slice(1);
      const titles = [w, cap, ...(/[æœ]/.test(w) ? [w.replace(/æ/g, 'ae').replace(/œ/g, 'oe'), cap.replace(/æ/g, 'ae').replace(/œ/g, 'oe')] : [])];
      for (const t of titles) {
        art = await lookup(t, token); tried = t;
        await new Promise((r) => setTimeout(r, DELAY));
        if (art) break;
      }
      const html = art?.article_body?.html || '';
      if (RAW && art) fs.writeFileSync(path.join(RAW, `${w}.json`), JSON.stringify(art, null, 1));
      const entries = html ? parseEnglish(html) : [];
      const hasRp = entries.some((e) => e.rp.length);
      out[w] = {
        status: !art ? 'no-entry' : !entries.length ? 'no-english-entry' : hasRp ? 'rp-found' : 'no-rp-labelled',
        title: art ? tried : null, url: art?.url || null, fetched: new Date().toISOString().slice(0, 10), entries,
      };
      if (++n % 50 === 0) { save(); console.log(`${n} fetched, last: ${w} (${out[w].status})`); }
    }
  } finally { save(); }
  const counts = {};
  for (const v of Object.values(out)) counts[v.status] = (counts[v.status] || 0) + 1;
  console.log('Done.', counts, '->', OUT);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
