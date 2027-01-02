import {packQueue,unpackQueue} from '../src/lib/tts/independentQueueChunks.js';
import { createClient } from 'npm:@base44/sdk@0.8.63';
import { AUDIO_REPO, githubHeaders, githubRequest } from '../base44/shared/audioArchive.ts';
import { githubStoreReady } from '../base44/shared/rpGithubStore.ts';
import { runAuthorizedAuditTrial } from '../base44/shared/auditTrialCore.ts';

// Manual, serialized queue worker. Never retry a running request automatically.
const token = Deno.env.get('KJB_BASE44_ADMIN_TOKEN');
const key = Deno.env.get('KJB_AZURE_SPEECH_KEY');
if (!token || !key) throw new Error('Configure worker credentials in GitHub Actions secrets');
const client = createClient({appId:'6a8011c360ff52dad38eb2f3',token,requiresAuth:true,analytics:{enabled:false}});
const user = await client.auth.me();
if (user?.role !== 'admin' || !user.id) throw new Error('Worker credential must authenticate as an admin');
const queue = client.entities.IndependentAuditRequest;
const rows = (page:any) => Array.isArray(page) ? page : page?.items || [];
let requestId = Deno.env.get('KJB_QUEUE_REQUEST_ID');
const polling=requestId==='poll';
if(polling){
  const pending=rows(await queue.filter({owner_id:user.id,status:'queued'},'created_date',1));
  if(!pending.length){console.log('No queued requests');Deno.exit(0);}
  requestId=pending[0].request_id;
}
if (!requestId || !/^[a-zA-Z0-9-]{1,64}$/.test(requestId)) throw new Error('Explicit request ID required');
if (requestId === 'storage-roundtrip') {
  const credential=Deno.env.get('AUDIO_RELEASE_TOKEN');
  if(!credential) throw Error('Missing release credential');
  const headers=githubHeaders(credential);
  const api='https://api.github.com/repos/'+AUDIO_REPO;
  const id=crypto.randomUUID();
  const bytes=new TextEncoder().encode('KJB independent storage diagnostic '+id);
  const release=await (await githubRequest(api+'/releases',headers,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tag_name:'audit-diagnostic-'+id,name:'Temporary storage diagnostic',draft:true})})).json();
  try {
    const asset=await (await githubRequest(release.upload_url.replace(/\{.*$/,'')+'?name=diagnostic.txt',headers,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:bytes})).json();
    const downloaded=await githubRequest(api+'/releases/assets/'+asset.id,{...headers,Accept:'application/octet-stream'});
    const digest=async(b:BufferSource)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).join(',');
    if(await digest(await downloaded.arrayBuffer())!==await digest(bytes))throw Error('Storage checksum mismatch');
    console.log('Isolated asset upload and SHA-256 readback passed');
  } finally {
    await githubRequest(api+'/releases/'+release.id,headers,{method:'DELETE'});
    console.log('Temporary draft release removed');
  }
  Deno.exit(0);
}
if (requestId === 'publish-guard-smoke') {
  let writes=0;
  const db={entities:{
    TtsClip:{filter:()=>Promise.resolve([]),create:()=>{writes++;throw Error('Unexpected clip write');}},
    AudioTiming:{create:()=>{writes++;throw Error('Unexpected timing write');}}
  }};
  const response=await runAuthorizedAuditTrial(new Request('https://worker.invalid/trial',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'apply',ref:'GEN:1:1',text:'In the beginning God created the heaven and the earth.',audio:'invalid',token:'invalid'})}),{asServiceRole:db},user.id,key,'');
  if(response.status!==400||writes!==0)throw Error('Publishing guard failed: '+response.status);
  console.log('Invalid publishing proof rejected; zero production writes');
  Deno.exit(0);
}
if (requestId === 'storage-smoke') {
  const storageToken=Deno.env.get('AUDIO_RELEASE_TOKEN');
  if(!storageToken || !await githubStoreReady(null,storageToken)) throw Error('GitHub storage write permission not verified');
  console.log('GitHub audio repository push permission verified; no assets written');
  Deno.exit(0);
}
if (requestId === 'audio-smoke' || requestId === 'publish-success-smoke') {
  const payload={action:'synthesize',ref:'GEN:1:1',text:'In the beginning God created the heaven and the earth.',regenerate:true};
  const writes:string[]=[];
  const db={entities:{TtsClip:{filter:(query:any,options:any={})=>client.entities.TtsClip.filter(query,options.sort||'-created_date',options.limit||1),create:async()=>{writes.push('clip');return {}; }},AudioTiming:{create:async()=>{writes.push('timing');return {};}}}};
  const invoke=(body:any)=>runAuthorizedAuditTrial(new Request('https://worker.invalid/trial',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),{asServiceRole:db},user.id,key);
  const response=await invoke(payload);
  const trial=await response.json();
  if(!response.ok||!trial.audio||!trial.pendingToken) throw Error('Synthesis test failed: '+response.status+' '+String(trial.error||'missing audio or token').slice(0,200));
  console.log('Ryan Dragon HD synthesis passed');
  const measured=await invoke({...payload,action:'measure',audio:trial.audio,token:trial.pendingToken,parent:trial.parent});
  const result=await measured.json();
  if(!measured.ok||!result.token||!result.timing) throw Error('Measurement test failed: '+measured.status+' '+String(result.error||result.timingError||'missing timing').slice(0,200));
  console.log('Timestamp measurement passed; no production changes');
  if(requestId==='publish-success-smoke'){
    const response=await runAuthorizedAuditTrial(new Request('https://worker.invalid/trial',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...payload,action:'apply',audio:trial.audio,token:result.token,parent:trial.parent,timing:result.timing})}),{asServiceRole:db},user.id,key,undefined,async()=>{writes.push('storage');return 'https://worker.invalid/diagnostic.mp3';});
    if(!response.ok||writes.join(',')!=='storage,timing,clip')throw Error('Simulated publishing failed: '+response.status+' '+writes.join(','));
    console.log('Successful publishing simulation passed; storage, timing, clip order verified; no production writes');
  }
  Deno.exit(0);
}
if(requestId==='chunk-smoke'){
 const id=crypto.randomUUID();
 const sample=JSON.stringify({audio:'ABCD'.repeat(40000),timing:{test:true}});
 for(const kind of ['in','out']){
  const packed=await packQueue(queue,user.id,id,kind,sample);
  if(await unpackQueue(queue,user.id,id,kind,packed)!==sample)throw Error('Chunk roundtrip failed');
  const manifest=JSON.parse(packed);
  for(let i=0;i<manifest.count;i++){
   const found=rows(await queue.filter({owner_id:user.id,request_id:id+'-'+kind+'-'+i}));
   if(found.length===1)await queue.delete(found[0].id);
  }
 }
 console.log('160 KB input and output chunk roundtrip passed; no Azure or production writes');
 Deno.exit(0);
}
if (requestId === 'smoke') {
  const id = crypto.randomUUID();
  const row = await queue.create({owner_id:user.id,request_id:id,status:'queued',request_json:JSON.stringify({action:'smoke'})});
  const found = rows(await queue.filter({owner_id:user.id,request_id:id}));
  if (found.length !== 1 || found[0].id !== row.id) throw new Error('Queue readback failed');
  await queue.update(row.id,{status:'running'});
  await queue.update(row.id,{status:'finished',result_json:JSON.stringify({status:200,result:{smoke:true}})});
  const done = rows(await queue.filter({owner_id:user.id,request_id:id}));
  if (done.length !== 1 || done[0].status !== 'finished' || JSON.parse(done[0].result_json).result.smoke !== true) throw new Error('Queue result readback failed');
  console.log('Queue create, claim, finish and readback passed; no synthesis');
  Deno.exit(0);
}
const deadline=Date.now()+7*60*1000;
for(let processed=0;processed<8;processed++){
const matches = rows(await queue.filter({owner_id:user.id,request_id:requestId}));
if (matches.length !== 1 || matches[0].status !== 'queued') throw new Error('Request missing, duplicated or already claimed; no synthesis started');
const row = matches[0];
const payload = JSON.parse(await unpackQueue(queue,user.id,requestId,'in',row.request_json));
if (!['try','synthesize','measure','align-reference','align-manual','apply'].includes(payload.action)) throw new Error('Unsupported action');
const storageToken=Deno.env.get('AUDIO_RELEASE_TOKEN');
if(payload.action==='apply' && (!storageToken || !await githubStoreReady(null,storageToken)))throw Error('Publishing storage unavailable');
await queue.update(row.id,{status:'running'});
try {
  // Read canonical history using admin entity permissions, never a Base44 function.
  const db = {entities:{TtsClip:{filter:(query:any,options:any={})=>client.entities.TtsClip.filter(query,options.sort || '-created_date',options.limit || 1),create:(data:any)=>client.entities.TtsClip.create(data)},AudioTiming:{create:(data:any)=>client.entities.AudioTiming.create(data)}}};
  const response = await runAuthorizedAuditTrial(new Request('https://worker.invalid/trial',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}),{asServiceRole:db},user.id,key,storageToken);
  const result = JSON.stringify({status:response.status,result:await response.json()});
  await queue.update(row.id,{status:response.ok?'finished':'failed',result_json:await packQueue(queue,user.id,requestId,'out',result)});
  console.log('Request completed with status',response.status);
  if (!response.ok && !polling) Deno.exit(1);
} catch {
  // Leave ambiguous requests running for manual reconciliation, never resubmit.
  throw new Error('Worker interrupted; inspect request before any retry');
}

  if(!polling||Date.now()>deadline)break;
  const pending=rows(await queue.filter({owner_id:user.id,status:'queued'},'created_date',1));
  if(!pending.length)break;
  requestId=pending[0].request_id;
  if(!requestId||!/^[a-zA-Z0-9-]{1,64}$/.test(requestId))throw Error('Invalid queued request ID');
}
