import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuditMediaQueue,AuditBatchPaused} from './auditMediaQueue.js';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('manual generation queued during a background stage runs before the next background stage',async()=>{
  const queue=createAuditMediaQueue(),order=[];
  let release,started;
  const began=new Promise(resolve=>{started=resolve;});
  const first=queue.run(async()=>{order.push('background 1');started();await new Promise(resolve=>{release=resolve;});},{priority:'background'});
  await began;
  const next=queue.run(()=>order.push('background 2'),{priority:'background'});
  const manual=queue.run(()=>order.push('manual'));
  release();
  await Promise.all([first,next,manual]);
  assert.deepEqual(order,['background 1','manual','background 2']);
});
test('protected verse waits without blocking manual generation; pausing cancels queued work',async()=>{
  const queue=createAuditMediaQueue();let blocked=true,paused=false,ran=false;
  const waiting=queue.run(()=>{ran=true;},{priority:'background',canRun:()=>!blocked,paused:()=>paused});
  const rejection=assert.rejects(waiting,AuditBatchPaused);
  await queue.run(()=>{assert.equal(ran,false);});
  paused=true;
  await rejection;
  assert.equal(ran,false);
  blocked=false;
  await queue.run(()=>{ran=true;},{priority:'background',canRun:()=>!blocked});
  assert.equal(ran,true);
});
