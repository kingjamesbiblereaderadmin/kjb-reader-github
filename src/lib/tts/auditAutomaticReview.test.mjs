import test from 'node:test';
import assert from 'node:assert/strict';
import {automaticAuditReviewCards} from './auditAutomaticReview.js';
const ref='GEN:1:1';
const card=(word,n=1)=>({key:word+'|'+ref+'#'+n,row:{word,refs:[{ref,occurrence:n}]},index:0});
test('include flagged, saved IPA, respell, original, fix and draft occurrences without changing selection or state',()=>{
 const candidates=[card('mark'),card('mark',2),card('blessed'),card('cursed'),card('hast'),card('normal'),card('fix'),card('draft'),card('selected')];
 const marks={mark:{laterReviews:{[ref+'#2']:true}},blessed:{occurrences:{[ref+'#1']:{result:'fix',ipa:'blesɪd'}}},fix:{occurrences:{[ref+'#1']:{result:'fix'}}}};
 const evidence={metadataAvailable:true,overrides:{'cursed#1':'direct:cur-sed','hast#1':'original:'}};
 const before=JSON.stringify(marks);
 const out=automaticAuditReviewCards([candidates.at(-1)],candidates,marks,evidence,[],{[candidates[7].key]:'ipa'});
 assert.deepEqual(out.map(c=>c.key),[8,1,2,3,4,6,7].map(i=>candidates[i].key));
 assert.equal(out[0].automatic,undefined);
 assert.ok(out.slice(1).every(c=>c.automatic&&c.extra));
 assert.equal(JSON.stringify(marks),before);
});
test('does not duplicate selected or temporary cards; unverified metadata and ordinary passes are not overrides',()=>{
 const candidates=[card('hast'),card('pass'),card('trial')], selected={...candidates[0],key:'temporary|'+candidates[0].key};
 const out=automaticAuditReviewCards([selected],candidates,{pass:{allPassed:true}},{metadataAvailable:false,overrides:{pass:'direct:pas'}},[{word:'trial',occurrence:1,reading:'triəl'}]);
 assert.deepEqual(out.map(c=>c.key),[selected.key,candidates[2].key]);
});
