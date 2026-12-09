// Hands the Apple Watch, Apple TV and Vision Pro apps the pronunciation tables
// their device voice speaks from.
//
// The tables live in the app (base44/shared), the same ones the recorded
// library is built from, so the native apps read them from here at build time
// instead of keeping a copy that goes stale. The build workflows write the
// response to ios/Watch/KJBWatch/bible/pronunciation.json, which all three apps
// bundle; scripts/build-pronunciation-bundle.py does the same on a Mac.
//
// No auth: it is a fixed table of pronunciations, no user data and nothing
// writable.

import { nativePronunciationTables } from '../../shared/nativePronunciation.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export default async function (req: Request) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    const tables = nativePronunciationTables();
    return Response.json(tables, {
      headers: { ...CORS, 'Cache-Control': 'public, max-age=300' },
    });
  } catch (error) {
    console.error('[pronunciationBundle]', (error as Error)?.message);
    return Response.json({ error: (error as Error)?.message }, { status: 500, headers: CORS });
  }
}