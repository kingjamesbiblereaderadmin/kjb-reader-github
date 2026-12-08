// Every voiced verse, grouped by book, in one response.
//
// The web/PWA downloads a whole book for offline listening. Asking ttsVerse for
// each verse one at a time to discover its URL would mean 1,533 calls and the
// same number of cache misses on a fresh device, so the client needs one list:
// { books: { GEN: { "1:1": "<mp3 url>", ... } } }. That is roughly 3 MB of JSON
// for the whole Bible, served from module memory for an hour. A device keeps it
// until the library changes, asking ?version=1 (a few bytes) instead of
// re-downloading the list on a timer.
//
// Read-only and unauthenticated on purpose: the reader plays without an
// account, and the only thing this returns is public clip URLs.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';

const PAGE = 500;
const MAX_PAGES = 200; // 100,000 rows: far past the 31,102 verse clips
const CACHE_MS = 60 * 60 * 1000;
const INDEX_REVISION = 'wiktionary-stanzas-1';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const OK_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'public, max-age=3600',
  ...CORS_HEADERS,
};

// One build serves every reader for an hour. The clip library only grows, so a
// stale hour is never a problem: a verse missing from the list is simply fetched
// the normal way, exactly as before.
let cached: { at: number; body: string; version: string } | null = null;

const VERSION_HEADERS = { 'Cache-Control': 'public, max-age=60', ...CORS_HEADERS };

export default async function (req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'GET') {
    return Response.json({ error: 'method_not_allowed' }, { status: 405, headers: CORS_HEADERS });
  }

  const now = Date.now();

  // A device keeps the whole index until the library itself changes, so it
  // needs a cheap way to ask "has anything been recorded since my copy?".
  // This answers with the newest recording date only, and it reports the
  // version of the build currently being served, so a device re-downloads
  // once per rebuild instead of chasing the table between builds.
  if (new URL(req.url).searchParams.get('version') === '1') {
    if (cached && now - cached.at < CACHE_MS) {
      return Response.json({ version: cached.version }, { headers: VERSION_HEADERS });
    }
    try {
      const client = createClientFromRequest(req);
      const db = client.asServiceRole || client;
      const newest = await db.entities.TtsClip.filter({}, { sort: '-created_date', limit: 1 });
      const row = (Array.isArray(newest) ? newest : newest?.items || [])[0];
      return Response.json({ version: `${INDEX_REVISION}:${row?.created_date || ''}` }, { headers: VERSION_HEADERS });
    } catch (error) {
      return Response.json({ error: error?.message || 'version_failed' }, { status: 500, headers: CORS_HEADERS });
    }
  }

  if (cached && now - cached.at < CACHE_MS) {
    return new Response(cached.body, { status: 200, headers: OK_HEADERS });
  }

  try {
    const base44 = createClientFromRequest(req);
    // The clip table is admin-only to read and this endpoint is public, so it is
    // read with the service role and only the two public fields are returned.
    const db = base44.asServiceRole || base44;

    const books: Record<string, Record<string, string>> = {};
    const revisions: Record<string, number> = {};
    // Ties on the same revision are broken by age: a verse re-recorded under
    // the same key must win over an older row of it (including rows left by a
    // previous app instance), so the newest take is the one served.
    const recordedAt: Record<string, string> = {};
    // The chapter's printed notes (Psalm superscriptions, epistle
    // subscriptions, the Hebrew stanza names, book title pages and the two
    // closing lines) carry a word where a verse carries a number, so they are
    // listed separately: the apps bundle them from here.
    const notes: Record<string, string> = {};
    const noteRevisions: Record<string, number> = {};
    const noteRecordedAt: Record<string, string> = {};
    let cursor: string | null = null;
    // The newest recording in the build is the build's version: it is what a
    // device compares its own copy against.
    let newest = '';

    for (let page = 0; page < MAX_PAGES; page += 1) {
      const res = await db.entities.TtsClip.filter(
        {},
        cursor ? { limit: PAGE, cursor } : { limit: PAGE },
      );
      const items = Array.isArray(res) ? res : res?.items || [];

      for (const row of items) {
        const ref = String(row?.ref || '').trim();
        const url = String(row?.url || '').trim();
        if (!ref || !url) continue;
        const cut = ref.indexOf(':');
        if (cut < 1) continue;
        // Jude's clips are recorded under JUD while the app asks for them as
        // JDE (its own book code), so both names must reach the same clips.
        const book = ref.slice(0, cut) === 'JUD' ? 'JDE' : ref.slice(0, cut);
        let key = ref.slice(cut + 1);
        if (!key) continue;
        // Prefer the newest pronunciation revision regardless of row order.
        // A plain (:pN) take is always newer than any :hN take.
        const suffix = key.match(/:([hp])(\d+)$/);
        const revision = suffix ? (suffix[1] === 'p' ? 1000 : 0) + Number(suffix[2]) : 0;
        if (suffix) key = key.slice(0, -suffix[0].length);
        const revisionKey = `${book}:${key}`;
        const bucket = books[book] || (books[book] = {});
        const at = String(row?.created_date || '');
        if (at > newest) newest = at;
        const newer = revision > (revisions[revisionKey] || 0)
          || (revision === (revisions[revisionKey] || 0) && at > (recordedAt[revisionKey] || ''));
        if (!bucket[key] || newer) {
          bucket[key] = url;
          revisions[revisionKey] = revision;
          recordedAt[revisionKey] = at;
        }

        // Notes keep their own label as the key ("PSA:3:sub", "PSA:119:h1",
        // "GEN:0:title", "MAL:4:end"), never a verse number, so they can never
        // collide with a verse above.
        const parts = ref.split(':');
        const label = parts.length > 2 ? parts[2] : '';
        if (label && /^(?:sub|col|end|title|book-full|chapter(?:-c2)?|h\d+)$/.test(label)) {
          const noteKey = `${book}:${parts[1]}:${label}`;
          const noteRevision = parts.length > 3 ? Number((parts[3].match(/^h(\d+)$/) || [])[1] || 0) : 0;
          const noteAt = String(row?.created_date || '');
          if (!notes[noteKey] || noteRevision > (noteRevisions[noteKey] || 0)
              || (noteRevision === (noteRevisions[noteKey] || 0) && noteAt > (noteRecordedAt[noteKey] || ''))) {
            noteRecordedAt[noteKey] = noteAt;
            notes[noteKey] = url;
            noteRevisions[noteKey] = noteRevision;
          }
        }
      }

      const next = Array.isArray(res) ? null : res?.next_cursor;
      if (!next || !items.length) break;
      cursor = next;
    }

    let count = 0;
    for (const bucket of Object.values(books)) count += Object.keys(bucket).length;

    const version = `${INDEX_REVISION}:${newest}`;
    const body = JSON.stringify({
      generatedAt: new Date().toISOString(),
      revision: INDEX_REVISION,
      version,
      count,
      books,
      notes,
    });
    cached = { at: now, body, version };
    return new Response(body, { status: 200, headers: OK_HEADERS });
  } catch (error) {
    return Response.json({ error: error?.message || 'index_failed' }, { status: 500, headers: CORS_HEADERS });
  }
}