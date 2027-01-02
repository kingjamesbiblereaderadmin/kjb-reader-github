import {createClientFromRequest} from 'npm:@base44/sdk@0.8.77';
import plan from '../../shared/groupedRpBatch/index.ts';
export default async function(req:Request):Promise<Response>{
 const client=createClientFromRequest(req);
 const user=await client.auth.me().catch(()=>null);
 if(user?.role!=='admin')return Response.json({error:'Forbidden'},{status:403});
 const body=await req.json().catch(()=>({}));
 const refs=new Set(Array.isArray(body.refs)?body.refs.slice(0,500):[]);
 return Response.json({targets:Object.fromEntries(plan.filter(item=>refs.has(item.ref)).map(item=>[item.ref,item.targets.filter((t:any)=>!t.keep).map((t:any)=>({word:t.word,occurrence:t.occurrence,ipa:t.ipa||''}))]))});
}
