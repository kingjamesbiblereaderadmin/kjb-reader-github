import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeCtc,phonemesInRange,compareIpa} from './phonemeDecode.js';
test('CTC removes blanks and repeated frames but preserves repeated blank-separated phonemes',()=>{
 const ids=[0,1,1,0,1,2,2,0],logits=Float32Array.from(ids.flatMap(i=>[0,1,2].map(k=>k===i?10:0)));
 const tokens=decodeCtc(logits,ids.length,3,{0:'<pad>',1:'b',2:'aʊ'});
 assert.equal(phonemesInRange(tokens,0,1),'b b aʊ');
 assert.equal(phonemesInRange(tokens,.075,.15),'b aʊ');
});
test('comparison ignores stress and IPA spelling variants but distinguishes vowels',()=>{
 assert.equal(compareIpa('b aʊ','ˈbaʊ'),'similar');
 assert.equal(compareIpa('b əʊ','baʊ'),'different');
 assert.equal(compareIpa('','baʊ'),'unknown');
});
