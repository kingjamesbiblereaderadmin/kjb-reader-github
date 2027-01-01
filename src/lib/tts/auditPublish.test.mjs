import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const code = (readFileSync(new URL('../../../base44/shared/auditTrialEngine.ts', import.meta.url),'utf8')+'\n'+readFileSync(new URL('../../../base44/functions/testPronunciation/entry.ts', import.meta.url),'utf8'))
  .replace(/^import .*;\n/gm,'').replace('export default async function(req: Request)','async function handler(req: Request)').replace('export async function runAuthorizedAuditTrial','async function runAuthorizedAuditTrial');
const js = ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
const referenceCode=readFileSync(new URL('../../../base44/shared/auditReferenceTiming.ts',import.meta.url),'utf8');
const referenceJs=ts.transpileModule(referenceCode,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const referenceHelpers={};
new Function('exports',referenceJs)(referenceHelpers);
function mock({failTiming=false,throttleOnce=false,markup=null,uniqueAudio=false,referenceResponse=null,heardWords=null}={}) {
  let measuredCount=0;
  const published = [];
  const uploaded = [];
  const timings = [];
  const spoken = [];
  const db = {entities:{TtsClip:{filter:async ({ref})=>published.filter(x=>x.ref===ref).slice().reverse(),create:async row=>{published.push(row);return row;}},AudioTiming:{create:async row=>{timings.push(row);return row;}}},
    integrations:{Core:{UploadPublicFile:async ({file})=>{uploaded.push(new Uint8Array(await file.arrayBuffer()));return {file_url:'https://example.test/'+file.name};}}}};
  const handler = new Function('createClientFromRequest','secrets','buildSsml','speechText','IPA_NAMES','fetch','measureRecordedWords','respellToIpa','checkedAuditIntervals','checkedAssessmentWav','assessAuditReference',js+'\nreturn handler;')(
    ()=>({auth:{me:async()=>({id:'admin-1',role:'admin'})},asServiceRole:db}),
    {get:()=> 'test-only-secret'},
    markup|| (text=>'<speak><voice>'+text+'</voice></speak>'),
    text=>({text}),{},
    async (_url,options)=>{spoken.push(options.body);return new Response(new Uint8Array([1,2,3,uniqueAudio?spoken.length:4]));},
    async (row,_key,bytes)=>{
      if(failTiming)throw new Error('Alignment failed');
      if(throttleOnce&&++measuredCount===1)throw Object.assign(new Error('Word timestamp service: 429'),{status:429});
      const audio_hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
      return {ref:row.ref.replace(/:p999999$/,''),chapter_key:row.ref.split(':').slice(0,2).join(':'),voice:row.voice,audio_hash,audio_url:'',duration:1,words:heardWords?heardWords.map((text,i)=>({text,start:i/heardWords.length,end:(i+1)/heardWords.length})):[{text:'Bow',start:0,end:0.3},{text:'and',start:0.3,end:0.5},{text:'lead',start:0.5,end:1}]};
    },
    value=>value==='E-nos'?'ˈenəs':'baʊ',
    referenceHelpers.checkedAuditIntervals,referenceHelpers.checkedAssessmentWav,
    async (text,wav)=>referenceHelpers.referenceAssessmentIntervals(text,wav.duration,referenceResponse)
  );
  const call = async body => {
    const response = await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify(body)}));
    return {status:response.status,data:await response.json()};
  };
  return {call,published,uploaded,spoken,timings};
}
const base={ref:'GEN:1:1',text:'Bow and lead.',word:'bow',ipa:'baʊ'};
test('initial trial is not a publication; apply reuses exact bytes without Azure',async()=>{
  const {call,published,uploaded,spoken,timings}=mock();
  const tried=await call(base);
  assert.equal(tried.status,200);
  assert.equal(published.length,0);
  assert.equal(spoken.length,1);
  const p={...base,action:'apply',audio:tried.data.audio,token:tried.data.token,parent:tried.data.parent,timing:tried.data.timing};
  assert.equal((await call({...p,ref:'GEN:1:2'})).status,400);
  assert.equal((await call({...p,audio:'AAAA'})).status,400);
  assert.equal((await call({...p,timing:{...p.timing,duration:99}})).status,400);
  assert.equal(published.length,0);
  const applied=await call(p);
  assert.equal(applied.status,200);
  assert.equal(spoken.length,1);
  assert.deepEqual([...uploaded[0]],[1,2,3,4]);
  assert.equal(published[0].ref,'GEN:1:1:p999999');
  assert.equal(published[0].timing_version,1);
  assert.equal(timings[0].audio_url,published[0].url);
  assert.equal(JSON.parse(published[0].audit_ipa)['bow#1'],'baʊ');
  assert.equal((await call(p)).status,200);
  assert.equal(uploaded.length,1);
});
test('normal playback without IPA is rejected before synthesis',async()=>{
  const {call,spoken}=mock();
  assert.equal((await call({...base,ipa:''})).status,400);
  assert.equal(spoken.length,0);
});

