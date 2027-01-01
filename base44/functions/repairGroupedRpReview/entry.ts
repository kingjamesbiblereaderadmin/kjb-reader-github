import {createClientFromRequest} from 'npm:@base44/sdk@0.8.77';
import {runAuthorizedAuditTrial} from '../../shared/auditTrialEngine.ts';
import {buildWordClock} from '../../shared/groupedRpBatch/wordClock.js';
import {auditPrintedText} from '../../shared/auditReferenceTiming.ts';
const KEY='grouped-rp-20270101-v1', ACTOR='grouped-rp-batch-20270101';
const REFS=['GEN:30:2','GEN:31:1'];
const rows=x=>Array.isArray(x)?x:x?.items||[];
export default async function(req:Request):Promise<Response>{
  const client=createClientFromRequest(req);
  const admin=await client.auth.me().catch(()=>null);
  if(admin?.role!=='admin')return Response.json({error:'Forbidden'},{status:403});
  const db=client.asServiceRole,jobs=db.entities.GroupedRpBatchJob,results=db.entities.GroupedRpBatchResult;
  let job,lease,claimed=false;
  const deadline=Date.now()+180000;
  while(Date.now()<deadline){
    job=rows(await jobs.filter({key:KEY},{limit:1}))[0];
    if(!job)break;
    if(!(job.lease&&Date.parse(job.lease)>Date.now())&&job.status!=='synthesizing'){
      lease=new Date(Date.now()+330000).toISOString();
      const claim=await jobs.updateMany({id:job.id,cursor:job.cursor,status:job.status,lease:job.lease===undefined?{$exists:false}:job.lease},{$set:{lease}});
      if(claim.updated===1){claimed=true;break;}
    }
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  if(!claimed)return Response.json({busy:true});
  const invoke=async(data)=>{const response=await runAuthorizedAuditTrial(new Request(req.url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}),client,ACTOR);return {status:response.status,data:await response.json()};};
  const out=[];
  try{
    for(const ref of REFS){
      const row=rows(await results.filter({key:KEY,ref},{limit:1}))[0];
      if(row?.status!=='review'||!row.trial_uri){out.push({ref,status:row?.status||'not_found'});continue;}
      const link=await db.integrations.Core.CreateFileSignedUrl({file_uri:row.trial_uri,expires_in:300});
      const response=await fetch(link.signed_url,{signal:AbortSignal.timeout(30000)});
      if(!response.ok)throw Error('Private trial retrieval failed: '+response.status);
      const saved=await response.json(),t=saved.trial;
      if(!t.audio||!t.alignmentToken){out.push({ref,status:'no retained audio'});continue;}
      const measured=await invoke({...saved.request,action:'measure',audio:t.audio,token:t.alignmentToken,parent:t.parent});
      if(measured.status!==200||!measured.data.token){await results.update(row.id,{reason:((row.reason.split(' | Retry:')[0])+' | Retry: '+(measured.data.timingError||measured.data.error||measured.status)).slice(0,1000)});out.push({ref,status:'retry_failed'});continue;}
      const fresh=measured.data;
      if(fresh.audio!==t.audio||fresh.parent!==t.parent||!buildWordClock(auditPrintedText(saved.request.text),fresh.timing)){
        await results.update(row.id,{reason:(row.reason.split(' | Retry:')[0]+' | Retry: '+(fresh.timing?.words||[]).map(w=>w.text).join(' ')).slice(0,1000)});
        out.push({ref,status:'needs_reference_alignment'});continue;
      }
      const applied=await invoke({...saved.request,action:'apply',audio:fresh.audio,timing:fresh.timing,token:fresh.token,parent:fresh.parent});
      if(applied.status!==200||applied.data.ref!==ref||!applied.data.hash||!applied.data.url){await results.update(row.id,{reason:(row.reason.split(' | Retry:')[0]+' | Retry: '+(applied.data.error||applied.status)).slice(0,1000)});out.push({ref,status:'publish_failed'});continue;}
      await results.update(row.id,{status:'published',reason:'Retained trial remeasured and replaced. Awaiting listening review; no Word Audit mark changed.',recording_hash:applied.data.hash,url:applied.data.url,trial_uri:''});
      await jobs.updateMany({id:job.id,lease},{$inc:{published:1,skipped:-1}});
      out.push({ref,status:'published'});
    }
    return Response.json({items:out});
  }finally{await jobs.updateMany({id:job.id,lease},{$set:{lease:''}});}
}