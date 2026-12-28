import test from 'node:test';
import assert from 'node:assert/strict';
import {lookupExactRecordedTiming} from './recordedTimingLookup.js';
test('chapter 3 with a shared MP3 looks up its own measured row, not the first ten aliases',async()=>{
 const calls=[],expected={ref:'MAT:3:chapter',audio_url:'same',words:[{text:'Chapter',start:.19,end:.67},{text:'3',start:.67,end:1.23}]};
 const entity={filter:async q=>{calls.push(q);return q.ref===expected.ref?[expected]:[];}};
 assert.equal(await lookupExactRecordedTiming(entity,expected.ref,'same'),expected);
 assert.deepEqual(calls,[{ref:'MAT:3:chapter',audio_url:'same'}]);
});
test('same-url chapter fallback checks that the spoken chapter number is identical',async()=>{
 const wrong={ref:'GEN:4:chapter',audio_url:'same'},correct={ref:'GEN:3:chapter',audio_url:'same'};
 const entity={filter:async q=>typeof q.ref==='object'?[wrong,correct]:[]};
 assert.equal(await lookupExactRecordedTiming(entity,'MAT:3:chapter','same'),correct);
 assert.equal(await lookupExactRecordedTiming(entity,'MAT:3:1','same'),null);
});