test('target only the second repeated word; proof cannot be used for first occurrence',async()=>{
 const {call,published,spoken}=mock();
 const request={...base,text:'Bow and bow.',occurrence:2};
 const trial=await call(request);
 assert.equal(trial.status,200);
 assert.match(spoken[0],/Bow and <phoneme alphabet="ipa" ph="baʊ">bow<\/phoneme>/);
 const apply={...request,action:'apply',audio:trial.data.audio,token:trial.data.token,parent:trial.data.parent,timing:trial.data.timing};
 assert.equal((await call({...apply,occurrence:1})).status,400);
 assert.equal((await call(apply)).status,200);
 assert.equal(JSON.parse(published[0].audit_ipa)['bow#2'],'baʊ');
 assert.equal(spoken.length,1);
 await new Promise(r=>setTimeout(r,1050));
 const next=await call({...request,occurrence:1,ipa:'bəʊ'});
 assert.equal(next.status,200);
 assert.match(spoken[1],/<phoneme alphabet="ipa" ph="bəʊ">Bow<\/phoneme> and <phoneme alphabet="ipa" ph="baʊ">bow<\/phoneme>/);
});
test('ambiguous repeated word without occurrence rejected, hyphenated tokens are not substrings',async()=>{
 const {call,spoken}=mock();
 assert.equal((await call({...base,text:'Bow bow.'})).status,400);
 const trial=await call({...base,text:'Bow and bow-string.',occurrence:1});
 assert.equal(trial.status,200);
 assert.match(spoken[0],/and bow-string/);
});

test('direct spelling keeps exact dashes, capitals and apostrophes; later IPA retains it',async()=>{
 const {call,published,spoken,timings}=mock();
 const request={ref:'GEN:5:6',text:"Enos and bow.",word:'enos',directRespell:"E-nos"};
 const trial=await call(request);
 assert.equal(trial.status,200);
 assert.match(spoken[0],/<sub alias="E-nos">Enos<\/sub>/);
 assert.equal(trial.data.ipa,'');
 assert.equal(trial.data.directRespell,'E-nos');
 const apply={...request,action:'apply',audio:trial.data.audio,token:trial.data.token,parent:trial.data.parent,timing:trial.data.timing};
 assert.equal((await call({...apply,directRespell:"En-os"})).status,400);
 assert.equal((await call(apply)).status,200);
 assert.equal(JSON.parse(published[0].audit_ipa)['enos#1'],'direct:E-nos');
 assert.equal(timings.length,1);
 await new Promise(r=>setTimeout(r,1050));
 const next=await call({ref:request.ref,text:request.text,word:'bow',ipa:'bəʊ'});
 assert.equal(next.status,200);
 assert.match(spoken[1],/<sub alias="E-nos">Enos<\/sub>/);
 assert.match(spoken[1],/<phoneme alphabet="ipa" ph="bəʊ">bow<\/phoneme>/);
});
test('alignment failure cannot create a published recording',async()=>{
 const {call,published,timings}=mock({failTiming:true});
 const trial=await call(base);
 assert.equal(trial.status,500);
 assert.equal(published.length,0);
 assert.equal(timings.length,0);
});

test('throttled timestamps keep exact trial audio and retry without synthesising again',async()=>{
  const {call,published,spoken,timings}=mock({throttleOnce:true});
  const tried=await call(base);
  assert.equal(tried.status,200);
  assert.equal(tried.data.timingPending,true);
  assert.ok(tried.data.pendingToken);
  assert.equal(tried.data.token,undefined);
  assert.equal(spoken.length,1);
  const retry={...base,action:'measure',audio:tried.data.audio,token:tried.data.pendingToken,parent:tried.data.parent};
  assert.equal((await call({...retry,audio:'AAAA'})).status,400);
  assert.equal((await call({...retry,action:'apply'})).status,400);
  const measured=await call(retry);
  assert.equal(measured.status,200);
  assert.ok(measured.data.token);
  assert.equal(measured.data.audio,tried.data.audio);
  assert.equal(spoken.length,1);
  const applied=await call({...base,action:'apply',audio:measured.data.audio,token:measured.data.token,parent:measured.data.parent,timing:measured.data.timing});
  assert.equal(applied.status,200);
  assert.equal(published.length,1);assert.equal(timings.length,1);assert.equal(spoken.length,1);
});

