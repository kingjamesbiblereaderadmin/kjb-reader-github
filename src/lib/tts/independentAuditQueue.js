// Experimental queue transport. Do not enable until an authenticated worker
// is deployed. Never put a GitHub or Azure secret in this browser module.
export async function enqueueIndependentTrial(client, payload, requestId = crypto.randomUUID()) {
  const user = await client.auth.me();
  if (user?.role !== 'admin') throw new Error('Admin access required');
  if (!['synthesize','try','measure','align-reference','align-manual'].includes(payload.action)) throw new Error('Publishing is not enabled for the independent queue');
  const entity = client.entities.IndependentAuditRequest;
  const query = {owner_id:user.id,request_id:requestId};
  const page = await entity.filter(query);
  const existing = (page.items || page)[0];
  if (existing) {
    if (existing.request_json !== JSON.stringify(payload)) throw new Error('Request ID already belongs to a different trial');
    return existing;
  }
  // A lost create response must be reconciled by request ID, not blindly retried.
  return entity.create({...query,status:'queued',request_json:JSON.stringify(payload)});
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
  const id=crypto.randomUUID();
  try { await enqueueIndependentTrial(client,payload,id); }
  catch(error) {
    const existing=await readIndependentTrial(client,id);
    if(!existing || existing.request_json!==JSON.stringify(payload)) throw new Error('Queue submission uncertain; reconcile request '+id+' before retrying.');
  }
  onQueued(id);
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){
    const row=await readIndependentTrial(client,id);
    if(row && ['finished','failed'].includes(row.status)){
      const envelope=JSON.parse(row.result_json);
      if(row.status==='failed'||envelope.status>=400){
        const error=new Error(envelope.result?.error||'Independent trial failed');
        error.response={status:envelope.status,data:envelope.result};
        throw error;
      }
      return {data:envelope.result};
    }
    await new Promise(resolve=>setTimeout(resolve,5000));
  }
  throw new Error('Request '+id+' may still be pending. Do not regenerate until reconciled.');
}
