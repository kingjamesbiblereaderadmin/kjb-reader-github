import test from 'node:test';
import assert from 'node:assert/strict';
import {auditStage,prepareAuditTrial,matchingReplayableTrial,replayOrGenerateAuditTrial} from './auditTrialRequest.js';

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
