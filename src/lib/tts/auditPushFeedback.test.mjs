import test from 'node:test';
import assert from 'node:assert/strict';
import {retainPushCards,pushMethod} from './auditPushFeedback.js';
test('a successful push keeps the filtered-out occurrence in its original card position until dismissed',()=>{
 const a={key:'a'},b={key:'b',index:2},c={key:'c'};
 const feedback={b:{card:b,position:1,scope:'current',phase:'success'}};
 assert.deepEqual(retainPushCards([a,c],feedback,'current').map(x=>x.key),['a','b','c']);
 assert.deepEqual(retainPushCards([a,b,c],feedback,'current'),[a,b,c]);
 assert.deepEqual(retainPushCards([a,c],feedback,'other'),[a,c]);
 assert.deepEqual(retainPushCards([a,c],{},'current'),[a,c]);
});
test('confirmation is attached to the correct apply method',()=>{
 assert.equal(pushMethod('pɔːl'),'ipa');
 assert.equal(pushMethod('original:'),'original');
 assert.equal(pushMethod('direct:Paul'),'respell');
});
test('a reused word key cannot replace the exact published occurrence with the next verse',()=>{
 const row={word:'paul',refs:[{ref:'A'},{ref:'B'}]};
 const card={key:'paul',row,index:0};
 const next={key:'paul',row,index:1};
 const result=retainPushCards([next],{a:{card,position:0,scope:'view',phase:'success'}},'view');
 assert.equal(result[0].index,0);assert.equal(result[0].retainedPush,true);
});
