import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {AUDIT_ORDINARY_IPA} from '../../../base44/shared/auditOrdinaryIpa.ts';
const code=readFileSync(new URL('../../../base44/functions/wordAuditEvidence/entry.ts',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace('export default async function(req)','async function handler(req)');
const js=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
function mock(ref,overrides={}){
  const url='https://example.test/recorded.mp3';
  const clip={ref:ref+':p999999',url,voice:'Ryan',audit_ipa:JSON.stringify(overrides)};
  const timing={ref,voice:'Ryan',words:[{text:'Paul',start:0,end:.5},{text:'Paul',start:.6,end:1}]};
  const db={entities:{TtsClip:{filter:async ()=>[{ref,url:'https://example.test/old.mp3'},clip]},AudioTiming:{filter:async()=>[timing]}}};
  const handler=new Function('createClientFromRequest','buildSsml','speechText','IPA_NAMES','WIKTIONARY_IPA','WIKTIONARY_ARCHAIC','WIKTIONARY_REVIEWED_NAMES','WIKTIONARY_GREEK_NAMES','AUDIT_ORDINARY_IPA',js+'\nreturn handler;')(
    ()=>({auth:{me:async()=>({id:'admin',role:'admin'})},asServiceRole:db}),
    ()=>'<speak><phoneme alphabet="ipa" ph="pɔːl">Paul</phoneme> <phoneme alphabet="ipa" ph="pɔːl">Paul</phoneme></speak>',text=>({text}),{},
    {paul:{ipa:'pɔːl',entry:'Paul',revision:1}}, {}, {}, {}, AUDIT_ORDINARY_IPA
  );
  return async body=>{const response=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({ref,text:'Paul Paul',recordingRef:clip.ref,url,...body})}));return {status:response.status,data:await response.json()};};
}
test('full-verse evidence reports distinct saved occurrences and current IPA without generating audio',async()=>{
  const call=mock('PHM:1:1',{'paul#2':'direct:Pawl'});
  const result=await call({mode:'verse'});
  assert.equal(result.status,200);
  assert.deepEqual(result.data.readings.map(x=>[x.occurrence,x.saved,x.current]),[[1,null,'pɔːl'],[2,'direct:Pawl','pɔːl']]);
  assert.equal(result.data.timing.words.length,2);
  assert.equal(result.data.readings[0].dictionary.ipa,'pɔːl');
  assert.equal((await call({mode:'verse',url:'https://example.test/old.mp3'})).status,409);
});
test('stanza references are not mistaken for recording revision suffixes',async()=>{
  const call=mock('PSA:119:h1',{'paul#1':'original:'});
  const result=await call({mode:'verse'});
  assert.equal(result.status,200);
  assert.equal(result.data.ref,'PSA:119:h1:p999999');
  assert.equal(result.data.timing.words.length,2);
  const word=await call({word:'paul',occurrence:1});
  assert.equal(word.data.savedOriginal,true);
  assert.equal(word.data.savedIpa,null);
});
test('lightweight override inspection is tied to the exact saved recording',async()=>{
 const call=mock('PHM:1:1',{'paul#2':'direct:Pawl','paul#1':'pɔːl'});
 const result=await call({mode:'overrides'});
 assert.equal(result.status,200);
 assert.equal(result.data.metadataAvailable,true);
 assert.deepEqual(result.data.overrides,{'paul#2':'direct:Pawl','paul#1':'pɔːl'});
 assert.equal(result.data.timing,undefined);
 assert.equal((await call({mode:'overrides',url:'https://example.test/old.mp3'})).status,409);
});

test('ordinary city IPA is a dictionary reference, not a recorded or synthesis override',async()=>{
 const call=mock('PHM:1:1');
 const result=await call({mode:'verse',text:'city'});
 assert.equal(result.status,200);
 assert.equal(result.data.readings[0].dictionary.ipa,'ˈsɪti');
 assert.equal(result.data.readings[0].saved,null);
 assert.equal(result.data.readings[0].current,null);
});
