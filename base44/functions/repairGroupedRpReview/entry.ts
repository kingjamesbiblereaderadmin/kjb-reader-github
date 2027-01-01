import {createClientFromRequest} from 'npm:@base44/sdk@0.8.77';
const KEY='grouped-rp-20270101-v1';
const REFS=['GEN:30:2','GEN:31:1'];
const rows=x=>Array.isArray(x)?x:x?.items||[];
export default async function(req:Request):Promise<Response>{
  const client=createClientFromRequest(req);
  const admin=await client.auth.me().catch(()=>null);
  if(admin?.role!=='admin')return Response.json({error:'Forbidden'},{status:403});
  const db=client.asServiceRole;
  const out=[];
  for(const ref of REFS){
    const row=rows(await db.entities.GroupedRpBatchResult.filter({key:KEY,ref},{limit:1}))[0];
    if(row?.status!=='review'||!row.trial_uri){out.push({ref,status:row?.status||'not_found'});continue;}
    const link=await db.integrations.Core.CreateFileSignedUrl({file_uri:row.trial_uri,expires_in:300});
    const response=await fetch(link.signed_url,{signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw Error('Private trial retrieval failed: '+response.status);
    const saved=await response.json();
    const timing=saved.trial.timing;
    const evidence='Recognised: '+(timing?.words||[]).map(w=>w.text).join(' ')+' | Printed: '+saved.request.text;
    await db.entities.GroupedRpBatchResult.update(row.id,{reason:(row.reason.split(' | Recognised:')[0]+' | '+evidence).slice(0,1000)});
    out.push({ref,text:saved.request.text,words:timing?.words,duration:timing?.duration,hasAudio:!!saved.trial.audio,hasToken:!!saved.trial.token});
  }
  return Response.json({items:out});
}