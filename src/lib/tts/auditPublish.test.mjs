import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const code = readFileSync(new URL('../../../base44/functions/testPronunciation/entry.ts', import.meta.url),'utf8')
  .replace(/^import .*;\n/gm,'').replace('export default async function(req: Request)','async function handler(req: Request)');
const js = ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
function mock() {
  const published = [];
  const uploaded = [];
  const spoken = [];
  const db = {entities:{TtsClip:{filter:async ({ref})=>published.filter(x=>x.ref===ref).slice().reverse(),create:async row=>{published.push(row);return row;}}},
    integrations:{Core:{UploadPublicFile:async ({file})=>{uploaded.push(new Uint8Array(await file.arrayBuffer()));return {file_url:'https://example.test/'+file.name};}}}};
  const handler = new Function('createClientFromRequest','secrets','buildSsml','speechText','IPA_NAMES','fetch',js+'\nreturn handler;')(
    ()=>({auth:{me:async()=>({id:'admin-1',role:'admin'})},asServiceRole:db}),
    {get:()=> 'test-only-secret'},
    text=>'<speak><voice>'+text+'</voice></speak>',
    text=>({text}),{},
    async (_url,options)=>{spoken.push(options.body);return new Response(new Uint8Array([1,2,3,4]));}
  );
  const call = async body => {
    const response = await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify(body)}));
    return {status:response.status,data:await response.json()};
  };
  return {call,published,uploaded,spoken};
}
const base={ref:'GEN:1:1',text:'Bow and lead.',word:'bow',ipa:'baʊ'};
test('initial trial is not a publication; apply reuses exact bytes without Azure',async()=>{
  const {call,published,uploaded,spoken}=mock();
  const tried=await call(base);
  assert.equal(tried.status,200);
  assert.equal(published.length,0);
  assert.equal(spoken.length,1);
  const p={...base,action:'apply',audio:tried.data.audio,token:tried.data.token,parent:tried.data.parent};
  assert.equal((await call({...p,ref:'GEN:1:2'})).status,400);
  assert.equal((await call({...p,audio:'AAAA'})).status,400);
  assert.equal(published.length,0);
  const applied=await call(p);
  assert.equal(applied.status,200);
  assert.equal(spoken.length,1);
  assert.deepEqual([...uploaded[0]],[1,2,3,4]);
  assert.equal(published[0].ref,'GEN:1:1:p999999');
  assert.equal(JSON.parse(published[0].audit_ipa).bow,'baʊ');
  assert.equal((await call(p)).status,200);
  assert.equal(uploaded.length,1);
});
test('normal playback without IPA is rejected before synthesis',async()=>{
  const {call,spoken}=mock();
  assert.equal((await call({...base,ipa:''})).status,400);
  assert.equal(spoken.length,0);
});
