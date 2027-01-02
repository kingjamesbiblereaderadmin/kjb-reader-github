import {createClientFromRequest} from 'npm:@base44/sdk@0.8.77';
import {githubStoreReady,storeOnGithub} from '../../shared/rpGithubStore.ts';
import {runAuthorizedAuditTrial} from '../../shared/auditTrialEngine.ts';
import plan from '../../shared/groupedRpBatch/index.ts';
import {BOOK_CODES} from '../../shared/bibleBookCodes.ts';
import {BOOK_ORDER} from '../../shared/biblePceData.ts';
import {buildWordClock} from '../../shared/groupedRpBatch/wordClock.js';
import {rpCorrections} from '../../shared/groupedRpBatch/corrections.js';
import {NO_STORAGE,REPEATED,isInterrupted,mayProceed,recoveryPatch} from '../../shared/groupedRpBatch/recovery.js';
const KEY='grouped-rp-20270101-v1', ACTOR='grouped-rp-batch-20270101', RECOVERY_VERSION='v16';
const rows=(x:any)=>Array.isArray(x)?x:x?.items||[];
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const clean=(s:string)=>s.replace(/[[\]]/g,'').replace(/([A-Za-z])[¶\uFFFD\u000F]/g,"$1'").replace(/(^|[\s(])[¶\uFFFD\u000F](?=[a-z])/g,'$1Æ').replace(/[¶\uFFFD\u000F]/g,' ').replace(/[\u2019\u2018\u02bc]/g,"'");
let inFlight=false;
export default async function(req: Request): Promise<Response> {
  const client=createClientFromRequest(req);
  const given=req.headers.get('x-kjb-bulk-token')||'';
  const expected=Deno.env.get('KJB_CRON_TOKEN')||Deno.env.get('GITHUB_CRON_TOKEN')||'';
  const admin=await client.auth.me().catch(()=>null);
  if(admin?.role!=='admin'&&!(given&&expected&&given===expected))return Response.json({error:'Forbidden'},{status:403});
  const db=client.asServiceRole, jobs=db.entities.GroupedRpBatchJob, results=db.entities.GroupedRpBatchResult;
  const body=await req.json().catch(()=>({}));
  let job=rows(await jobs.filter({key:KEY},{limit:1}))[0];
  const report=()=>({recovery_version:RECOVERY_VERSION,backtrack_cursor:job?.backtrack_cursor||0,backtrack_fixed:job?.backtrack_fixed||0,total:plan.length,cursor:job?.cursor||0,published:job?.published||0,skipped:job?.skipped||0,status:job?.status||'not_started',ref:job?.ref||'',reason:job?.reason||'',complete:job?.status==='complete'&&job?.skipped===0});
  // The Word Audit needs to know which reviewed words each published take
  // covers. The plan itself is far too large to hand a browser, so the audit
  // asks for just those targets in one read-only call.
  if(body.targets)return Response.json({targets:Object.fromEntries(plan.filter(item=>item.targets.some((t:any)=>!t.keep)).map(item=>[item.ref,item.targets.filter((t:any)=>!t.keep).map((t:any)=>({word:t.word,occurrence:t.occurrence,ipa:t.ipa||''}))]))});
  if(body.statusOnly)return Response.json(report());
  if(inFlight)return Response.json({...report(),busy:true});
  inFlight=true;
  try{
    if(!job)job=await jobs.create({key:KEY,cursor:0,published:0,skipped:0,status:'ready'});
    if(job.status==='blocked'&&!(body.reviewRef&&admin?.role==='admin')&&!mayProceed(job,body.resume)&&!(body.resume===true&&job.cursor===plan.length&&job.skipped>0&&job.reason?.startsWith('Outstanding recordings require')))return Response.json(report());
    if(job.lease&&Date.parse(job.lease)>Date.now())return Response.json({...report(),busy:true});
    const update=async(data:any)=>{await jobs.update(job.id,data);job={...job,...data};};
    // Conditional single-record claim: browser and scheduled workers cannot both acquire the same cursor.
    const lease=new Date(Date.now()+330000).toISOString();
    const claim=await jobs.updateMany({id:job.id,cursor:job.cursor,status:job.status,lease:job.lease===undefined?{$exists:false}:job.lease},{$set:{lease}});
    if(claim.updated!==1){job=rows(await jobs.filter({key:KEY},{limit:1}))[0];return Response.json({...report(),busy:true});}
    job={...job,lease};
    // A lost response may have charged Azure: queue that verse for review, move on,
    // and never synthesise it again here. The lease check above protects live work.
    if(isInterrupted(job)){
      const item=plan[job.cursor];
      if(!item){await update({status:'ready',reason:'',lease:''});return Response.json(report());}
      const prior=rows(await results.filter({key:KEY,ref:item.ref},{limit:1}))[0];
      if(!prior)await results.create({key:KEY,ref:item.ref,status:'review',reason:'[recovery-v3] Interrupted synthesis; no new recording was retained. Existing recording unchanged. Deferred until RP review.',trial_uri:job.pending||''});
      const patch=recoveryPatch(job,prior?.status||'review');
      const moved=await jobs.updateMany({id:job.id,cursor:job.cursor,lease},{$set:patch});
      if(moved.updated!==1)return Response.json({...report(),busy:true});
      job={...job,...patch};
      if(job.status==='blocked'){await update({lease:''});return Response.json(report());}
    }else if(job.status==='blocked'&&[NO_STORAGE,REPEATED].includes(job.reason)){
      await update({status:'ready',reason:'',lost_streak:0});
    }
    // Azure must not be charged for audio that cannot be saved, so prove that
    // GitHub storage is writable before the first synthesis of each run.
    let storageOk=false;
    const storageReady=async()=>{
      if(storageOk)return true;
      try{storageOk=await githubStoreReady(db);}
      catch(e){console.warn('GitHub storage check failed',String((e as Error).message).slice(0,180));}
      if(!storageOk)await update({status:'blocked',reason:NO_STORAGE,lease:''});
      return storageOk;
    };
    const deadline=Date.now()+180000;
    const invoke=async(payload:any)=>{const response=await runAuthorizedAuditTrial(new Request(req.url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}),client,ACTOR);return {status:response.status,data:await response.json()};};
    // Signed trials are kept as release assets. Never place a large MP3 in an entity field.
    const saveTrial=async(saved:any)=>storeOnGithub(db,'rp-trials','trial_'+saved.request.ref.replace(/:/g,'_')+'_'+crypto.randomUUID()+'.json',new TextEncoder().encode(JSON.stringify(saved)));
    const loadTrial=async(uri:string)=>{
      // Trials saved before the move to GitHub are still private Base44 files.
      let url=uri;
      if(!uri.startsWith('https://github.com/')){
        const link=await db.integrations.Core.CreateFileSignedUrl({file_uri:uri,expires_in:300});
        if(!link?.signed_url)throw new Error('Private trial storage returned no signed URL');
        url=link.signed_url;
      }
      const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
      if(!response.ok)throw new Error('Could not retrieve retained trial: '+response.status);
      return await response.json();
    };
    if(body.reviewRef&&admin?.role==='admin'){
      try{
        if(job.cursor!==plan.length)throw Error('Finish the forward batch first.');
        const item=plan.find((p:any)=>p.ref===body.reviewRef);
        const row=rows(await results.filter({key:KEY,ref:body.reviewRef,status:'review'},{limit:1}))[0];
        if(!item||!row?.trial_uri)throw Error('No retained trial for this reference.');
        const saved=await loadTrial(row.trial_uri), t=saved.trial;
        const corrections=rpCorrections(item.targets);
        const request={ref:item.ref,text:item.text,...(corrections.length?{corrections}:{regenerate:true})};
        if(saved.request.ref!==item.ref||saved.request.text!==item.text||JSON.stringify(saved.request.corrections||[])!==JSON.stringify(corrections))throw Error('Retained trial differs from current plan.');
        if(body.reviewAction==='load')return Response.json({ref:item.ref,text:clean(item.text),audio:t.audio,reason:row.reason});
        if(body.reviewAction!=='manual'||body.confirmed!==true)throw Error('Explicit listening confirmation required.');
        const aligned=await invoke({...request,action:'align-manual',audio:t.audio,token:t.pendingToken||t.alignmentToken||t.token,timing:t.timing,parent:t.parent,manualWords:body.words,manualDuration:body.duration,confirmed:true});
        if(aligned.status!==200||!aligned.data.token||!buildWordClock(clean(item.text),aligned.data.timing))throw Error(aligned.data.error||'Invalid alignment');
        const m=aligned.data;
        const applied=await invoke({...request,action:'apply',audio:m.audio,timing:m.timing,token:m.token,parent:m.parent});
        if(applied.status!==200||applied.data.ref!==item.ref||!applied.data.hash||!applied.data.url)throw Error(applied.data.error||'Publication failed');
        await results.update(row.id,{status:'published',reason:'Manually aligned and listening confirmed.',recording_hash:applied.data.hash,url:applied.data.url,trial_uri:''});
        await update({published:job.published+1,skipped:job.skipped-1,status:job.skipped===1?'complete':'blocked',reason:job.skipped===1?'':'Outstanding recordings require reference alignment or listening review; retained paid trials preserved.'});
        return Response.json(report());
      }finally{await update({lease:'',ref:''});}
    }
    let held:any=null;
    const keepTrial=async()=>{if(held&&!job.pending)await update({pending:await saveTrial(held)});};
    const finish=async(status:string,reason:string,hash='',url='')=>{
      const item=plan[job.cursor];
      if(status!=='published')await keepTrial();
      held=null;
      if(!rows(await results.filter({key:KEY,ref:item.ref},{limit:1})).length)await results.create({key:KEY,ref:item.ref,status,reason:reason.slice(0,1000),recording_hash:hash,url,trial_uri:status==='published'?'':(job.pending||'')});
      await update({backtrack_cursor:(job.backtrack_cursor||0)===job.cursor?job.cursor+1:job.backtrack_cursor||0,cursor:job.cursor+1,published:job.published+Number(status==='published'),skipped:job.skipped+Number(status!=='published'),status:'ready',pending:'',reason:'',ref:'',attempts:0,lost_streak:0});
    };
    // Reconcile the already processed prefix without moving the forward cursor.
    // Never interrupt a retained forward trial.
    if(!job.pending && job.status!=='synthesizing'){
      // Keep scan-only invocations short enough for the hosting request limit.
      const scanDeadline=Date.now()+12000;
      for(let n=0;n<4&&(job.backtrack_cursor||0)<job.cursor&&Date.now()<scanDeadline;n++){
        const index=job.backtrack_cursor||0, item=plan[index];
        const advance=async()=>update({backtrack_cursor:index+1,backtrack_pending:'',backtrack_state:'',ref:'',reason:''});
        const row=rows(await results.filter({key:KEY,ref:item.ref},{limit:1}))[0];
        if(!row||row.status!=='published'){await advance();continue;}
        const corrections=rpCorrections(item.targets);
        const history=rows(await db.entities.TtsClip.filter({ref:item.ref+':p999999'},{sort:'-created_date',limit:100}));
        const latest=history[0];
        const overrides=JSON.parse(latest?.audit_ipa||'{}');
        // Compare the immediate predecessor of the RP recording, not superseded historical decisions.
        const rpIndex=history.findIndex((clip:any)=>clip.hash===row.recording_hash);
        const predecessor=rpIndex>=0?history[rpIndex+1]:null;
        const prior=JSON.parse(predecessor?.audit_ipa||'{}');
        const rpKeys=new Set(corrections.map((c:any)=>c.word.toLowerCase()+'#'+c.occurrence));
        const lost=Object.keys(prior).filter(k=>!rpKeys.has(k)&&!(k in overrides));
        if(lost.length){await update({status:'blocked',reason:'Earlier pronunciation overrides missing at '+item.ref+': '+lost.join(', ')+'; manual reconciliation required before synthesis.',lease:''});return Response.json(report());}
        const missing=corrections.some((c:any)=>overrides[c.word.toLowerCase()+'#'+c.occurrence]!==c.ipa.trim().replace(/^[/\[]|[/\]]$/g,'').normalize('NFC'));
        if(!missing&&!job.backtrack_pending&&!job.backtrack_state){await advance();continue;}
        await update({ref:item.ref,lease:new Date(Date.now()+330000).toISOString()});
        if(job.backtrack_state==='synthesizing'){await update({status:'blocked',reason:'Backtrack synthesis response lost; retained audio unchanged. Manual reconciliation required.',lease:''});return Response.json(report());}
        let saved=job.backtrack_pending?await loadTrial(job.backtrack_pending):null;
        if(!saved){
          const [bookCode,chapter,verse]=item.ref.split(':');
          const edits=rows(await db.entities.BibleTextOverride.filter({book:BOOK_ORDER[BOOK_CODES.indexOf(bookCode)],chapter:Number(chapter),verse:verse==='sub'?0:Number(verse)},{limit:10}));
          if(edits.some((e:any)=>e.text!==item.text)){await update({status:'blocked',reason:'Backtrack printed text differs: '+item.ref,lease:''});return Response.json(report());}
          const request={ref:item.ref,text:item.text,corrections};
          if(!await storageReady())return Response.json(report());
          await update({backtrack_state:'synthesizing'});
          const trial=await invoke({...request,action:'synthesize'});
          if(trial.status===429){await update({backtrack_state:'',lease:'',reason:'Backtrack Azure rate limit'});return Response.json(report());}
          if(trial.status!==200||!trial.data.pendingToken||!trial.data.audio||trial.data.parent!==(latest?.hash||'')){await update({status:'blocked',reason:'Backtrack synthesis failed or parent changed: '+item.ref,lease:''});return Response.json(report());}
          saved={request,trial:trial.data};await update({backtrack_state:'measuring',backtrack_pending:await saveTrial(saved)});
        }
        if(!saved.trial.token){
          const t=saved.trial;
          const m=await invoke({...saved.request,action:'measure',audio:t.audio,token:t.pendingToken,parent:t.parent});
          if(m.status!==200||!m.data.token){await update({reason:'Backtrack timing pending: '+item.ref,lease:''});return Response.json(report());}
          if(m.data.audio!==t.audio||m.data.parent!==t.parent)throw new Error('Backtrack measurement changed audio');
          saved.trial=m.data;await update({backtrack_state:'publishing',backtrack_pending:await saveTrial(saved)});
        }
        const t=saved.trial;
        if(!buildWordClock(clean(item.text),t.timing)){await update({status:'blocked',reason:'Backtrack timing needs review: '+item.ref,lease:''});return Response.json(report());}
        const a=await invoke({...saved.request,action:'apply',audio:t.audio,timing:t.timing,token:t.token,parent:t.parent});
        if(a.status!==200||a.data.ref!==item.ref||!a.data.hash||!a.data.url){await update({status:'blocked',reason:'Backtrack publication needs reconciliation: '+item.ref,lease:''});return Response.json(report());}
        await results.update(row.id,{recording_hash:a.data.hash,url:a.data.url,reason:'RP backtracked; awaiting listening review.'});
        await update({backtrack_fixed:(job.backtrack_fixed||0)+1});
        await advance();
        await sleep(1200);
      }
      if((job.backtrack_cursor||0)<job.cursor){await update({lease:''});return Response.json(report());}
    }
    // Reuse signed audio before spending another synthesis request.
    const marker='[recovery-v16] ';
    if(job.cursor===plan.length&&job.skipped>0&&body.resume===true&&['blocked','complete'].includes(job.status))await update({status:'ready',reason:''});
    const unretried=async()=>rows(await results.filter({key:KEY,status:'review'},{sort:'created_date',limit:500})).filter((r:any)=>!String(r.reason||'').startsWith(marker));
    for(const row of (job.cursor===plan.length?await unretried():[]).slice(0,2)){
      const item=plan.find((p:any)=>p.ref===row.ref);
      if(!item||Date.now()>=deadline)break;
      const note=(msg:string)=>results.update(row.id,{reason:(marker+msg+' | Earlier: '+(row.reason||'')).slice(0,1000)});
      await update({ref:item.ref,reason:'Checking retained recording and measured timestamps',lease:new Date(Date.now()+330000).toISOString()});
      const [bookCode,chapter,verse]=item.ref.split(':');
      const edits=rows(await db.entities.BibleTextOverride.filter({book:BOOK_ORDER[BOOK_CODES.indexOf(bookCode)],chapter:Number(chapter),verse:verse==='sub'?0:Number(verse)},{limit:10}));
      if(edits.some((e:any)=>e.text!==item.text)){await note('Printed text override differs.');continue;}
      const corrections=rpCorrections(item.targets);
      const request={ref:item.ref,text:item.text,...(corrections.length?{corrections}:{regenerate:true})};
      let saved:any=null;
      let diagnostic='No retained trial loaded';
      if(row.trial_uri){
        try{saved=await loadTrial(row.trial_uri);diagnostic='Retained trial loaded';}catch(e){diagnostic='Trial download failed: '+String(e).slice(0,200);}
        if(saved&&(saved.request?.ref!==request.ref||saved.request?.text!==request.text||JSON.stringify(saved.request.corrections||[])!==JSON.stringify(corrections))){diagnostic='Retained trial request differs from current corrections or printed text';saved=null;}
      }
      const measure=async(t:any)=>{
        if(!t?.audio){diagnostic+='; audio missing';return null;}
        if(t.token&&buildWordClock(clean(item.text),t.timing))return t;
        const pending=t.pendingToken||t.alignmentToken;
        if(!pending){diagnostic='Retained trial has no alignment token';return null;}
        const m=await invoke({...request,action:'measure',rpTimingHints:true,rpReference:true,audio:t.audio,token:pending,parent:t.parent});
        if(m.status===429||/temporarily limiting/i.test(m.data.timingError||''))return 'limited';
        if(m.status!==200||!m.data.token){diagnostic='Measurement rejected ('+m.status+'): '+String(m.data.error||m.data.timingError||'No signed timing token').slice(0,250);return null;}
        if(m.data.audio!==t.audio||m.data.parent!==t.parent)throw Error('Recovery measurement changed audio');
        if(buildWordClock(clean(item.text),m.data.timing))return m.data;
        diagnostic='Word clock rejected; printed '+JSON.stringify(clean(item.text))+'; measured '+(m.data.timing?.words?.length||0)+' words; invalid intervals '+JSON.stringify((m.data.timing?.words||[]).filter((w:any,i:number,a:any[])=>!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<w.start||(i>0&&w.start<a[i-1].start))).slice(0,180)+'; transcript: '+(m.data.timing?.words||[]).map((w:any)=>w.text).join(' ').slice(0,350);return null;
      };
      let m=await measure(saved?.trial);
      if(m==='limited'){await update({status:'ready',reason:'v16: timestamp service rate limited; retained audio preserved',lease:''});return Response.json(report());}
      if(!m&&saved?.trial?.audio&&!['REV:12:6','ROM:2:17','JHN:4:9','LUK:13:9','ZEC:11:16','AMO:7:6','AMO:2:4','DAN:5:27','EZK:24:14','JER:23:32','SNG:8:1','JOB:14:13','JOB:10:4','JOB:5:26','2SA:3:13','DEU:1:33'].includes(item.ref)){await note(diagnostic+'; retained trial preserved; no further synthesis.');continue;}
      if(!m&&!saved?.trial?.audio){await note(diagnostic+'; no new synthesis.');continue;}
      if(!m){
        if(!await storageReady())return Response.json(report());
        await note('Fresh take started; previous trial: '+(row.trial_uri||'none')+'; do not automatically repeat if interrupted.');
        const trial=await invoke({...request,action:'synthesize',rpRecovery:true,rpFinalRecovery:true});
        if(trial.status===429){await results.update(row.id,{reason:row.reason||''});break;}
        if(trial.status!==200||!trial.data.audio||!trial.data.pendingToken){await note(trial.data.error||'Fresh synthesis failed');continue;}
        await results.update(row.id,{trial_uri:await saveTrial({request,trial:trial.data})});
        m=await measure(trial.data);
        if(m==='limited'){await results.update(row.id,{reason:'Fresh trial retained; measurement rate limited.'});break;}
        if(!m){await note(diagnostic+'; fresh recording failed timing validation; original retained.');continue;}
      }
      await results.update(row.id,{trial_uri:await saveTrial({request,trial:m})});
      const applied=await invoke({...request,action:'apply',audio:m.audio,timing:m.timing,token:m.token,parent:m.parent});
      if(applied.status!==200||applied.data.ref!==item.ref||!applied.data.hash||!applied.data.url){await note(applied.data.error||'Publication failed');continue;}
      await results.update(row.id,{status:'published',reason:'Recovered and validated. Awaiting listening review; no Word Audit mark changed.',recording_hash:applied.data.hash,url:applied.data.url,trial_uri:''});
      await update({published:job.published+1,skipped:job.skipped-1});
      await sleep(1200);
    }
    for(let i=0;i<24&&job.cursor<plan.length&&Date.now()<deadline;i++){
      if((job.backtrack_cursor||0)<job.cursor&&!job.pending){await update({lease:''});return Response.json(report());}
      const item=plan[job.cursor];
      await update({ref:item.ref,lease:new Date(Date.now()+330000).toISOString()});
      const prior=rows(await results.filter({key:KEY,ref:item.ref},{limit:1}))[0];
      if(prior){await update({cursor:job.cursor+1,published:job.published+Number(prior.status==='published'),skipped:job.skipped+Number(prior.status!=='published'),status:'ready',pending:'',reason:'',ref:'',attempts:0});continue;}
      let saved=job.pending?await loadTrial(job.pending):null;
      held=null;
      if(!saved){
        const [bookCode,chapter,verse]=item.ref.split(':');
        const edits=rows(await db.entities.BibleTextOverride.filter({book:BOOK_ORDER[BOOK_CODES.indexOf(bookCode)],chapter:Number(chapter),verse:verse==='sub'?0:Number(verse)},{limit:10}));
        if(edits.some((e:any)=>e.text!==item.text)){await finish('review','Printed text override differs from the reviewed source. Existing recording retained.');continue;}
        const latest=rows(await db.entities.TtsClip.filter({ref:item.ref+':p999999'},{sort:'-created_date',limit:1}))[0];
        const corrections=rpCorrections(item.targets);
        const request={ref:item.ref,text:item.text,...(corrections.length?{corrections}:{regenerate:true})};
        if(!await storageReady())return Response.json(report());
        await update({status:'synthesizing',reason:''});
        const trial=await invoke({...request,action:'synthesize'});
        if(trial.status===422){await finish('review',trial.data.error||'Text mapping failed');continue;}
        if(trial.status===429){await update({status:'ready',lease:'',reason:'Azure rate limit before synthesis'});return Response.json(report());}
        if(trial.status!==200||!trial.data.audio||!trial.data.pendingToken){await update({status:'blocked',reason:'Synthesis did not return a signed recording: '+(trial.data.error||trial.status),lease:''});return Response.json(report());}
        if(trial.data.parent!==(latest?.hash||'')){await finish('review','Recording changed during synthesis; previous recording retained.');continue;}
        saved={request,trial:trial.data};held=saved;
      }
      if(!saved.trial.token){
        const t=saved.trial;
        const measured=await invoke({...saved.request,action:'measure',audio:t.audio,token:t.pendingToken,parent:t.parent});
        if(measured.status===409||measured.status===422){await finish('review',measured.data.error||'Alignment conflict');continue;}
        if(measured.status!==200||!measured.data.token){const reason=(measured.data.timingError||measured.data.error||'Timestamp retry needed').slice(0,1000);const attempts=(job.attempts||0)+1;if(attempts>=3){await finish('review',reason+'; paid trial retained privately. Existing recording unchanged.');continue;}await keepTrial();await update({status:'measuring',attempts,reason,lease:''});return Response.json(report());}
        if(measured.data.audio!==t.audio||measured.data.parent!==t.parent)throw new Error('Measurement returned a different recording.');
        saved.trial=measured.data;held=saved;
        if(job.pending)await update({status:'publishing',pending:await saveTrial(saved),attempts:0});
      }
      const t=saved.trial;
      if(!buildWordClock(clean(item.text),t.timing)){await finish('review','Recognised words do not match the printed text reliably. Original recording retained.');continue;}
      const applied=await invoke({...saved.request,action:'apply',audio:t.audio,timing:t.timing,token:t.token,parent:t.parent});
      if(applied.status===409||applied.status===422){await finish('review',applied.data.error||'Publication conflict');continue;}
      if(applied.status!==200||applied.data.ref!==item.ref||!applied.data.hash||!applied.data.url){const reason=(applied.data.error||'Publication retry needed').slice(0,1000);const limited=/\((403|429)\)|rate limit/i.test(reason);const attempts=(job.attempts||0)+(limited?0:1);if(attempts>=3){await finish('review',reason+'; signed trial retained privately for reconciliation.');continue;}await keepTrial();await update({status:'publishing',attempts,reason,lease:''});return Response.json(report());}
      await finish('published','Awaiting listening review; no Word Audit mark changed.',applied.data.hash,applied.data.url);
      await sleep(1200);
    }
    const exhausted=job.cursor===plan.length&&!(await unretried()).length;
    await update({status:exhausted?(job.skipped===0?'complete':'blocked'):job.status,reason:exhausted&&job.skipped>0?'Outstanding recordings require reference alignment or listening review; retained paid trials preserved. Recovery '+RECOVERY_VERSION:'',ref:'',lease:''});
    return Response.json(report());
  }catch(e){console.warn('Grouped RP batch stopped',String((e as Error).message).slice(0,180));return Response.json({...report(),error:String((e as Error).message).slice(0,240)},{status:500});}
  finally{inFlight=false;}
}