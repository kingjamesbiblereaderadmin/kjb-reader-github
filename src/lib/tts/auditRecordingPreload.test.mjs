import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecordingPreloader} from './auditRecordingPreload.js';

test('background preparation and Play reuse the same pending and completed saved recording lookup',async()=>{
  let calls=0,resolve;
  const recording={ref:'GEN:1:1:p11',url:'https://example.com/audio.mp3'};
  const store=createRecordingPreloader(()=>{calls++;return new Promise(done=>{resolve=done;});});
  const background=store.get('GEN:1:1'),play=store.get('GEN:1:1');
  assert.equal(background,play);
  await Promise.resolve();resolve(recording);
  assert.deepEqual(await play,recording);
  assert.deepEqual(await store.get('GEN:1:1'),recording);
  assert.equal(calls,1);
});
test('failed and missing preloads retry; saved revisions invalidate earlier and pending lookups',async()=>{
  let count=0,time=100;
  const store=createRecordingPreloader(async()=>{count++;if(count===1)throw Error('temporary');if(count===2)return null;return {ref:'GEN:1:1:p'+count};},{ttl:20,now:()=>time});
  await assert.rejects(store.get('GEN:1:1'),/temporary/);
  assert.equal(await store.get('GEN:1:1'),null);
  assert.equal((await store.get('GEN:1:1')).ref,'GEN:1:1:p3');
  time+=25;
  assert.equal((await store.get('GEN:1:1')).ref,'GEN:1:1:p4');
  const old=store.get('GEN:1:2');store.invalidate('GEN:1:2');
  const fresh=store.get('GEN:1:2');
  assert.notEqual(old,fresh);
  await old;
  assert.equal((await fresh).ref,'GEN:1:1:p6');
  assert.equal((await store.get('GEN:1:2')).ref,'GEN:1:1:p6');
});
