import test from 'node:test';
import assert from 'node:assert/strict';
import {seedTimingDraft,numericTimingDraft,endsFromOnsets,timingWords} from './auditManualTiming.js';
test('manual timing uses only printed words, preserving repeated occurrences; unresolved boundaries stay blank',()=>{
 const text="¶ [Bow] and bow; David¶s staff.";
 assert.deepEqual(timingWords(text),['Bow','and','bow',"David's",'staff']);
 const draft=seedTimingDraft(text,[{text:'bow',start:0,end:0.2},{text:'and',start:0.2,end:0.4},{text:'staff',start:1,end:1.2}]);
 assert.equal(draft[0].start,'');assert.equal(draft[2].start,'');assert.equal(draft[1].start,'0.200');assert.equal(draft[4].start,'1.000');
 assert.equal(numericTimingDraft(draft,2),null);
});
test('tap onsets plus explicit fill produces valid numeric intervals; order and bounds are required',()=>{
 const rows=[{text:'Bow',start:'0.100',end:''},{text:'and',start:'0.400',end:''},{text:'lead',start:'0.700',end:''}];
 const draft=endsFromOnsets(rows,1);
 assert.deepEqual(numericTimingDraft(draft,1),[{text:'Bow',start:0.1,end:0.4},{text:'and',start:0.4,end:0.7},{text:'lead',start:0.7,end:1}]);
 assert.equal(numericTimingDraft([{...draft[0],start:'0.5'},...draft.slice(1)],1),null);
 assert.equal(numericTimingDraft(draft,0.8),null);
});
