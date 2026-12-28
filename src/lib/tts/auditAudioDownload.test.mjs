import test from 'node:test';
import assert from 'node:assert/strict';
import {downloadAuditAudio} from './auditAudioDownload.js';
import {readAuditMp3} from '../../../base44/shared/auditRecordingDownload.ts';

const github='https://github.com/kingjamesbiblereaderadmin/kjb-reader-github/releases/download/clips-MAT/example.mp3';
const base='https://base44.app/api/apps/abcdef/files/mp/public/test.mp3';
const payload=url=>({url,audioBase64:'SUQz'});
test('GitHub saved clip is read through verified server, with no CORS browser request',async()=>{
  const take={url:github,ref:'MAT:1:1:p7'};
  const bytes=await downloadAuditAudio(take,{fetcher:()=>{throw Error('must not attempt browser download');},serverDownload:async r=>{assert.equal(r,take);return payload(r.url);}});
  assert.equal(new TextDecoder().decode(bytes),'ID3');
});
test('direct storage works and fallback never switches to a different recording',async()=>{
  const take={url:base};
  const bytes=await downloadAuditAudio(take,{fetcher:async()=>new Response('ID3'),serverDownload:()=>{throw Error('must not invoke server');}});
  assert.equal(new TextDecoder().decode(bytes),'ID3');
  await assert.rejects(downloadAuditAudio(take,{fetcher:async()=>new Response('',{status:403}),serverDownload:async()=>payload(github)}),/recording has changed.*HTTP 403/i);
  const fallback=await downloadAuditAudio(take,{fetcher:async()=>new Response('',{status:403}),serverDownload:async()=>payload(base)});
  assert.equal(new TextDecoder().decode(fallback),'ID3');
});
test('rate limit does not immediately retry; trial blobs never use saved recording fallback',async()=>{
  const noServer=()=>{throw Error('unexpected server request');};
  await assert.rejects(downloadAuditAudio({url:base},{fetcher:async()=>new Response('',{status:429}),serverDownload:noServer}),/HTTP 429/);
  await assert.rejects(downloadAuditAudio({url:'blob:trial'},{fetcher:async()=>new Response('',{status:404}),serverDownload:noServer}),/HTTP 404/);
});
test('server reads a bounded exact release asset through allowed redirects and blocks other hosts',async()=>{
  const calls=[];
  const encoded=await readAuditMp3(github,async url=>{
    calls.push(url);
    return calls.length===1?new Response(null,{status:302,headers:{location:'https://release-assets.githubusercontent.com/example'}}):new Response('ID3',{headers:{'Content-Type':'application/octet-stream'}});
  });
  assert.equal(atob(encoded),'ID3');assert.equal(calls.length,2);
  await assert.rejects(readAuditMp3(github,async()=>new Response(null,{status:302,headers:{location:'https://example.org/other'}})),/storage host is not supported/);
  await assert.rejects(readAuditMp3('https://example.org/other',()=>{throw Error('must not fetch');}),/storage host is not supported/);
  await assert.rejects(readAuditMp3(github,async()=>new Response(null,{status:404})),/HTTP 404/);
  await assert.rejects(readAuditMp3(github,async()=>new Response('not audio',{headers:{'Content-Type':'text/html'}})),/did not return an audio file/);
});
