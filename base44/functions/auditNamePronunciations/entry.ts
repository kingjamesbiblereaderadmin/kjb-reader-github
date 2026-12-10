import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { bibleNameInventory } from '../../shared/bibleNameAudit.ts';
import { auditWiktionaryNames } from '../../shared/wiktionaryNameAudit.ts';
import { auditSpeechInputs } from '../../shared/auditSpeechInputs.ts';
import { audioReleasePreflight } from '../../shared/audioReleasePreflight.ts';

// No synthesis, entity writes, deletion, job dispatch or Core integrations.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(error => error.status === 401 ? null : Promise.reject(error));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    const mode = body.mode || 'inventory';
    if (!['inventory', 'wiktionary', 'speech', 'release'].includes(mode)) return Response.json({ error: 'Invalid audit mode' }, { status: 400 });
    if (mode === 'release') return Response.json(await audioReleasePreflight(base44.asServiceRole));
    if (mode === 'speech') {
      const refs = body.sampleRefs || [];
      if (!Array.isArray(refs) || refs.length > 20 || refs.some(ref => typeof ref !== 'string' || ref.length > 40)) return Response.json({ error: 'Invalid sample references' }, { status: 400 });
      return Response.json(await auditSpeechInputs(refs));
    }
    const offset = Number(body.offset ?? 0);
    const limit = Number(body.limit ?? 50);
    if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > (mode === 'wiktionary' ? 50 : 500)) return Response.json({ error: 'Invalid audit page' }, { status: 400 });
    const data = await bibleNameInventory();
    if (data.books !== 66 || data.chapters !== 1189 || data.verses !== 31102) return Response.json({ error: 'Source coverage incomplete', books: data.books, chapters: data.chapters, verses: data.verses }, { status: 409 });
    const rows = (body.knownOnly === true ? data.rows.filter(row => row.knownName) : data.rows)
      .filter(row => !body.sourceKind || row.sourceKind === body.sourceKind);
    const sources = {};
    for (const row of rows) sources[row.sourceKind] = (sources[row.sourceKind] || 0) + 1;
    const page = rows.slice(offset, offset + limit);
    const items = mode === 'wiktionary' ? await auditWiktionaryNames(page) : page;
    return Response.json({ checkedAt: new Date().toISOString(), mode, books: data.books, chapters: data.chapters, verses: data.verses, notes: data.notes,
      total: rows.length, knownNames: rows.filter(row => row.knownName).length, additionalCandidates: rows.filter(row => row.candidateOnly).length, sources,
      bypassedDictionaryNames: rows.filter(row => row.knownName && row.sourceKind === 'wiktionary' && row.ipa && !row.dictionaryReachesEngine).map(row => ({ name: row.spelling, spoken: row.spoken })),
      pronunciationVerified: false, note: 'Capitalized candidates are not all proper names. Dictionary coverage and pipeline checks do not verify recorded audio. Listening review remains required.',
      recordingStarted: false, items, nextOffset: offset + page.length, hasMore: offset + page.length < rows.length });
  } catch (error) {
    return Response.json({ error: error.message }, { status: error.status === 429 ? 429 : 500, headers: error.status === 429 ? { 'Retry-After': '60' } : {} });
  }
}