test('original spelling removes only the selected IPA wrapper and keeps a previously saved respell',async()=>{
  const {call,published,spoken}=mock({markup:text=>'<speak><voice><phoneme alphabet="ipa" ph="pɔːl">Paul</phoneme> and fellowlabourer.</voice></speak>'});
  const base={ref:'PHM:1:1',text:'Paul and fellowlabourer.',word:'fellowlabourer',directRespell:'fellow-labourer'};
  const first=await call(base);
  assert.equal(first.status,200);
  assert.equal((await call({...base,action:'apply',audio:first.data.audio,token:first.data.token,parent:first.data.parent,timing:first.data.timing})).status,200);
  await new Promise(r=>setTimeout(r,1050));
  const request={ref:base.ref,text:base.text,word:'paul',occurrence:1,original:true};
  const original=await call(request);
  assert.equal(original.status,200);
  assert.equal(original.data.original,true);
  assert.match(spoken[1],/<voice>Paul and <sub alias="fellow-labourer">fellowlabourer<\/sub>/);
  assert.equal((await call({...request,action:'apply',audio:original.data.audio,token:original.data.token,parent:original.data.parent,timing:original.data.timing})).status,200);
  assert.equal(JSON.parse(published[1].audit_ipa)['paul#1'],'original:');
  assert.equal(JSON.parse(published[1].audit_ipa)['fellowlabourer#1'],'direct:fellow-labourer');
});

test('regenerate whole verse keeps approved overrides, measures the exact new take and does not create a word override',async()=>{
 const {call,published,spoken,timings}=mock({uniqueAudio:true});
 const initial=await call(base);
 assert.equal(initial.status,200);
 assert.equal((await call({...base,action:'apply',audio:initial.data.audio,token:initial.data.token,parent:initial.data.parent,timing:initial.data.timing})).status,200);
 await new Promise(r=>setTimeout(r,1050));
 const request={ref:base.ref,text:base.text,regenerate:true};
 assert.equal((await call({...request,word:'bow',ipa:'baʊ'})).status,400);
 const trial=await call(request);
 assert.equal(trial.status,200);
 assert.equal(trial.data.regenerate,true);
 assert.equal(trial.data.ipa,'');
 assert.equal(spoken.length,2);
 assert.match(spoken[1],/<phoneme alphabet="ipa" ph="baʊ">Bow<\/phoneme>/);
 assert.equal(published.length,1);
 const apply={...request,action:'apply',audio:trial.data.audio,token:trial.data.token,parent:trial.data.parent,timing:trial.data.timing};
 assert.equal((await call({...apply,regenerate:false,word:'bow',ipa:'baʊ'})).status,400);
 assert.equal((await call({...apply,timing:{...trial.data.timing,duration:99}})).status,400);
 assert.equal((await call(apply)).status,200);
 assert.equal(published.length,2);
 assert.equal(timings.length,2);
 const last=published.at(-1);
 assert.deepEqual(JSON.parse(last.audit_ipa),{'bow#1':'baʊ'});
 assert.equal(last.voice,'en-GB-Ryan:DragonHDLatestNeural');
 assert.equal(timings.at(-1).audio_url,last.url);
 assert.equal(spoken.length,2);
});
test('whole-verse regeneration does not require an IPA; a throttled timestamp retry reuses the same audio',async()=>{
 const {call,published,spoken}=mock({throttleOnce:true});
 const request={ref:'GEN:1:2',text:'Bow and lead.',regenerate:true};
 const trial=await call(request);
 assert.equal(trial.status,200);
 assert.ok(trial.data.pendingToken);
 const measured=await call({...request,action:'measure',audio:trial.data.audio,token:trial.data.pendingToken,parent:trial.data.parent});
 assert.equal(measured.status,200);
 assert.equal(spoken.length,1);
 const result=await call({...request,action:'apply',audio:measured.data.audio,token:measured.data.token,parent:measured.data.parent,timing:measured.data.timing});
 assert.equal(result.status,200);
 assert.deepEqual(JSON.parse(published[0].audit_ipa),{});
});

