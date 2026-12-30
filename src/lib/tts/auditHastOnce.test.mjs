import test from 'node:test';
import assert from 'node:assert/strict';
import {runHastOnce} from './auditHastOnce.js';
const v={ref:'GEN:3:11',book:'Genesis',chapter:3,verse:11,text:'Hast thou eaten?',occurrence:1};
const plan={done:0,total:1,remaining:[{ref:v.ref,targets:[v]}]};
const corrections=[{word:'hast',occurrence:1,reading:'hæst'}];
const base={audio:'exact',pendingToken:'pending',parent:'parent',corrections};
const timing={words:[{text:'Hast',start:0,end:0.2},{text:'thou',start:0.3,end:0.5},{text:'eaten',start:0.6,end:1}]};
const receipt={ref:v.ref,url:'https://example.com/clip.mp3',overrides:{'hast#1':'hæst'}};
const memory=()=>{let value;return{load:async()=>value,save:async v=>{value=v;},clear:async()=>{value=undefined;}};};
test('one-time run synthesizes, measures, publishes exact bytes, and only then saves audit fixes',async()=>{
  const calls=[],store=memory();
  const result=await runHastOnce({plan,store,delay:async()=>{},invoke:async p=>{calls.push(p.action);if(p.action==='synthesize')return base;if(p.action==='measure')return {...base,token:'signed',timing};assert.equal(p.audio,'exact');assert.equal(p.token,'signed');return receipt;},record:async (events)=>{calls.push('record');assert.equal(events[0].payload.ipa,'hæst');return true;}});
  assert.deepEqual(calls,['synthesize','measure','apply','record']);assert.equal(result.done,1);assert.equal(await store.load(),undefined);
});
test('invalid alignment cannot publish; resumed run reuses paid audio',async()=>{
  const store=memory(),calls=[];
  await assert.rejects(runHastOnce({plan,store,delay:async()=>{},invoke:async p=>{calls.push(p.action);return p.action==='synthesize'?base:{...base,token:'signed',timing:{words:[]}};},record:()=>{throw Error('must not mark');}}),/timestamps/);
  assert.deepEqual(calls,['synthesize','measure']);assert.equal((await store.load()).trial.audio,'exact');
  // The bad signed timing stays blocked, never republishes or silently buys audio.
  await assert.rejects(runHastOnce({plan,store,delay:async()=>{},invoke:async p=>{calls.push(p.action);return receipt;},record:()=>true}),/timestamps/);
  assert.deepEqual(calls,['synthesize','measure']);
});
test('publication receipt survives review save failure; retry saves marks without Azure or duplicate upload',async()=>{
  const store=memory(),calls=[];
  const invoke=async p=>{calls.push(p.action);return p.action==='synthesize'?base:p.action==='measure'?{...base,token:'signed',timing}:receipt;};
  await assert.rejects(runHastOnce({plan,store,invoke,delay:async()=>{},record:()=>false}),/audit marks/);
  const result=await runHastOnce({plan,store,invoke,delay:async()=>{},record:()=>true});
  assert.equal(result.done,1);assert.deepEqual(calls,['synthesize','measure','apply']);
});
