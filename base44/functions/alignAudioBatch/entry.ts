import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { secrets } from 'base44:runtime';
import { measureRecordedWords } from '../../shared/recordedWordTiming.ts';
import { recordingTimingQuery, timingReference } from '../../shared/timingScope.ts';

// The GitHub Actions schedule carries a token of its own, so timing can be
// measured from the repository without an admin session and without copying
// an admin's credentials into it.
function hasBulkToken(req) {
  const given = req.headers.get('x-kjb-bulk-token') || '';
  if (!given) return false;
  return [Deno.env.get('TTS_BULK_TOKEN'), Deno.env.get('KJB_CRON_TOKEN'), Deno.env.get('GITHUB_CRON_TOKEN')]
    .filter(Boolean)
    .some((token) => token === given);
}

// A clip whose file is gone from the release answers 404 for ever, so it can
// never be measured: the verse has no audio at all. Asking a second time
// separates a genuinely missing file from a momentary hiccup, and only a
// confirmed 404 lets the row go.
async function goneForGood(url: string) {
  try {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const again = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(12000) });
    return again.status === 404;
  } catch {
    return false;
  }
}

// Audit corrections use the HD voice and their own revision suffix. They must
// never enter the old Ryan bulk queue or wait for its pronunciation gate.
const auditVoice = 'en-GB-Ryan:DragonHDLatestNeural';
const auditScope = {voice:auditVoice,ref:{$regex:':p999999$'}};
const items = page=>Array.isArray(page)?page:(page.items||[]);
async function alignAuditRows(db,rows,key) {
  if (!rows.length) return {aligned:0,reused:0,remaining:0,failures:[]};
  let aligned=0,reused=0;
  const failures=[];
  for(let i=0;i<rows.length;i+=5){
    await Promise.all(rows.slice(i,i+5).map(async row=>{
      try {
        const ref=timingReference(row.ref);
        const timing=items(await db.entities.AudioTiming.filter({audio_url:row.url,voice:row.voice},{limit:10}))
          .find(t=>t.ref===ref&&t.audio_hash&&Number.isFinite(t.duration)&&t.duration>0&&Array.isArray(t.words)&&t.words.length&&t.words.every(w=>Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.start>=0&&w.end>=w.start));
        if(timing){
          if(row.timing_version!==1)await db.entities.TtsClip.update(row.id,{timing_version:1,timing_error:''});
          reused++;
          return;
        }
        const measured=await measureRecordedWords(row,key);
        await db.entities.AudioTiming.create(measured);
        await db.entities.TtsClip.update(row.id,{timing_version:1,timing_error:''});
        aligned++;
      }catch(error){
        // Never delete a manually approved recording, overwrite its IPA, or
        // ask Azure to synthesise audio. Keep any existing timestamps intact.
        failures.push({ref:row.ref,error:String(error.message).slice(0,300)});
      }
    }));
  }
  return {aligned,reused,remaining:failures.length,failures};
}