test('combined trial sends both exact word occurrences in one take and publishes one timing with both overrides',async()=>{
 const {call,published,spoken,timings}=mock();
 const request={ref:'PHM:1:1',text:'Paul and Timothy.',corrections:[{word:'paul',occurrence:1,ipa:'pɔːl'},{word:'timothy',occurrence:1,directRespell:'TIM-uh-thee'}]};
 const result=await call(request);
 assert.equal(result.status,200);
 assert.equal(result.data.corrections.length,2);
 assert.equal(published.length,0);
 assert.equal(spoken.length,1);
 assert.match(spoken[0],/<phoneme alphabet="ipa" ph="pɔːl">Paul<\/phoneme>/);
 assert.match(spoken[0],/<sub alias="TIM-uh-thee">Timothy<\/sub>/);
 const apply={...request,action:'apply',audio:result.data.audio,token:result.data.token,parent:result.data.parent,timing:result.data.timing};
 assert.equal((await call({...apply,corrections:[request.corrections[0]]})).status,400);
 assert.equal((await call({...apply,corrections:[request.corrections[0],request.corrections[0]]})).status,400);
 assert.equal((await call(apply)).status,200);
 assert.equal(spoken.length,1);
 assert.equal(timings.length,1);
 assert.deepEqual(JSON.parse(published[0].audit_ipa),{'paul#1':'pɔːl','timothy#1':'direct:TIM-uh-thee'});
});


test('single-word correction uses the same signed verse regenerate and push workflow',async()=>{
 const {call,spoken,published,timings}=mock();
 const request={ref:'GEN:5:6',text:'Enos and bow.',corrections:[{word:'enos',occurrence:1,directRespell:'E-nos'}]};
 const trial=await call(request);
 assert.equal(trial.status,200);
 assert.match(spoken[0],/<sub alias="E-nos">Enos<\/sub>/);
 assert.deepEqual(trial.data.corrections,[{word:'enos',occurrence:1,reading:'direct:E-nos'}]);
 const result=await call({...request,action:'apply',audio:trial.data.audio,token:trial.data.token,parent:trial.data.parent,timing:trial.data.timing});
 assert.equal(result.status,200);
 assert.equal(spoken.length,1);
 assert.equal(timings.length,1);
 assert.equal(JSON.parse(published[0].audit_ipa)['enos#1'],'direct:E-nos');
});

test('split synthesis returns signed audio before measuring; apply blocked until exact audio is measured',async()=>{
 const {call,spoken,published,timings}=mock();
 const request={ref:'GEN:1:2',text:'Bow and lead.',corrections:[{word:'bow',occurrence:1,original:true}]};
 const initial=await call({...request,action:'synthesize'});
 assert.equal(initial.status,200);
 assert.ok(initial.data.audio);assert.ok(initial.data.pendingToken);assert.equal(initial.data.token,undefined);
 assert.equal(spoken.length,1);assert.equal(published.length,0);
 const pending={...request,audio:initial.data.audio,token:initial.data.pendingToken,parent:initial.data.parent};
 assert.equal((await call({...pending,action:'apply'})).status,400);
 const measured=await call({...pending,action:'measure'});
 assert.equal(measured.status,200);assert.ok(measured.data.token);
 assert.equal(measured.data.audio,initial.data.audio);assert.equal(spoken.length,1);
 const applied=await call({...request,action:'apply',audio:measured.data.audio,token:measured.data.token,parent:measured.data.parent,timing:measured.data.timing});
 assert.equal(applied.status,200);assert.equal(spoken.length,1);assert.equal(timings.length,1);
});

test('split workflow keeps the paid audio for any timestamp failure',async()=>{
 const {call,spoken,published}=mock({failTiming:true});
 const request={ref:'GEN:1:2',text:'Bow and lead.',regenerate:true};
 const initial=await call({...request,action:'synthesize'});
 assert.equal(initial.status,200);
 const measured=await call({...request,action:'measure',audio:initial.data.audio,token:initial.data.pendingToken,parent:initial.data.parent});
 assert.equal(measured.status,200);assert.ok(measured.data.pendingToken);
 assert.equal(measured.data.token,undefined);assert.equal(measured.data.audio,initial.data.audio);
 assert.match(measured.data.timingError,/Alignment failed/);
 assert.equal(spoken.length,1);assert.equal(published.length,0);
});

