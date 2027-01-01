import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {commonRpDraft} from './commonRpReference.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),'utf8'));
const {words,summary,totalOccurrences}=read('./groupedRpReview.json');
test('grouped review has true PCE counts, complete context maps and safe audit drafts',()=>{
 const found=Object.fromEntries(Object.keys(words).map(w=>[w,[]]));const re=new RegExp('\\b('+Object.keys(words).join('|')+')\\b','gi');const base='../../../ios/Watch/KJBWatch/bible/';
 for(const b of read(base+'books.json'))for(const [ch,c] of read(base+b.abbr+'.json').entries())for(const v of c){const n={};for(const m of v.t.matchAll(re)){const w=m[0].toLowerCase();n[w]=(n[w]||0)+1;found[w].push(`${b.abbr}:${ch+1}:${v.n}#${n[w]}`);}}
 let total=0;for(const [w,e] of Object.entries(words)){assert.equal(e.count,found[w].length,w);total+=e.count;if(e.targets)assert.deepEqual(Object.keys(e.targets),found[w]);for(const k of found[w]){assert.ok(commonRpDraft(e,k,false),w);assert.equal(commonRpDraft(e,k,true),'');}}
 assert.equal(total,8345);assert.equal(totalOccurrences,total+1);assert.equal(words.doth.sectionCount,1);assert.deepEqual(words.doth.sectionRefs,['subscripts:PSA:54#1']);assert.match(read('../../../ios/Watch/KJBWatch/bible/frontmatter.json').subscripts['PSA:54'],/\bDoth\b/);assert.equal(words.wouldst.count,0);assert.equal(words.wouldest.count,38);assert.equal(words.stiffnecked.ipa,'ˌstɪfˈnekt');assert.equal(words.trespassed.ipa,read('../../../docs/pronunciation-review/trespassed.json').ipa);
 assert.equal(words.bow.targets['GEN:9:13#1'],'bəʊ');assert.equal(words.bow.targets['GEN:27:29#2'],'baʊ');assert.equal(words.sow.targets['2PE:2:22#1'],'saʊ');assert.equal(words.increase.targets['JHN:3:30#1'],'ɪnˈkriːs');assert.equal(words.record.targets['JHN:8:13#2'],'ˈrɛkɔːd');assert.deepEqual(words.refuse.targets,read('./commonRpBacktrack.json').words.refuse.targets);assert.equal(summary.rebel['rɪˈbɛl'],14);
});
