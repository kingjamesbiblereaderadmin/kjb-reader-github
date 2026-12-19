// Generate the same speaker boundaries for all three Apple readers.
// Use the displayed verse as the lookup key, since the player can start
// from a partial chapter and its title may be omitted on autoplay.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {BOOK_CODES} from '../base44/shared/bibleBookCodes.ts';
import {speechText} from '../base44/shared/speechText.ts';
import {verseTone} from '../base44/shared/verseTone.ts';

const rows = new Map();
const count = s => s.match(/\S+/g)?.length ?? 0;
for (const book of BOOK_CODES) {
  const chapters = JSON.parse(readFileSync('ios/Watch/KJBWatch/bible/'+(book==='JUD'?'JDE':book)+'.json','utf8'));
  chapters.forEach((chapter,i)=>chapter.forEach(({n,t})=>{
    const ref = [book,i+1,n].join(':');
    const key = t.toLowerCase().replace(/[^a-z]/g,'');
    const text = speechText(t).text;
    const ranges = [];
    for (const span of verseTone(text,ref).filter(s=>s.role==='woman')) {
      assert.equal(count(text),count(t.replace(/[¶\[\]]/g,'')),ref);
      const start = count(text.slice(0,span.start));
      const end = count(text.slice(0,span.end));
      if (ranges.at(-1) === start) ranges.pop();
      else ranges.push(start);
      ranges.push(end);
    }
    const row = ranges.length ? [key,count(text),...ranges].join(' ') : '';
    if (rows.has(key)) assert.equal(rows.get(key),row,ref);
    rows.set(key,row);
  }));
}
const file = 'ios/Watch/KJBWatch/SpeechController.swift';
const source = readFileSync(file,'utf8');
const data = [...rows.values()].filter(Boolean);
const marker = /        \/\/ BEGIN WOMEN\n[\s\S]*?        \/\/ END WOMEN/;
assert.match(source,marker);
const updated = source.replace(marker,['        // BEGIN WOMEN','        let data = """',...data.map(x=>'        '+x),'        """','        // END WOMEN'].join('\n'));
if (process.argv.includes('--check')) assert.ok(updated===source,'Run node scripts/build-women-speech.mjs');
else writeFileSync(file,updated);
console.log(data.length+' distinct verse texts with female speech');
