// Experimental queue transport. Do not enable until an authenticated worker
// is deployed. Never put a GitHub or Azure secret in this browser module.
import {packQueue,unpackQueue} from './independentQueueChunks.js';
export async function enqueueIndependentTrial(client, payload, requestId = crypto.randomUUID()) {
  const user = await client.auth.me();
  if (user?.role !== 'admin') throw new Error('Admin access required');
  if (!['synthesize','try','measure','align-reference','align-manual','apply'].includes(payload.action)) throw new Error('Unsupported independent queue action');
  const entity = client.entities.IndependentAuditRequest;
  const query = {owner_id:user.id,request_id:requestId};
  const page = await entity.filter(query);
  const rows = page.items || page;
  if(rows.length>1) throw new Error('Duplicate queue request; reconcile before proceeding');
  const existing = rows[0];
  if (existing) {
    if (await unpackQueue(entity,user.id,requestId,'in',existing.request_json) !== JSON.stringify(payload)) throw new Error('Request ID already belongs to a different trial');
    return existing;
  }
  // A lost create response must be reconciled by request ID, not blindly retried.
  return entity.create({...query,status:'queued',request_json:await packQueue(entity,user.id,requestId,'in',JSON.stringify(payload))});
}
export async function readIndependentTrial(client, requestId) {
  const user = await client.auth.me();
  if (user?.role !== 'admin') throw new Error('Admin access required');
  const page = await client.entities.IndependentAuditRequest.filter({owner_id:user.id,request_id:requestId});
  const rows = page.items || page;
  if (rows.length > 1) throw new Error('Duplicate queue request; worker must not synthesize');
  return rows[0] || null;
}

export async function invokeIndependentTrial(client,payload,{onQueued=()=>{},timeout=600000}={}) {
  const user=await client.auth.me();
  if(user?.role!=='admin')throw new Error('Admin access required');
  const encoded=new TextEncoder().encode(JSON.stringify(payload));
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoded)),b=>b.toString(16).padStart(2,'0')).join('');
  const slot='kjb-independent-pending:'+user.id+':'+digest;
  let id=localStorage.getItem(slot);
  if(id){
    const previous=await readIndependentTrial(client,id);
    if(previous?.status==='failed'){
      const envelope=JSON.parse(await unpackQueue(client.entities.IndependentAuditRequest,user.id,id,'out',previous.result_json));
      if(envelope.status===409 && envelope.result?.error==='Synthesis completed but result storage failed before audio was retained. No automatic retry; explicit reconciliation required.'){
        if(!window.confirm('The previous recording was generated but could not be saved. Generate a new recording? This may incur another Azure charge.'))throw Error('Retry cancelled; previous request retained.');
        id=crypto.randomUUID();
        localStorage.setItem(slot,id);
        await enqueueIndependentTrial(client,payload,id);
      }
    }
  }
  const resumed=!!id;
  if(!id){id=crypto.randomUUID();localStorage.setItem(slot,id);}
  onQueued(id);
  try {
    if(resumed){
      const existing=await readIndependentTrial(client,id);
      if(!existing||await unpackQueue(client.entities.IndependentAuditRequest,user.id,id,'in',existing.request_json)!==JSON.stringify(payload))throw new Error('Pending request requires reconciliation');
    }else await enqueueIndependentTrial(client,payload,id);
  }
  catch(error) {
    const existing=await readIndependentTrial(client,id);
    if(!existing || await unpackQueue(client.entities.IndependentAuditRequest,user.id,id,'in',existing.request_json)!==JSON.stringify(payload)) throw new Error('Queue submission uncertain; reconcile request '+id+' before retrying.');
  }
  onQueued(id);
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){
    const row=await readIndependentTrial(client,id);
    if(row && ['finished','failed'].includes(row.status)){
      const envelope=JSON.parse(await unpackQueue(client.entities.IndependentAuditRequest,user.id,id,'out',row.result_json));
      // Keep failed or ambiguous paid requests pinned until explicitly reconciled.
      if(row.status==='failed'||envelope.status>=400){
        const error=new Error(envelope.result?.error||'Independent trial failed');
        error.response={status:envelope.status,data:envelope.result};
        throw error;
      }
      localStorage.removeItem(slot);
      return {data:envelope.result};
    }
    await new Promise(resolve=>setTimeout(resolve,5000));
  }
  throw new Error('Request '+id+' may still be pending. Do not regenerate until reconciled.');
}
