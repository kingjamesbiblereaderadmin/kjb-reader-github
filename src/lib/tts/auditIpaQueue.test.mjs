import test from 'node:test';
import assert from 'node:assert/strict';
import {auditIpaJob,orderAuditIpaJobs,nextAuditIpaJob,auditIpaQueueCounts,rememberAuditIpaResult} from './auditIpaQueue.js';
import {ipaDeadline} from './ipaDeadline.js';
const unit=(ref)=>({ref,text:'The word.'});
const entry=(ref,groupKey=ref,revision='',take=null)=>({...auditIpaJob(unit(ref),revision,take),groupKey});

test('all displayed units are queued once in reading order; focused unit is first',()=>{
 const jobs=orderAuditIpaJobs([entry('GEN:1:1','wordA'),entry('GEN:1:2','wordB'),entry('GEN:1:1','wordC'),entry('GEN:1:3','wordD')],'wordD');
 assert.deepEqual(jobs.map(j=>j.unit.ref),['GEN:1:3','GEN:1:1','GEN:1:2']);
 const done=new Map([[jobs[0].key,{rows:[{ipa:'a'}]}]]);
 assert.equal(nextAuditIpaJob(jobs,done).unit.ref,'GEN:1:1');
 assert.deepEqual(auditIpaQueueCounts(jobs,done),{total:3,checked:1,detected:1,unavailable:0});
});
test('trial, saved revision, and pending timing have distinct identities',()=>{
 const saved=entry('GEN:1:1'),revised=entry('GEN:1:1','revision','https://new.mp3');
 const waiting=entry('GEN:1:1','pending','',{trial:true});
 const pending=entry('GEN:1:1','trial','',{trial:true,url:'blob:take'});
 const timed=entry('GEN:1:1','timed','',{trial:true,url:'blob:take',timing:{words:[]}});
 assert.equal(new Set([saved,revised,waiting,pending,timed].map(x=>x.key)).size,5);
 assert.equal(nextAuditIpaJob([waiting,pending],new Map()).key,pending.key);
});
test('failure counts as checked while current results are never evicted',()=>{
 const a=entry('GEN:1:1'),b=entry('GEN:1:2'),c=entry('GEN:1:3');
 let cache=new Map([[a.key,{phase:'error'}],[b.key,{rows:[{ipa:'x'}]}]]);
 cache=rememberAuditIpaResult(cache,c.key,{rows:[]},new Set([a.key,c.key]),2);
 assert.equal(cache.has(a.key),true);assert.equal(cache.has(b.key),false);
 assert.deepEqual(auditIpaQueueCounts([a,c],cache),{total:2,checked:2,detected:0,unavailable:2});
});
test('metadata deadlines reject a stalled lookup and stop on cancellation',async()=>{
 let aborted=false;
 await assert.rejects(ipaDeadline('Lookup',5,null,signal=>new Promise(()=>signal.addEventListener('abort',()=>aborted=true))),/timed out/);
 assert.equal(aborted,true);
 const controller=new AbortController();
 const pending=ipaDeadline('Lookup',100,controller.signal,()=>new Promise(()=>{}));
 controller.abort();await assert.rejects(pending,/cancelled/);
 assert.equal(await ipaDeadline('Lookup',50,null,()=>Promise.resolve(42)),42);
});
