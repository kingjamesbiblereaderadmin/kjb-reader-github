import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeCtc,phonemesInRange,compareIpa,normalizePhonemeAudio} from './phonemeDecode.js';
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

test('raw model input is standardized independently of volume and DC offset',()=>{
  const a=normalizePhonemeAudio(Float32Array.of(.1,.2,.3));
  const b=normalizePhonemeAudio(Float32Array.of(.3,.5,.7));
  assert.ok(Math.abs(a.reduce((x,y)=>x+y,0))<1e-5);
  assert.ok(a.every((v,i)=>Math.abs(v-b[i])<.001));
  assert.deepEqual([...normalizePhonemeAudio(Float32Array.of(0,0))],[0,0]);
});
