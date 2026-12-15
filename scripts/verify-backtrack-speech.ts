import { speechSourceInventory } from '../base44/shared/speechSourceInventory.ts';
import { speechText, APPROVED_ORIGINAL_SPELLINGS, hasIpa } from '../base44/shared/speechText.ts';
const expected = new Map([...APPROVED_ORIGINAL_SPELLINGS].map(w => [w,w]));
for (const [w,v] of Object.entries({cometh:'comethh',doeth:'dooeth',acre:'aeyker',acres:'aeykers'})) expected.set(w,v);
const inventory = await speechSourceInventory();
const counts: Record<string,number> = {};
const failures = [];
const rows = [];
for (const unit of inventory.items) {
  const input = unit.text;
  const output = speechText(input).text;
  for (const [word,reading] of expected) {
    const count = (input.match(new RegExp('\\b'+word+'\\b','gi'))||[]).length;
    if (!count) continue;
    const actual = (output.match(new RegExp('\\b'+reading+'\\b','gi'))||[]).length;
    counts[word]=(counts[word]||0)+count;
    const pass=actual===count && !hasIpa(word);
    const row={ref:unit.ref,word,reading,count,actual,pass,input,output};
    rows.push(row);
    if(!pass) failures.push(row);
  }
}
for(const word of expected.keys()) if(!counts[word]) failures.push({word,error:'No source occurrences'});
await Deno.mkdir('audit-output',{recursive:true});
await Deno.writeTextFile('audit-output/backtrack-speech.json',JSON.stringify({counts,failures,rows,verses:inventory.verses,scope:'Shared speechText output, not final Azure SSML or audio'},null,2));
console.log(JSON.stringify({counts,failures:failures.length,rows:rows.length},null,2));
if(failures.length) Deno.exit(1);