const manualIntervals=[{text:'Bow',start:0,end:0.3},{text:'and',start:0.3,end:0.5},{text:'lead',start:0.5,end:1}];
test('manual alignment needs confirmation, exact trial proof, complete ordered word bounds; publishing never resynthesizes',async()=>{
 const {call,spoken,published,timings}=mock({failTiming:true});
 const request={ref:'GEN:1:1',text:'Bow and lead.',regenerate:true};
 const initial=await call({...request,action:'synthesize'});
 const payload={...request,action:'align-manual',audio:initial.data.audio,token:initial.data.pendingToken,parent:initial.data.parent,manualWords:manualIntervals,manualDuration:1,confirmed:true};
 for(const invalid of [{confirmed:false},{manualWords:manualIntervals.slice(0,2)},{manualWords:[...manualIntervals.slice(0,2),{...manualIntervals[2],start:0.1}]},{manualDuration:0.8},{audio:'AAAA'},{ref:'GEN:1:2'}]){
   assert.equal((await call({...payload,...invalid})).status,400);
 }
 const result=await call(payload);
 assert.equal(result.status,200);assert.ok(result.data.token);assert.equal(result.data.timing.alignment_source,'manual_review');
 assert.equal(published.length,0);assert.equal(spoken.length,1);
 const apply={...request,action:'apply',audio:result.data.audio,token:result.data.token,parent:result.data.parent,timing:result.data.timing};
 assert.equal((await call({...apply,timing:{...apply.timing,alignment_source:'azure_reference'}})).status,400);
 assert.equal((await call(apply)).status,200);
 assert.equal(timings[0].alignment_source,'manual_review');assert.equal(spoken.length,1);
 assert.equal((await call(payload)).status,409);
});
function wavOneSecond(){
 const bytes=new Uint8Array(32044),v=new DataView(bytes.buffer);
 for(const [n,tag] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])for(let i=0;i<4;i++)bytes[n+i]=tag.charCodeAt(i);
 v.setUint32(4,bytes.length-8,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,32000,true);
 return Buffer.from(bytes).toString('base64');
}
const assessment={RecognitionStatus:'Success',NBest:[{Words:manualIntervals.map(w=>({Word:w.text,Offset:w.start*1e7,Duration:(w.end-w.start)*1e7,PronunciationAssessment:{ErrorType:'None'}}))}]};
test('reference assessment refuses omission/insertion, signs complete measured reference and does not synthesize',async()=>{
 const request={ref:'GEN:1:1',text:'Bow and lead.',regenerate:true};
 const {call,spoken,published,timings}=mock({referenceResponse:assessment});
 const initial=await call({...request,action:'synthesize'});
 const payload={...request,action:'align-reference',audio:initial.data.audio,token:initial.data.pendingToken,parent:initial.data.parent,wav:wavOneSecond()};
 assert.equal((await call({...payload,wav:'AAAA'})).status,400);
 const result=await call(payload);
 assert.equal(result.status,200);assert.ok(result.data.token);assert.equal(result.data.timing.alignment_source,'azure_reference');assert.equal(spoken.length,1);assert.equal(published.length,0);
 assert.equal((await call({...request,action:'apply',audio:result.data.audio,token:result.data.token,parent:result.data.parent,timing:result.data.timing})).status,200);
 assert.equal(timings[0].alignment_source,'azure_reference');
 const omitted=structuredClone(assessment);omitted.NBest[0].Words[1].PronunciationAssessment.ErrorType='Omission';
 assert.equal(referenceHelpers.referenceAssessmentIntervals(request.text,1,omitted).words,null);
 const insertion=structuredClone(assessment);insertion.NBest[0].Words[1].PronunciationAssessment.ErrorType='Insertion';
 assert.equal(referenceHelpers.referenceAssessmentIntervals(request.text,1,insertion).words,null);
});

test('repeated ending gets no signed publication token; Judges retry has a clause break',async()=>{
 const text='And thou art one of them that trouble me: for I have opened my mouth unto the LORD, and I cannot go back.';
 const words=text.match(/\w+/g);
 const {call,spoken,published}=mock({heardWords:[...words,...words.slice(-10)]});
 const result=await call({ref:'JDG:11:35',text,regenerate:true});
 assert.equal(result.status,422);assert.match(result.data.error,/repeated phrase/);
 assert.equal(result.data.token,undefined);assert.equal(published.length,0);
 assert.match(spoken[0],/trouble me: <break time="350ms"\/>for I have opened/);
});
