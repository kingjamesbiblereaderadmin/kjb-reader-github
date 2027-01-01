import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {wordTokens,printedText,printedWordRoot} from './wordAudit.js';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('all 119 Beloved family review targets match exact PCE tokens, including mixed verses',()=>{
 const rows=JSON.parse(read('../../../docs/pronunciation-review/beloved-all-occurrences.json')).rows;
 const map=JSON.parse(read('./belovedReviewTargets.json'));const books=JSON.parse(read('../../../ios/Watch/KJBWatch/bible/books.json'));let index=0;
 const norm=s=>printedText(s).replace(/\s+/g,' ').trim();
 for(const b of books)for(const [i,c] of JSON.parse(read('../../../ios/Watch/KJBWatch/bible/'+b.abbr+'.json')).entries())for(const v of c){let seen={};for(const t of wordTokens(v.t)){if(!['beloved','wellbeloved',"beloved's"].includes(t.word))continue;seen[t.word]=(seen[t.word]||0)+1;const row=rows[index++];assert.equal(t.word,printedWordRoot(row.word));assert.equal(norm(v.t),norm(row.text.replace(/^\d+\s+/,'')));assert.equal(map[t.word+'|'+b.abbr+':'+(i+1)+':'+v.n+'#'+seen[t.word]],row.ipa);}}
 assert.equal(index,119);assert.equal(Object.keys(map).length,119);assert.equal(map['beloved|ROM:9:25#1'],'bɪˈlʌvɪd');assert.equal(map['beloved|ROM:9:25#2'],'bɪˈlʌvd');
});
