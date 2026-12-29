import test from 'node:test';
import assert from 'node:assert/strict';
import {auditStage,prepareAuditTrial,matchingReplayableTrial,replayOrGenerateAuditTrial,retainedTrialVariant,rememberTrialVariant,forgetTrialVariants,latestTrialForReading} from './auditTrialRequest.js';

test('split trial preserves audio before timestamps and never calls synthesis again on retry',async()=>{
 const calls=[],saved=[],stages=[];
 const recording={audio:'a',pendingToken:'p',parent:'parent'};
 let fail=true;
 const invoke=async payload=>{
   calls.push(payload);
   if(payload.action==='synthesize')return recording;
   assert.equal(saved[0].audio,'a');assert.equal(payload.token,'p');
   if(fail)throw new Error('Timestamp service: 429');
   return {...recording,pendingToken:undefined,token:'signed'};
 };
 const options={invoke,request:{ref:'GEN:1:1'},validate:x=>x,save:x=>{saved.push(x);return x;},onStage:x=>stages.push(x)};
 const first=await prepareAuditTrial(options);
 assert.equal(first.pendingToken,'p');assert.match(first.timingError,/retry timestamps/);
 fail=false;
 const second=await prepareAuditTrial({...options,cached:first});
 assert.equal(second.token,'signed');
 assert.deepEqual(calls.map(x=>x.action),['synthesize','measure','measure']);
 assert.match(stages[1],/Audio generated/);
});
test('synthesis timeout stops the loading UI without automatically submitting again',async()=>{
 let calls=0;
 await assert.rejects(prepareAuditTrial({invoke:()=>{calls++;return new Promise(()=>{});},request:{},validate:x=>x,save:x=>x,onStage:()=>{},timeout:5}),/audio generation timed out/);
 assert.equal(calls,1);
 assert.equal(await auditStage(()=>Promise.resolve(4),'test',50),4);
});
test('measurement timeout returns the original replayable audio',async()=>{
 const cached={audio:'a',pendingToken:'p'};
 const result=await prepareAuditTrial({invoke:()=>new Promise(()=>{}),request:{},cached,validate:x=>x,save:x=>x,onStage:()=>{},timeout:5});
 assert.equal(result.audio,'a');assert.equal(result.pendingToken,'p');assert.match(result.timingError,/timed out/);
});

test('repeated Try original, IPA or respell plays the same cached take without generation or timing requests',()=>{
 const cached={url:'blob:original',requestKey:'original',token:'signed',timing:{words:[1]}};
 let generated=0,replayed=0;
 const replay=trial=>{replayed++;return trial;},generate=()=>{generated++;return 'new';};
 assert.equal(matchingReplayableTrial(cached,'original'),cached);
 assert.equal(replayOrGenerateAuditTrial({cached,requestKey:'original',replay,generate}),cached);
 assert.equal(replayOrGenerateAuditTrial({cached,requestKey:'original',replay,generate}),cached);
 assert.equal(generated,0);assert.equal(replayed,2);
 assert.equal(replayOrGenerateAuditTrial({cached,requestKey:'changed IPA',replay,generate}),'new');
 assert.equal(generated,1);
 const timingFailed={...cached,token:undefined,pendingToken:'pending'};
 assert.equal(replayOrGenerateAuditTrial({cached:timingFailed,requestKey:'original',replay,generate}),timingFailed);
 assert.equal(generated,1);
});


test('respell → original → respell keeps both exact takes and never regenerates on replay',()=>{
 const ref='GEN:1:1',variants=new Map();
 const trial=(correction,url)=>{const request={corrections:[correction]};return {request,requestKey:JSON.stringify(request),url,token:'signed-'+url,timing:{words:[1]}};};
 const respell=trial({word:'beloved',occurrence:1,directRespell:'belove-ed'},'blob:respell');
 const original=trial({word:'beloved',occurrence:1,original:true},'blob:original');
 rememberTrialVariant(variants,ref,respell);
 rememberTrialVariant(variants,ref,original);
 let generated=0;
 for(const candidate of [respell,original,respell,original,respell]){
   const cached=retainedTrialVariant(variants,ref,candidate.requestKey);
   assert.equal(replayOrGenerateAuditTrial({cached,requestKey:candidate.requestKey,replay:x=>x,generate:()=>{generated++;}}),candidate);
 }
 assert.equal(generated,0);
 assert.equal(latestTrialForReading(variants,ref,'beloved',1,'respell').trial,respell);
 assert.equal(latestTrialForReading(variants,ref,'beloved',1,'original').trial,original);
 assert.equal(latestTrialForReading(variants,ref,'beloved',2,'respell'),null);
 assert.equal(retainedTrialVariant(variants,'GEN:1:2',respell.requestKey),null);
});
test('exact trial updates preserve other variants; a successful publish invalidates all older parent takes',()=>{
 const ref='GEN:1:1',variants=new Map(),a={requestKey:'a',url:'blob:a',token:'pending'},b={requestKey:'b',url:'blob:b'};
 assert.deepEqual(rememberTrialVariant(variants,ref,a),[]);
 rememberTrialVariant(variants,ref,b);
 const aligned={...a,token:'aligned'};
 assert.deepEqual(rememberTrialVariant(variants,ref,aligned),[]);
 assert.equal(retainedTrialVariant(variants,ref,'a'),aligned);
 assert.equal(retainedTrialVariant(variants,ref,'b'),b);
 const replaced={...aligned,url:'blob:new-a'};
 assert.deepEqual(rememberTrialVariant(variants,ref,replaced),[aligned]);
 assert.equal(retainedTrialVariant(variants,ref,'a'),replaced);
 assert.deepEqual(forgetTrialVariants(variants,ref),[b,replaced]);
 assert.equal(retainedTrialVariant(variants,ref,'a'),null);
});
test('the retained trial cache bounds distinct takes without discarding the most recent pair',()=>{
 const ref='GEN:1:1',variants=new Map(),trial=n=>({requestKey:String(n),url:'blob:'+n});
 rememberTrialVariant(variants,ref,trial(1),2);rememberTrialVariant(variants,ref,trial(2),2);
 assert.deepEqual(rememberTrialVariant(variants,ref,trial(3),2),[trial(1)]);
 assert.equal(retainedTrialVariant(variants,ref,'1'),null);
 assert.deepEqual(retainedTrialVariant(variants,ref,'2'),trial(2));
 assert.deepEqual(retainedTrialVariant(variants,ref,'3'),trial(3));
});
