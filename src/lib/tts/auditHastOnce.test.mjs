import test from 'node:test';
import assert from 'node:assert/strict';
import {runHastOnce} from './auditHastOnce.js';
const v={ref:'GEN:3:11',book:'Genesis',chapter:3,verse:11,text:'Hast thou eaten?',occurrence:1};
const plan={done:0,total:1,remaining:[{ref:v.ref,targets:[v]}]};
const corrections=[{word:'hast',occurrence:1,reading:'hæst'}];
const base={audio:'exact',pendingToken:'pending',parent:'parent',corrections};
const timing={words:[{text:'Hast',start:0,end:0.2},{text:'thou',start:0.3,end:0.5},{text:'eaten',start:0.6,end:1}]};
const receipt={ref:v.ref,url:'https://example.com/clip.mp3',overrides:{'hast#1':'hæst'}};
const memory=()=>{let value,notes=[];return{loadNotes:async()=>notes,saveNotes:async v=>{notes=[...v];},load:async()=>value,save:async v=>{value=v;},clear:async()=>{value=undefined;}};};
test('one-time run synthesizes, measures, publishes exact bytes, and only then saves audit fixes',async()=>{
  const calls=[],store=memory();
  const result=await runHastOnce({plan,store,delay:async()=>{},invoke:async p=>{calls.push(p.action);if(p.action==='synthesize')return base;if(p.action==='measure')return {...base,token:'signed',timing};assert.equal(p.audio,'exact');assert.equal(p.token,'signed');return receipt;},record:async (events)=>{calls.push('record');assert.equal(events[0].payload.ipa,'hæst');return true;}});
  assert.deepEqual(calls,['synthesize','measure','apply','record']);assert.equal(result.done,1);assert.equal(await store.load(),undefined);
});
test('unmappable timings are recorded, never published, and do not block the next verse',async()=>{
  const store=memory(),calls=[],v2={...v,ref:'GEN:3:12',verse:12};
  const nextPlan={...plan,total:2,remaining:[...plan.remaining,{ref:v2.ref,targets:[v2]}]};
  const invoke=async p=>{calls.push(p.ref+':'+p.action);return p.action==='synthesize'?base:p.action==='measure'?{...base,token:'signed',timing:p.ref===v.ref?{words:[]}:timing}:{...receipt,ref:v2.ref};};
  const result=await runHastOnce({plan:nextPlan,store,delay:async()=>{},invoke,record:events=>{assert.equal(events[0].payload.verse.ref,v2.ref);return true;}});
  assert.equal(result.done,1);assert.equal(result.notes[0].ref,v.ref);assert.match(result.notes[0].reason,/timestamps/);
  assert.deepEqual(calls,[v.ref+':synthesize',v.ref+':measure',v2.ref+':synthesize',v2.ref+':measure',v2.ref+':apply']);
  const resumed=await runHastOnce({plan:{...plan,done:1,total:2},store,delay:async()=>{},invoke:()=>{throw Error('must not retry skipped verse');},record:()=>false});
  assert.equal(resumed.notes.length,1);assert.equal(resumed.done,1);
});
test('unmappable printed token is noted without publishing, while quota failure still stops',async()=>{
  const store=memory();
  const result=await runHastOnce({plan,store,delay:async()=>{},invoke:()=>({error:'"hast" cannot be mapped safely from the printed verse to the spoken tokens. No audio was generated.'}),record:()=>false});
  assert.equal(result.done,0);assert.deepEqual(result.notes[0].occurrences,[1]);
  await assert.rejects(runHastOnce({plan,store:memory(),delay:async()=>{},invoke:()=>({error:'Azure synthesis failed: 429'}),record:()=>false}),/429/);
});
test('publication receipt survives review save failure; retry saves marks without Azure or duplicate upload',async()=>{
  const store=memory(),calls=[];
  const invoke=async p=>{calls.push(p.action);return p.action==='synthesize'?base:p.action==='measure'?{...base,token:'signed',timing}:receipt;};
  await assert.rejects(runHastOnce({plan,store,invoke,delay:async()=>{},record:()=>false}),/audit marks/);
  const result=await runHastOnce({plan,store,invoke,delay:async()=>{},record:()=>true});
  assert.equal(result.done,1);assert.deepEqual(calls,['synthesize','measure','apply']);
});
test('manual edits to completed verses are not overwritten on a resumed one-time batch',async()=>{
  const store=memory();let ledger=[];
  store.loadCompleted=async()=>ledger;
  store.saveCompleted=async data=>{ledger=data;};
  const invoke=async p=>p.action==='synthesize'?base:p.action==='measure'?{...base,token:'signed',timing}:receipt;
  const result=await runHastOnce({plan,store,invoke,delay:async()=>{},record:()=>true});
  assert.equal(result.done,1);assert.deepEqual(ledger,[v.ref]);
  let called=false;
  const resumed=await runHastOnce({plan,store,delay:async()=>{},invoke:()=>{called=true;throw Error('must not replace manual edit');},record:()=>false});
  assert.equal(resumed.done,1);assert.equal(called,false);
});
test('a newer manual publication causes a deferred conflict rather than replacing its audio',async()=>{
  const store=memory();
  const result=await runHastOnce({plan,store,delay:async()=>{},invoke:p=>{if(p.action==='synthesize')return base;if(p.action==='measure')return {...base,token:'signed',timing};throw Object.assign(Error('Verse changed'),{response:{status:409}});},record:()=>false});
  assert.equal(result.done,0);assert.equal(result.notes[0].kind,'conflict');assert.equal(await store.load(),undefined);
});
