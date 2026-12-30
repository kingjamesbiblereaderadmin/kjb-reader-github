import {auditStage} from './auditTrialRequest.js';
import {buildWordClock} from './wordClock.js';
import {printedText} from './wordAudit.js';
import {AuditBatchPaused} from './auditMediaQueue.js';

export const HAST_ONCE={word:'hast',mode:'ipa',value:'hæst'};
const keyFor=group=>group.ref+'|'+group.targets.map(v=>v.occurrence).join(',');
function validate(data,group){
  if(!data?.audio||(!data.token&&!data.pendingToken))throw new Error(data?.error||'No signed audio trial returned.');
  const wanted=group.targets.map(v=>v.occurrence).sort((a,b)=>a-b);
  const got=(data.corrections||[]).filter(c=>c.word==='hast'&&c.reading==='hæst').map(c=>c.occurrence).sort((a,b)=>a-b);
  if(JSON.stringify(wanted)!==JSON.stringify(got)||data.corrections.length!==wanted.length)throw new Error('The returned trial does not contain the exact requested hast occurrences.');
  return data;
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const statusCode=e=>e?.response?.status||e?.status;
const message=e=>e?.response?.data?.error||e?.message||String(e);
const unmappable=e=>/cannot be mapped safely|word timestamps could not be matched reliably|recognised words do not match the printed text|could not establish every word boundary/i.test(message(e));

// One finite, explicitly authorized batch. Each verse uses the existing
// signed synthesis/measurement/publication endpoint; no other word is edited.
// Persist the paid take BEFORE measuring, and the publication receipt BEFORE
// updating audit marks, so resuming never needlessly buys a second take.
export async function runHastOnce({plan,invoke,store,record,onProgress=()=>{},shouldPause=()=>false,delay=wait,timeout=60000,schedule=null}){
  const call=async(payload,label)=>{const reply=await (schedule?schedule(()=>invoke(payload),payload,label):auditStage(()=>invoke(payload),label,timeout));const data=reply?.data??reply;if(data?.error)throw new Error(data.error);return data;};
  let done=plan.done,recordings=0;
  const notes=await store.loadNotes()||[];
  const completed=new Set(await store.loadCompleted?.()||[]);
  const skipped=()=>notes.filter(n=>plan.remaining.some(g=>g.ref===n.ref));
  const report=progress=>onProgress({...progress,notes:skipped()});
  const finish=paused=>({done,recordings,paused,notes:skipped()});
  for(const group of plan.remaining){
    if(shouldPause())return finish(true);
    const unit=group.targets[0],corrections=group.targets.map(v=>({word:'hast',occurrence:v.occurrence,ipa:'hæst'}));
    const request={ref:group.ref,text:unit.text,corrections},key=keyFor(group);
    let saved=await store.load();
    if(completed.has(group.ref)){if(saved?.ref===group.ref)await store.clear();done+=group.targets.length;continue;}
    if(notes.some(n=>n.ref===group.ref)){if(saved?.ref===group.ref&&!saved.published)await store.clear();continue;}
    if(saved&&saved.key!==key)throw new Error('A retained hast trial belongs to '+saved.ref+'. Finish or explicitly discard it before continuing.');
    try{
    report({done,total:plan.total,ref:group.ref,phase:'Generating Ryan Dragon HD'});
    if(!saved){
      // A lost response may have incurred a charge. Never auto-retry synthesis.
      const trial=validate(await call({...request,action:'synthesize'},'Azure synthesis'),group);
      saved={key,ref:group.ref,trial};
      await store.save(saved);
    }
    if(!saved.published){
      let trial=validate(saved.trial,group);
      if(!trial.token){
        report({done,total:plan.total,ref:group.ref,phase:'Measuring word timestamps'});
        for(let attempt=0;attempt<3;attempt++){
          if(shouldPause())return finish(true);
          try{
            const measured=validate(await call({...request,action:'measure',audio:trial.audio,token:trial.pendingToken,parent:trial.parent},'Timestamp measurement'),group);
            if(measured.audio!==trial.audio||measured.parent!==trial.parent)throw new Error('Measurement returned a different take.');
            trial=measured;saved={...saved,trial};await store.save(saved);
            if(trial.token)break;
            if(attempt===2)throw new Error(trial.timingError||'Word timestamps still pending.');
          }catch(e){
            if(attempt===2||statusCode(e)===409||!/429|limit|throttl|timing|timestamp/i.test(message(e)))throw e;
          }
          await delay(15000*(attempt+1));
        }
      }
      if(!trial.token||!buildWordClock(printedText(unit.text),trial.timing))throw new Error('Word timestamps could not be matched reliably at '+group.ref+'. No audio was published.');
      if(shouldPause())return finish(true);
      report({done,total:plan.total,ref:group.ref,phase:'Publishing checked recording'});
      const published=await call({...request,action:'apply',audio:trial.audio,timing:trial.timing,token:trial.token,parent:trial.parent},'Publication');
      if(published.ref!==group.ref||!published.url||group.targets.some(v=>published.overrides?.['hast#'+v.occurrence]!=='hæst'))throw new Error('The reader did not confirm every requested correction.');
      saved={...saved,published};await store.save(saved);
    }
    const decisions=group.targets.map(v=>({word:'hast',action:'occurrence',payload:{verse:{ref:v.ref,book:v.book,chapter:v.chapter,verse:v.verse,occurrence:v.occurrence},result:'fix',ipa:'hæst'}}));
    if(!await record(decisions,saved.published))throw new Error('Audio was published but the audit marks could not be saved. Resume to retry saving the marks.');
    completed.add(group.ref);await store.saveCompleted?.([...completed]);
    await store.clear();
    done+=group.targets.length;recordings++;
    report({done,total:plan.total,ref:group.ref,phase:'Saved'});
    await delay(1200);
    }catch(error){
      if(error instanceof AuditBatchPaused)return finish(true);
      // Only known word-mapping failures are skipped. Authentication, quota,
      // stale parent, publication and persistence failures still stop safely.
      const conflict=statusCode(error)===409;
      if((!unmappable(error)&&!conflict)||saved?.published)throw error;
      notes.push({ref:group.ref,label:unit.label||group.ref,occurrences:group.targets.map(v=>v.occurrence),reason:conflict?'A newer manual recording was saved; review this occurrence again. '+message(error):message(error),kind:conflict?'conflict':'mapping'});
      await store.saveNotes(notes);
      if(saved)await store.clear();
      report({done,total:plan.total,ref:group.ref,phase:conflict?'Marked for later · manual revision changed':'Marked for later · mapping failed'});
      await delay(1200);
    }
  }
  return finish(false);
}

// Separate IndexedDB slot: large MP3s must not displace the review outbox.
export function hastTrialStore(owner){
  const db=()=>new Promise((resolve,reject)=>{const req=indexedDB.open('kjb-hast-once',1);req.onupgradeneeded=()=>req.result.createObjectStore('trial');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  const op=async(mode,action)=>{const conn=await db();try{return await new Promise((resolve,reject)=>{const tx=conn.transaction('trial',mode),req=action(tx.objectStore('trial'));tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Trial storage aborted'));});}finally{conn.close();}};
  return {load:()=>op('readonly',s=>s.get(owner)),save:value=>op('readwrite',s=>s.put(value,owner)),clear:()=>op('readwrite',s=>s.delete(owner)),loadNotes:()=>op('readonly',s=>s.get(owner+':unmapped')),saveNotes:value=>op('readwrite',s=>s.put(value,owner+':unmapped')),loadCompleted:()=>op('readonly',s=>s.get(owner+':completed')),saveCompleted:value=>op('readwrite',s=>s.put(value,owner+':completed'))};
}
