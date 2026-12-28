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

test('CTC retains actual emission confidence and strongest frame, excluding delimiters',()=>{
 const logits=Float32Array.from([3,0,0, 0,1,0, 0,10,0, 0,0,9]);
 const tokens=decodeCtc(logits,4,3,{0:'<pad>',1:'s',2:'|'});
 assert.equal(tokens.length,1);assert.equal(tokens[0].token,'s');
 assert.ok(tokens[0].confidence>.95);assert.ok(Math.abs(tokens[0].peak-.05)<1e-9);
});
test('boundary alignment recovers an observed onset in the gap without stealing adjacent phonemes',async()=>{
 const {alignPhonemeTokens}=await import('./phonemeDecode.js');
 const clock=[.25,.66,.96];clock.starts=[0,.36,.73];
 const tokens=[{token:'ð',start:.05,end:.1},{token:'ə',start:.14,end:.2},{token:'s',start:.30,end:.34},{token:'ɪ',start:.38,end:.43},{token:'t',start:.45,end:.50},{token:'i',start:.52,end:.63},{token:'w',start:.75,end:.8}];
 const result=alignPhonemeTokens(clock,tokens,1);
 assert.equal(result.get(0).tokens.map(t=>t.token).join(''),'ðə');
 assert.equal(result.get(1).tokens.map(t=>t.token).join(''),'sɪti');
 assert.equal(result.get(1).boundaryAdjusted,true);
 assert.equal(result.get(2).tokens.map(t=>t.token).join(''),'w');
});
test('a genuinely ambiguous boundary sound is not assigned to both words; low confidence is flagged',async()=>{
 const {alignPhonemeTokens}=await import('./phonemeDecode.js');
 const clock=[.4,.9];clock.starts=[0,.5];
 const result=alignPhonemeTokens(clock,[{token:'n',start:.43,end:.47},{token:'ɪ',start:.55,end:.6,confidence:.35}],1);
 assert.equal(result.get(0).tokens.length,0);assert.equal(result.get(1).tokens.length,1);
 assert.equal(result.get(0).uncertain,true);assert.equal(result.get(1).uncertain,true);
});
test('different acoustic estimate preserves the UK reference without inventing a phone or approving a change',async()=>{
 const {mergeAuditIpaEstimate}=await import('./phonemeDecode.js');
 const value=mergeAuditIpaEstimate({ipa:'ˈsɪti',source:'Wiktionary IPA (reference)'},{ipa:'ɪɾi'});
 assert.equal(value.ipa,'ɪɾi');assert.equal(value.referenceIpa,'ˈsɪti');assert.equal(value.uncertain,true);
 assert.equal(mergeAuditIpaEstimate({ipa:'ˈsɪti'},{ipa:'sɪti'}).uncertain,false);
});
