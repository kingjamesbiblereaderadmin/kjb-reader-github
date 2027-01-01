import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commonRpDraft,commonRpTarget,commonRpLabel} from './commonRpReference.js';
const load=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const scan=load('./commonRpBacktrack.json');
const old=load('./historicalDictionaryScan.json');
test('RP backtrack preserves exact corpus scope and labels all references',()=>{
  assert.deepEqual(Object.keys(scan.words),Object.keys(old.words));
  assert.equal(scan.totalWords,1678);
  assert.equal(scan.totalOccurrences,37543);
  let total=0,protectedCount=0;
  const summary={};
  for(const [word,e] of Object.entries(scan.words)){
    assert.equal(e.count,old.words[word].count,word);
    assert.equal(e.sectionCount,old.words[word].sectionCount,word);
    total+=e.count; protectedCount+=Number(e.protectedApproval);
    summary[e.kind]=(summary[e.kind]||0)+1;
    assert.ok(commonRpLabel(e),word);
    const ipas=[e.ipa,...Object.values(e.targets||{})].filter(Boolean);
    for(const ipa of ipas){
      assert.match(ipa,/^[a-z\u0250-\u02ff\u0300-\u036fæœθðŋɡːˈˌ]+$/u,word);
      assert.ok(ipa.length<=100,word);
      assert.ok(!/[A-Z/]/.test(ipa),word);
    }
    if(e.targets)assert.equal(Object.keys(e.targets).length,e.count,word);
    if(ipas.length)assert.match(e.source,/^https:\/\/en\.wiktionary\.org\//,word);
    if(['retain_original','context','absent'].includes(e.kind))assert.equal(commonRpTarget(e,'some#1'),'',word);
  }
  assert.equal(total,scan.totalOccurrences);
  assert.equal(protectedCount,434);
  assert.deepEqual(summary,scan.summary);
  assert.equal(scan.words.windeth.kind,'absent');
});
test('common received pronunciation uses contextual distinctions, not historical wind',()=>{
  for(const [word,ipa] of Object.entries({wind:'wɪnd',winds:'wɪndz',winding:'ˈwaɪndɪŋ',bowed:'baʊd',bowing:'ˈbaʊɪŋ',bows:'bəʊz',saith:'sɛθ',writest:'ˈraɪtɪst'}))
    assert.equal(scan.words[word].ipa,ipa,word);
  for(const word of ['read','bow','lead'])assert.equal(scan.words[word].kind,'context',word);
  assert.deepEqual(new Set(Object.values(scan.words.learned.targets)),new Set(['ˈlɜːnɪd','lɜːnd']));
  for(const word of ['close','use','refuse'])assert.deepEqual(scan.words[word].targets,old.words[word].targets);
});
test('reference drafts never replace saved or explicitly approved readings',()=>{
  const plain=scan.words.writest;
  assert.equal(commonRpDraft(plain,'GEN:1:1#1',false),'ˈraɪtɪst');
  assert.equal(commonRpDraft(plain,'GEN:1:1#1',true),'');
  assert.equal(commonRpDraft({...plain,protectedApproval:true},'GEN:1:1#1',false),'');
  const key=Object.keys(scan.words.close.targets)[0];
  assert.equal(commonRpDraft(scan.words.close,key,true),'');
  assert.equal(commonRpDraft(scan.words.close,key,false),scan.words.close.targets[key]);
  assert.equal(commonRpDraft(scan.words.read,'GEN:1:1#1',false),'');
});