// Admin-only backfill over the EXISTING recordings. Never accepts caller audio.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    if (!hasBulkToken(req)) {
      const user = await base44.auth.me().catch((e) => e.status === 401 ? null : Promise.reject(e));
      if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
    const body = await req.json().catch(() => ({}));
    const key = secrets.get('Azure');
    if (!key) return Response.json({ error: 'Speech key is not configured' }, { status: 503 });
    if (body.chapterKey && !/^[1-3A-Z]{3}:\d{1,3}$/.test(body.chapterKey)) return Response.json({ error: 'Invalid chapter' }, { status: 400 });
    const db = base44.asServiceRole;
    // Explicit audit-date repairs are restricted to one Singapore calendar
    // day. Exact existing timings are reused; only missing ones are measured.
    if(body.auditDay!==undefined){
      if(typeof body.auditDay!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.auditDay))return Response.json({error:'Invalid audit day'},{status:400});
      const start=new Date(body.auditDay+'T00:00:00+08:00');
      if(!Number.isFinite(start.getTime()))return Response.json({error:'Invalid audit day'},{status:400});
      const end=new Date(start.getTime()+86400000);
      const scope={...auditScope,created_date:{$gte:start.toISOString(),$lt:end.toISOString()}};
      const count=await db.entities.TtsClip.count(scope);
      if(count>100)return Response.json({error:'Audit day exceeds safe batch limit of 100 recordings',count},{status:400});
      const records=items(await db.entities.TtsClip.filter(scope,{sort:'created_date',limit:100}));
      if(records.length!==count)return Response.json({error:'Audit day changed during listing, retry the backfill',count},{status:409});
      return Response.json({auditDay:body.auditDay,count,...await alignAuditRows(db,records,key)});
    }
    // The creation workflow receives the exact clip ID. Include old HD
    // takes with timing_version=0 (as well as new takes already timed).
    if(body.clipId){
      const auditRows=items(await db.entities.TtsClip.filter({...auditScope,id:String(body.clipId)},{limit:1}));
      if(auditRows.length)return Response.json(await alignAuditRows(db,auditRows,key));
    }

    // The backfill waits only for the plain library to be complete: measuring a
    // verse before it is voiced would be work redone on the take that replaces
    // it, and it competes for the same run window. It used to wait for the
    // correction passes as well, but a corrected take is filed as a row of its
    // own (a verse re-voiced under :p5), so nothing measured on the plain take
    // is thrown away by it: the corrected rows simply arrive afterwards and are
    // measured on the run after they are voiced. Waiting for that walk to reach
    // the last book instead held thousands of recordings unmeasured for hours
    // while this queue stood still. A single clip passed by id is unaffected:
    // that is the alignment of one recording just made.
    if (body.backfill === true) {
      // The corrected takes are still being voiced. Measuring word timing on the
      // takes that pass is about to replace spends the run window the corrections
      // need, so this queue stands aside until the walk reports it is done.
      const nameRows = await db.entities.TtsStat.filter({ key: 'names_remaining' }, { limit: 1 });
      const namesLeft = Number((nameRows.items || nameRows)[0]?.verses) || 0;
      if (namesLeft > 0) {
        const unmeasured = await db.entities.TtsClip.count({
          ...recordingTimingQuery(''),
          $or: [{ timing_version: { $exists: false } }, { timing_version: null }, { timing_version: -1 }],
        });
        return Response.json({
          aligned: 0,
          reused: 0,
          remaining: unmeasured,
          needsReview: 0,
          complete: false,
          deferred: false,
          waitingForCorrections: namesLeft,
        });
      }
      const voiced = await db.entities.TtsClip.count({ voice: 'en-GB-RyanNeural', ref: { $regex: ':p3$' } });
      if (voiced < 31102) {
        const pending = await db.entities.TtsClip.count({
          ...recordingTimingQuery(''),
          $or: [{ timing_version: { $exists: false } }, { timing_version: null }, { timing_version: -1 }],
        });
        return Response.json({
          aligned: 0,
          reused: 0,
          remaining: pending,
          needsReview: 0,
          complete: false,
          deferred: false,
          waitingForRecordings: Math.max(0, 31102 - voiced),
        });
      }
    }
    // Include verses, announcements, titles, Hebrew names and printed notes.
    // Inline clips are allowed, but never used as database query values.
    const query = recordingTimingQuery(body.chapterKey || '');
    if (body.clipId) query.id = String(body.clipId);
    // Newer recordings can explicitly store null rather than omit this field.
    // Both mean unaligned; checking only $exists silently skipped those verses.
    // A row whose alignment failed is parked at -1 ("needs review"). Those rows
    // are retried too: a failure is usually a transient download or a storage
    // host the allowlist has since learned, not a recording that can never be
    // measured. Without this, a single early failure left a clip with no word
    // timings forever, and the reader washed the whole verse instead.
    const pendingQuery = { ...query, $or: [{ timing_version: { $exists: false } }, { timing_version: null }, { timing_version: -1 }] };
    // A backfill run works through the queue until its deadline, so the pass
    // count only has to be high enough not to cap it (50 × 36 = 1,800 rows).
    const passes = body.backfill === true ? 50 : 1;
    // The cycle fires every five minutes, so a run may use nearly all of it
    // without ever overlapping the next one (an overlap would measure the same
    // recordings twice and pay for them twice).
    const deadline = Date.now() + 235000;
    if (body.statusOnly === true) {
      const [remaining, needsReview] = await Promise.all([
        db.entities.TtsClip.count(pendingQuery),
        db.entities.TtsClip.count({ ...query, timing_version: -1 }),
      ]);
      return Response.json({ aligned: 0, remaining, needsReview, complete: remaining === 0 && needsReview === 0 });
    }
    const failures = [];
    let aligned = 0, reused = 0, more = false, deferred = false, removedDead = 0;
    for (let pass = 0; pass < passes && Date.now() < deadline; pass += 1) {
      const page = await db.entities.TtsClip.filter(pendingQuery, { sort: 'created_date', limit: 36 });
      const rows = page.items || page;
      if (!rows.length) { more = false; break; }
      const urls = rows.map((r) => r.url).filter((url) => /^https?:\/\//.test(url));
      const existing = urls.length ? await db.entities.AudioTiming.filter({ audio_url: { $in: urls } }, { limit: 500 }) : [];
      const byUrl = new Map((existing.items || existing).map((r) => [`${r.voice}|${r.audio_url}`, r]));
      // Sixteen at a time keeps the worker's outbound connections comfortable
      // while clearing the timing queue several times faster. Persist every wave.
      for (let at = 0; at < rows.length && Date.now() < deadline; at += 16) {
        const records = [], updates = [], removals = [];
        let busy = 0;
        const group = await Promise.all(rows.slice(at, at + 16).map(async (row) => {
          const saved = byUrl.get(`${row.voice}|${row.url}`);
          if (saved) {
            reused += 1;
            const ref = timingReference(row.ref);
            const record = saved.ref === ref ? null : {
              ref, chapter_key: ref.split(':').slice(0, 2).join(':'), voice: saved.voice,
              audio_hash: saved.audio_hash, audio_url: saved.audio_url, duration: saved.duration, words: saved.words,
            };
            return { record, update: { id: row.id, timing_version: 1, timing_error: '' } };
          }
          for (let attempt = 0; ; attempt += 1) {
            try {
              return { record: await measureRecordedWords(row, key), update: { id: row.id, timing_version: 1, timing_error: '' } };
            } catch (error) {
              if (error.status === 429 || error.status >= 500 || error.name === 'TimeoutError' || error.name === 'AbortError') {
                if (attempt === 0) { await new Promise((resolve) => setTimeout(resolve, 1200)); continue; }
                busy += 1;
                return {};
              }
              const message = String(error.message);
              // The file is not on the release: the row points at nothing, so
              // the verse stays silent for ever and every pass of every run
              // re-tries it. Removing the row puts the verse back in the
              // recording queue, where it is voiced again and filed properly.
              if (/Recording download: 404/.test(message) && await goneForGood(row.url)) {
                return { remove: row.id, failure: { ref: row.ref, error: 'Recording missing, queued to be voiced again' } };
              }
              return { update: { id: row.id, timing_version: -1, timing_error: message.slice(0, 300) }, failure: { ref: row.ref, error: message } };
            }
          }
        }));
        if (busy >= 3) deferred = true;
        group.forEach((item) => { if (item.record) records.push(item.record); if (item.update) updates.push(item.update); if (item.remove) removals.push(item.remove); if (item.failure) failures.push(item.failure); });
        // Persist each small group immediately. A later timeout cannot make
        // already-paid timing work disappear and get charged again next run.
        if (records.length) await db.entities.AudioTiming.bulkCreate(records);
        if (updates.length) await db.entities.TtsClip.bulkUpdate(updates);
        if (removals.length) {
          await db.entities.TtsClip.deleteMany({ id: { $in: removals } });
          removedDead += removals.length;
        }
        aligned += records.length;
        records.forEach((r) => byUrl.set(`${r.voice}|${r.audio_url}`, r));
        if (deferred) break;
      }
      more = Boolean(page.has_more) || Date.now() >= deadline || deferred;
      if (!more || deferred) break;
    }
    const [remaining, needsReview] = await Promise.all([
      db.entities.TtsClip.count(pendingQuery),
      db.entities.TtsClip.count({ ...query, timing_version: -1 }),
    ]);
    return Response.json({ aligned, reused, removedDead, failures, remaining, needsReview, more: remaining > 0, deferred, complete: remaining === 0 && needsReview === 0 });
  } catch (error) {
    console.error('[alignAudioBatch]', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}