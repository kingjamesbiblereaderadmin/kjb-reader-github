// Owner-scoped transport using existing queue entity; chunks are never queued.
const SIZE=8000, MAX=600;
export async function digestText(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');}
export async function packQueue(entity,owner,id,kind,s){
 if(s.length<=SIZE)return s;
 const count=Math.ceil(s.length/SIZE);
 if(count>MAX)throw Error('Queue payload too large');
 const digest=await digestText(s);
 for(let i=0;i<count;i++){
  const query={owner_id:owner,request_id:id+'-'+kind+'-'+i};
  const part=s.slice(i*SIZE,(i+1)*SIZE);
  const page=await entity.filter(query);const rows=page.items||page;
  if(rows.length>1||rows.length===1&&rows[0].request_json!==part)throw Error('Chunk conflict');
  if(!rows.length)await entity.create({...query,status:'finished',request_json:part});
 }
 return JSON.stringify({queueChunks:1,count,digest});
}
export async function unpackQueue(entity,owner,id,kind,s){
 let m;try{m=JSON.parse(s);}catch{return s;}
 if(m?.queueChunks!==1)return s;
 if(!Number.isInteger(m.count)||m.count<1||m.count>MAX)throw Error('Invalid chunk manifest');
 let result='';
 for(let i=0;i<m.count;i++){
  const page=await entity.filter({owner_id:owner,request_id:id+'-'+kind+'-'+i});const rows=page.items||page;
  if(rows.length!==1||rows[0].status!=='finished')throw Error('Missing queue chunk');
  result+=rows[0].request_json;
 }
 if(await digestText(result)!==m.digest)throw Error('Queue checksum mismatch');
 return result;
}
