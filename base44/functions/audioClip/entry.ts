// One recording, looked up by its reference.
//
// The player reads the whole library index (audioIndex) to find a clip's URL,
// and that index is built and cached for an hour. A clip recorded a minute ago
// — a book title, a chapter number, a corrected verse — is therefore missing
// from the list a device holds, and the reading either skipped it or sat on
// "Connecting" until the list was rebuilt.
//
// This answers the same question for a single reference, straight from the clip
// table, so a new recording plays the moment it exists. Read-only and
// unauthenticated on purpose, exactly like audioIndex: the only thing it returns
// is a public clip URL.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

// Never cached: the whole point is to see a recording made seconds ago.
const OK_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS };

// "MAT:0:book-full", "MAT:1:chapter", "JHN:3:16", "PSA:119:h1"
const REF = /^[A-Z0-9]{2,4}:\d{1,3}:[A-Za-z0-9-]{1,24}$/;

export default async function (req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'GET') {
    return Response.json({ error: 'method_not_allowed' }, { status: 405, headers: CORS_HEADERS });
  }

  const params = new URL(req.url).searchParams;
  const ref = params.get('ref') || '';
  const audit = params.get('audit') === '1';
  if (!audit && !REF.test(ref)) return Response.json({ error: 'bad_ref' }, { status: 400, headers: CORS_HEADERS });

  try {
    const base44 = createClientFromRequest(req);
    // The clip table is admin-only to read and this endpoint is public, so it is
    // read with the service role and only the public URL is returned.
    const db = base44.asServiceRole || base44;
    if (audit) {
      const clips = {};
      let cursor = null;
      for (let page = 0; page < 100; page++) {
        const res = await db.entities.TtsClip.filter({ref:{$regex:'^[A-Z0-9]{3}:\\d+:\\d+:p999999$'}}, {sort:'-created_date',limit:500,...(cursor ? {cursor} : {})});
        const items = Array.isArray(res) ? res : res?.items || [];
        for (const row of items) {
          const key = String(row.ref).replace(/:p999999$/, '').replace(/^JUD:/,'JDE:');
          if (!clips[key] && /^https:\/\//.test(row.url || '')) clips[key] = row.url;
        }
        cursor = res?.next_cursor;
        if (!cursor || !items.length) break;
      }
      return Response.json({clips},{headers:OK_HEADERS});
    }
    // Jude's clips are recorded under JUD while the app asks for them as JDE
    // (its own book code), the same mapping the full index applies. Without it
    // this one book had no single-clip answer at all.
    const alternate = ref.startsWith('JDE:') ? `JUD:${ref.slice(4)}`
      : ref.startsWith('JUD:') ? `JDE:${ref.slice(4)}` : '';
    const rowsFor = async (value: string) => {
      const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // A re-voice is filed under the same reference with a revision suffix
      // ("JHN:3:16:p11"), so those rows are matched too and the newest reading
      // wins, exactly as the full index picks it.
      const page = await db.entities.TtsClip.filter(
        { ref: { $regex: `^${escaped}(:[ph]\\d+)?$` } },
        { sort: '-created_date', limit: 20 },
      );
      return (Array.isArray(page) ? page : page?.items || []).filter((row: any) => row?.url);
    };
    let rows = await rowsFor(ref);
    if (alternate) rows = [...rows, ...await rowsFor(alternate)];

    let best: any = null;
    let bestScore = -1;
    for (const row of rows) {
      const suffix = String(row.ref || '').match(/:([ph])(\d+)$/);
      const score = suffix ? (suffix[1] === 'p' ? 1000 : 0) + Number(suffix[2]) : 0;
      const at = String(row.created_date || '');
      if (!best || score > bestScore || (score === bestScore && at > best.at)) {
        best = { url: row.url, at, ref: row.ref };
        bestScore = score;
      }
    }

    if (!best) return Response.json({ url: null }, { status: 404, headers: OK_HEADERS });
    return Response.json({ url: best.url, ref: best.ref }, { headers: OK_HEADERS });
  } catch (error: any) {
    return Response.json({ error: error?.message || 'lookup_failed' }, { status: 500, headers: CORS_HEADERS });
  }
}