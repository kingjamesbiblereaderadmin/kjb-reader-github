// Run with Node 22 --experimental-strip-types from the repository root.
// Pass --csv for per-verse results on stdout. No synthesis or network access.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {BOOK_CODES} from '../base44/shared/bibleBookCodes.ts';
import {speechText, IPA_NAMES} from '../base44/shared/speechText.ts';
import {buildSsml} from '../base44/shared/speechSsml.ts';
import {verseTone,TONE_VOICE,DIVINE_OPENINGS} from '../base44/shared/verseTone.ts';
import {normalizeSpeechText} from '../base44/shared/normalizeSpeechText.ts';
const csv=process.argv.includes('--csv');
const row=(...values)=>console.log(values.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(','));
if(csv) row('Reference','Delivery cues','Review flags','Verse');
const summary={books:0,verses:0,adjusted:0,questions:0,exclamations:0,multipleSentences:0,roles:{},cues:{},review:{},perBook:{}};
const openings = new Set();
// Examine both neighbours even across a chapter break. A review flag is
// evidence for listening, never an automatic assignment based on style.
const woman = /\b(?:she|her|women|woman|mother|daughter|wife|maid|sister|queen|wives|daughters|damsel|widow|handmaid|mistress|prophetess|Mary|Martha|Rachel|Sarah|Rebekah|Ruth|Naomi|Deborah|Leah|Hannah|Esther|Elisabeth|Jezebel|Abigail|Delilah|Bathsheba|Tamar|Rahab|Miriam|Hagar|Sarai|Zeresh|Michal|Huldah|Zipporah|Athaliah|Lydia|Sapphira)\b/i;
const speech = /\b(?:saith|said|spake|answered|saying|cried|sang|speaketh|prayed|say|called)\b/i;
const firstPerson = /\b(?:I|my|mine|we|our|me|us)\b/i;
const uncertainSong = new Set('1:4 1:8 1:11 1:17 2:1 2:15 3:6 3:7 3:8 3:9 3:10 3:11 6:10 6:11 6:12 6:13 7:9 8:5 8:6 8:7 8:11 8:12'.split(' '));

for(const book of BOOK_CODES){
  const chapters=JSON.parse(readFileSync('ios/Watch/KJBWatch/bible/'+(book==='JUD'?'JDE':book)+'.json','utf8'));
  summary.books++;
  const stats=summary.perBook[book]={verses:0,adjusted:0};
  chapters.forEach((chapter,i)=>chapter.forEach(({n,t},index)=>{
    if(chapter[index+1] && /^(?:¶ )?(?:(?:And|Then|Now) )?(?:the LORD(?: God)?|God|Jesus) (?:spake|said|answered|called)\b[^.!?]*\bsaying,$/i.test(t))
      openings.add([book,i+1,chapter[index+1].n].join(':'));
    const ref=[book,i+1,n].join(':');
    const previous = chapter[index-1]?.t ?? chapters[i-1]?.at(-1)?.t ?? '';
    const next = chapter[index+1]?.t ?? chapters[i+1]?.[0]?.t ?? '';
    const spoken=speechText(t).text;
    const spans=verseTone(spoken,ref);
    const ssml=buildSsml(spoken,TONE_VOICE,IPA_NAMES,ref);
    const plain=buildSsml(spoken,'plain',IPA_NAMES).replace("name='plain'","name='"+TONE_VOICE+"'");
    const stripVoices = s => s.replace(/<\/?voice\b[^>]*>/g,'');
    assert.equal(ssml.includes('en-GB-SoniaNeural'),spans.some(s=>s.role==='woman'),ref);
    const voiced = [...ssml.matchAll(/<voice name='en-GB-SoniaNeural'>(.*?)<\/voice>/gs)].map(m=>m[1].replace(/<[^>]+>/g,'').replaceAll('&apos;', "'").trim());
    const expected = spans.filter(s=>s.role==='woman').map(s=>spoken.slice(s.start,s.end));
    assert.equal(voiced.join(' ').trim(),expected.join(' ').trim(),ref);
    const toneCount=spans.filter(s=>s.attributes).length;
    assert.equal(stripVoices(ssml).replace(/<\/?prosody\b[^>]*>/g,''),stripVoices(plain),ref);
    assert.equal(ssml.split('<prosody ').length-1,toneCount,ref);
    assert.equal(ssml.split('</prosody>').length-1,toneCount,ref);
    assert.equal(!!spans.length,!!verseTone(normalizeSpeechText(t),ref).length,ref);
    summary.verses++;stats.verses++;
    if(spans.length){summary.adjusted++;stats.adjusted++}
    for(const mark of ['?','!'])assert.equal(spoken.split(mark).length,t.split(mark).length,ref);
    if(t.includes('?')) summary.questions++;
    if(t.includes('!')) summary.exclamations++;
    const cues=[...new Set(spans.map(x=>x.cue))],flags=[];
    if(spoken.split(/[.!?]+/).filter(s=>/[A-Za-z]/.test(s)).length>1)summary.multipleSentences++;
    for(const role of new Set(spans.map(s=>s.role).filter(Boolean)))summary.roles[role]=(summary.roles[role]||0)+1;
    for(const mark of spoken.matchAll(/[?!]/g)){
      assert.ok(spans.some(s=>s.start<=mark.index && mark.index<s.end),ref+' unmarked punctuation');
    }
    if((t.match(/[?!]/g)||[]).length>1)flags.push('multiple questions or exclamations');
    if(/\b(?:saith|said|saying|cried|answered|spake)\b/i.test(t)&&!spans.length)flags.push('possible speech change');
    if(/[;:,]\]?\s*$/.test(t)&&chapter.at(-1).n!==n)flags.push('possible continuation');
    if(/\b(?:weep|wept|rejoice|mourn|lament|sorrow|joy|anger|wrath|praise)\b/i.test(t))flags.push('emotion needs context');
    for(const cue of cues)summary.cues[cue]=(summary.cues[cue]||0)+1;
    if(book==='SNG' && uncertainSong.has([i+1,n].join(':'))) flags.push('interpretive speaker boundary');
    if(!spans.some(s=>s.role==='woman')) {
      if(woman.test(t) && speech.test(t)) flags.push('check female speaker or addressee');
      if(firstPerson.test(t) && [previous,next].some(line=>woman.test(line) && speech.test(line)))
        flags.push('check surrounding dialogue');
    }
    for(const flag of flags)summary.review[flag]=(summary.review[flag]||0)+1;
    if(csv)row(ref,spans.map(s=>[s.start,s.end,s.role,s.cue].join(' ')).join(' / ')||'Natural',flags.join(' / '),t);

  }));
}
assert.deepEqual(DIVINE_OPENINGS,openings);
assert.equal(summary.books,66);assert.equal(summary.verses,31102);
if(!csv)console.log(JSON.stringify(summary,null,2));
