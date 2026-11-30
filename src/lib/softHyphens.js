// Soft-hyphen injection for the two-column printed-Bible layout.
//
// Browser `hyphens: auto` depends on hyphenation dictionaries that are missing
// or inconsistent across environments (headless/remote browsers, some Android
// WebViews), which left the two-column view with bare mid-word breaks or no
// breaks at all. Instead the app ships its own hyphenation points:
// `public/hyphenation.json` holds the break points of the Bible's vocabulary,
// computed from the verified PCE text against LibreOffice's en-US Liang
// patterns (the same patterns Chromium uses). Those points are injected as
// U+00AD soft hyphens — invisible until a line actually breaks there, then a
// visible hyphen renders, exactly like a printed Bible.
//
// Copy/share/export flows always use the raw verse text, so soft hyphens never
// reach copied scripture. A `copy` event listener below additionally strips
// them when the user manually selects and copies text in the reader.

const SHY = '­';

let mapPromise = null;
let shyMap = null;

export function ensureShyMap() {
  if (!mapPromise) {
    mapPromise = fetch('/hyphenation.json')
      .then(r => (r.ok ? r.json() : {}))
      .then(m => { shyMap = m; return m; })
      .catch(() => { mapPromise = null; return {}; });
  }
  return mapPromise;
}

export function getShyMap() {
  return shyMap;
}

// Inject soft hyphens into an HTML string's TEXT segments only — anything
// between '<' and '>' (tags, attributes) is left untouched.
export function injectShyHtml(html, map) {
  if (!map) return html;
  let out = '';
  let i = 0;
  const n = html.length;
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt === -1) { out += hyphenateText(html.slice(i), map); break; }
    if (lt > i) out += hyphenateText(html.slice(i, lt), map);
    const gt = html.indexOf('>', lt);
    if (gt === -1) { out += html.slice(lt); break; }
    out += html.slice(lt, gt + 1);
    i = gt + 1;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Fallback break points for words that are NOT in hyphenation.json (inflected
// forms like "Philistines" and rare names): reuse the stem's points, or for
// long words (7+ letters) use a simple vowel/consonant syllable split.

const ONSETS = new Set([
  'th', 'sh', 'ch', 'ph', 'wh', 'bl', 'br', 'cl', 'cr', 'dr', 'fl', 'fr',
  'gl', 'gr', 'pl', 'pr', 'tr', 'sc', 'sk', 'sl', 'sm', 'sn', 'sp', 'st', 'sw',
]);
const SUFFIXES = [
  'es', 's', 'ed', 'd', 'eth', 'th', 'est', 'st', 'ing', 'ly', 'ness', 'ful',
  'er', 'ers', 'ite', 'ites', 'ish',
];
const fallbackCache = new Map();

function ownPoints(map, w) {
  return Object.prototype.hasOwnProperty.call(map, w) ? map[w] : null;
}

// Dictionary-style minimums: at least 2 letters stay before the hyphen and 3 after.
function keepValid(pts, len, minLeft) {
  return pts.filter((p) => p >= minLeft && len - p >= 3);
}

function stemPoints(w, map) {
  for (const suf of SUFFIXES) {
    if (w.length - suf.length < 4 || !w.endsWith(suf)) continue;
    const stem = w.slice(0, w.length - suf.length);
    for (const s of [stem, stem + 'e']) {
      const sp = ownPoints(map, s);
      if (!sp) continue;
      const pts = keepValid(sp.filter((p) => p <= stem.length), w.length, 2);
      if (pts.length) return pts;
    }
  }
  return null;
}

function isVowelAt(w, i) {
  const c = w[i];
  return 'aeiou'.indexOf(c) !== -1 || (c === 'y' && i > 0);
}

// Break between vowel groups: V-CV, VC-CV, and before a consonant cluster's
// natural onset (th, sh, ch, str...). Never inside a vowel group.
function syllablePoints(w) {
  const n = w.length;
  const pts = [];
  // A final "-ed" after anything but t/d is silent (purchased, fashioned): its
  // "e" is not a syllable of its own, so no break lands before it.
  const silentE = w.endsWith('ed') && 'td'.indexOf(w[n - 3]) === -1 ? n - 2 : -1;
  let prevEnd = -1;
  let i = 0;
  while (i < n) {
    if (i === silentE || !isVowelAt(w, i)) { i++; continue; }
    let j = i;
    while (j < n && j !== silentE && isVowelAt(w, j)) j++;
    if (prevEnd >= 0 && i > prevEnd) {
      const cluster = w.slice(prevEnd, i);
      let onset = 1;
      if (cluster.length === 2 && ONSETS.has(cluster)) onset = 2;
      else if (cluster.length >= 3 && ONSETS.has(cluster.slice(-2))) onset = 2;
      pts.push(i - onset);
    }
    prevEnd = j;
    i = j;
  }
  return keepValid(pts, n, 3);
}

function fallbackPoints(w, map) {
  if (!fallbackCache.has(w)) {
    fallbackCache.set(w, stemPoints(w, map) || (w.length >= 7 ? syllablePoints(w) : []));
  }
  return fallbackCache.get(w);
}

// Where a word may break, as a printed Bible would: the dictionary's points
// first, then the stem's, then a syllable split for long words it doesn't know.
// Anything else stays whole. At least 2 letters stay before the hyphen and 3
// move after it.
// Joined words break where they join ("there-of", never "the-reof").
const JOINED = /^(there|where|here)(?=(?:of|in|to|on|at|by|with|fore|unto|upon|into|from|after|about)$|(?:with|fore|unto|upon|into|from|after|about)[a-z]+$)/;

// No piece between two breaks may be a single letter or lack a vowel
// ("under-s-tand" becomes "under-stand").
function dropFragments(w, pts) {
  const kept = [];
  let from = 0;
  for (const p of pts) {
    const piece = w.slice(from, p);
    if (piece.length < 2 || !/[aeiouy]/.test(piece)) continue;
    kept.push(p);
    from = p;
  }
  return kept;
}

function wordPoints(w, map) {
  const joined = w.match(JOINED);
  const own = ownPoints(map, w);
  let pts;
  if (joined) pts = keepValid([joined[1].length], w.length, 2);
  else pts = own && own.length ? keepValid(own, w.length, 2) : fallbackPoints(w, map);
  pts = dropFragments(w, pts);
  return pts.length ? pts : null;
}

function hyphenateText(text, map) {
  return text.replace(/[A-Za-z]+/g, (word) => {
    const pts = wordPoints(word.toLowerCase(), map);
    if (!pts) return word;
    let out = '';
    let k = 0;
    for (let c = 0; c < word.length; c++) {
      out += word[c];
      if (k < pts.length && pts[k] === c + 1) { out += SHY; k++; }
    }
    return out;
  });
}

// Manual text-selection copy is the one path where soft hyphens could reach
// the clipboard. Rewrite the clipboard with the hyphens stripped whenever the
// selection contains one (other copies are left to the browser's default).
let copySanitizerInstalled = false;
export function installShyCopySanitizer() {
  if (copySanitizerInstalled || typeof document === 'undefined') return;
  copySanitizerInstalled = true;
  document.addEventListener('copy', (e) => {
    try {
      const text = window.getSelection ? String(window.getSelection()) : '';
      if (!text || text.indexOf(SHY) === -1) return;
      const clean = text.split(SHY).join('');
      const esc = clean
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/\n/g, '<br>');
      e.clipboardData.setData('text/plain', clean);
      e.clipboardData.setData('text/html', `<span>${esc}</span>`);
      e.preventDefault();
    } catch {}
  }, true);
}