import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commonRpDraft} from './commonRpReference.js';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('selected modern RP winged covers both PCE standalone occurrences and the compound without replacing earlier decisions',()=>{
 const refs=[],compounds=[];
 for(const b of JSON.parse(read('../../../ios/Watch/KJBWatch/bible/books.json')))for(const [i,c] of JSON.parse(read('../../../ios/Watch/KJBWatch/bible/'+b.abbr+'.json')).entries())for(const v of c){const ref=b.abbr+':'+(i+1)+':'+v.n;for(const match of v.t.matchAll(/\bwinged\b/gi))refs.push(ref);if(/\blongwinged\b/i.test(v.t))compounds.push(ref);}
 assert.deepEqual(refs,['GEN:1:21','DEU:4:17']);assert.deepEqual(compounds,['EZK:17:3']);
 const entry=JSON.parse(read('./commonRpBacktrack.json')).words.winged;assert.equal(entry.count,2);assert.equal(entry.ipa,'wɪŋd');assert.equal(entry.kind,'context_verified');
 for(const ref of refs){assert.equal(commonRpDraft(entry,ref+'#1',false),'wɪŋd');assert.equal(commonRpDraft(entry,ref+'#1',true),'');}
 const source=read('../../components/dev/BibleNamePronunciationTester.jsx');assert.match(source,/row\.word==='winged'\?'wɪŋd'/);assert.match(source,/row\.word==='longwinged'\?'ˌlɒŋˈwɪŋd'/);assert.match(source,/drafts\[draftKey\]\?\?\(savedIpa\|\|approvedTarget/);
});
