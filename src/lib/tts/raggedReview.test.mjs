import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commonRpDraft} from './commonRpReference.js';
const load=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
test('ragged has one adjective in Isaiah and preserves existing listening decisions',()=>{
 const refs=[];let rags=0;
 for(const b of load('../../../ios/Watch/KJBWatch/bible/books.json'))for(const [i,c] of load('../../../ios/Watch/KJBWatch/bible/'+b.abbr+'.json').entries())for(const v of c){for(const m of v.t.matchAll(/\bragged\b/gi))refs.push(`${b.abbr}:${i+1}:${v.n}#1`);rags+=[...v.t.matchAll(/\brags\b/gi)].length;}
 assert.deepEqual(refs,['ISA:2:21#1']);assert.equal(rags,4);
 const e=load('./commonRpBacktrack.json').words.ragged;assert.equal(e.count,1);assert.equal(commonRpDraft(e,refs[0],false),'ˈræɡɪd');assert.equal(commonRpDraft(e,refs[0],true),'');
});
