import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commonRpDraft} from './commonRpReference.js';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('selected RP covers all 15 crooked family PCE occurrences without overwriting recorded decisions',()=>{
 const refs={crooked:[],crookbackt:[]};
 for(const b of JSON.parse(read('../../../ios/Watch/KJBWatch/bible/books.json')))for(const [i,c] of JSON.parse(read('../../../ios/Watch/KJBWatch/bible/'+b.abbr+'.json')).entries())for(const v of c)for(const m of v.t.matchAll(/\b(crooked|crookbackt)\b/gi))refs[m[0].toLowerCase()].push(b.abbr+':'+(i+1)+':'+v.n);
 assert.deepEqual(refs.crooked,['DEU:32:5','JOB:26:13','PSA:125:5','PRO:2:15','ECC:1:15','ECC:7:13','ISA:27:1','ISA:40:4','ISA:42:16','ISA:45:2','ISA:59:8','LAM:3:9','LUK:3:5','PHP:2:15']);assert.deepEqual(refs.crookbackt,['LEV:21:20']);
 const words=JSON.parse(read('./commonRpBacktrack.json')).words;
 for(const [word,ipa] of Object.entries({crooked:'ˈkrʊkɪd',crookbackt:'ˈkrʊkbækt'})){assert.equal(words[word].count,refs[word].length);assert.equal(words[word].ipa,ipa);for(const ref of refs[word]){assert.equal(commonRpDraft(words[word],ref+'#1',false),ipa);assert.equal(commonRpDraft(words[word],ref+'#1',true),'');}}
 assert.match(read('../../../base44/shared/speechText.ts'),/crookbackt: 'KROOK-bakt'/);
});
