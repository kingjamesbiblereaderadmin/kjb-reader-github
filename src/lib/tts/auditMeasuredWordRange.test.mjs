import test from 'node:test';
import assert from 'node:assert/strict';
import {measuredWordRange} from './auditMeasuredWordRange.js';
const timing={words:[{text:'love',start:0.1,end:0.4},{text:'love',start:0.7,end:1.1},{text:'thee',start:1.4,end:1.8}]};
test('exact repeated word replay isolates the chosen occurrence, not the first identical spelling',()=>{
 const text='Love, love thee.';
 const first=measuredWordRange({text,start:0,end:4},timing,2),second=measuredWordRange({text,start:6,end:10},timing,2);
 assert.deepEqual([first.start,first.end,first.index],[0.1,0.4,0]);
 assert.deepEqual([second.start,second.end,second.index],[0.7,1.1,1]);
});
test('word replay does not invent separate timestamps for joined recognised words',()=>{
 const timing={words:[{text:'roundabout',start:0,end:1},{text:'thee',start:1.1,end:1.4}]};
 assert.throws(()=>measuredWordRange({text:'Round about thee.',start:6,end:11},timing,2),/no separate measured timestamp/);
 assert.throws(()=>measuredWordRange({text:'Love.',start:0,end:4},{words:[]},1),/no separate measured timestamp/);
});
