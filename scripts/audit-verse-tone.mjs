// Legacy command name retained for CI compatibility. The 2026-12-21
// Ryan-only policy supersedes active speaker/tone reviews. Historical
// analyses and classifier remain preserved in repository history.
// Run from repository root. No synthesis, network access or playback.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {BOOK_CODES} from '../base44/shared/bibleBookCodes.ts';
import {speechText, IPA_NAMES} from '../base44/shared/speechText.ts';
import {buildSsml, RYAN_VOICE, RYAN_HD_VOICE} from '../base44/shared/speechSsml.ts';

const csv=process.argv.includes('--csv');
const review=process.argv.includes('--review');
const row=(...values)=>console.log(values.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(','));
if(csv) row('Reference','Ryan voices verified','Verse');
const summary={books:0,verses:0,ryanStandard:0,ryanHD:0,perBook:{}};
const decodeXml = s => s.replace(/&(?:amp|lt|gt|quot|apos);/g,entity=>({
  '&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"
})[entity]);

for(const book of BOOK_CODES){
  const chapters=JSON.parse(readFileSync('ios/Watch/KJBWatch/bible/'+(book==='JUD'?'JDE':book)+'.json','utf8'));
  summary.books++;
  const stats=summary.perBook[book]={verses:0};
  chapters.forEach((chapter,i)=>chapter.forEach(({n,t})=>{
    const ref=[book,i+1,n].join(':');
    const spoken=speechText(t).text;
    const standard=buildSsml(spoken,RYAN_VOICE,IPA_NAMES,ref);
    const hd=buildSsml(spoken,RYAN_HD_VOICE,IPA_NAMES,ref);
    for(const [voice,ssml] of [[RYAN_VOICE,standard],[RYAN_HD_VOICE,hd]]) {
      assert.deepEqual([...ssml.matchAll(/<voice name='([^']+)'/g)].map(m=>m[1]),[voice],ref);
      assert.equal((ssml.match(/<\/voice>/g)||[]).length,1,ref);
      assert.doesNotMatch(ssml,/<prosody|<break|<emphasis/,ref);
      assert.equal(ssml,buildSsml(spoken,voice,IPA_NAMES),ref+' reference must not alter delivery');
      assert.equal(decodeXml(ssml.replace(/<[^>]+>/g,'')),spoken.replace(/[\u2018\u2019\u02BC]/g,"'"),ref+' spoken words');
    }
    assert.equal(hd,standard.replace(RYAN_VOICE,RYAN_HD_VOICE),ref+' same IPA and text');
    for(const mark of ['?','!']) assert.equal(spoken.split(mark).length,t.split(mark).length,ref);
    summary.verses++;stats.verses++;summary.ryanStandard++;summary.ryanHD++;
    if(review) console.log(JSON.stringify({ref,text:t,spoken,ssml:standard,hd}));
    if(csv) row(ref,'standard and Dragon HD',t);
  }));
}
assert.equal(summary.books,66);assert.equal(summary.verses,31102);
if(!csv && !review)console.log(JSON.stringify(summary,null,2));
