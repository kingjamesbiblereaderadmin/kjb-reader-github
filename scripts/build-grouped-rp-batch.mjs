import fs from 'node:fs';
import assert from 'node:assert/strict';
const json=p=>JSON.parse(fs.readFileSync(p,'utf8')), p='ios/Watch/KJBWatch/bible/';
const forms={...json('src/lib/tts/groupedRpReview.json').words,ragged:json('src/lib/tts/commonRpBacktrack.json').words.ragged};
const original=new Set(['wilt','canst','wouldst','shouldest','couldest','mayest','mightest','shalt','hast','hath','wast','wert','art','dost','doth','doest','doeth']);
const rows=[];let count=0;
function add(ref,text){
  const seen={},targets=[];
  const tokens=text.replace(/[[\]]/g,'').replace(/([A-Za-z])[¶\uFFFD\u000F]/g,"$1'").replace(/(^|[\s(])[¶\uFFFD\u000F](?=[a-z])/g,'$1Æ').replace(/[¶\uFFFD\u000F]/g,' ').replace(/[\u2019\u2018\u02bc]/g,"'").match(/[A-Za-zÆæ]+(?:[-'][A-Za-zÆæ]+)*/g)||[];
  for(const token of tokens){const word=token.toLowerCase(),e=forms[word];if(!e)continue;const occurrence=seen[word]=(seen[word]||0)+1;const ipa=e.targets?.[ref+'#'+occurrence]||e.ipa;assert(ipa,word+' '+ref);targets.push({word,occurrence,...(original.has(word)?{keep:true}:{ipa})});count++;}
  if(targets.length)rows.push({ref,text,targets});
}
for(const b of json(p+'books.json'))for(const [i,ch] of json(p+b.abbr+'.json').entries()){if(b.abbr==='PSA'&&i===53)add('PSA:54:sub',json(p+'frontmatter.json').subscripts['PSA:54']);for(const v of ch)add(b.abbr+':'+(i+1)+':'+v.n,v.t);}
assert.equal(rows.length,6126);assert.equal(count,8347);
const dir='base44/shared/groupedRpBatch/';fs.mkdirSync(dir,{recursive:true});
const imports=[],names=[];
for(let i=0;i<rows.length;i+=500){const n='part'+(i/500);names.push(n);imports.push('import '+n+' from "./'+n+'.ts";');fs.writeFileSync(dir+n+'.ts','export default '+JSON.stringify(rows.slice(i,i+500))+';\n');}
fs.writeFileSync(dir+'index.ts',imports.join('\n')+'\nexport default ['+names.map(n=>'...'+n).join(',')+'];\n');
console.log({recordings:rows.length,occurrences:count});
