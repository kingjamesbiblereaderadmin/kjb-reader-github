// Run with Node 22.18+ from a checkout containing the bundled Bible.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewedSpeech, verseTone, lordSpeechKind } from '../base44/shared/verseTone.ts';
const read = file => JSON.parse(readFileSync(new URL('../ios/Watch/KJBWatch/bible/'+file+'.json',import.meta.url),'utf8'));
const texts = new Map();
let occurrences = 0, prior = 0, formulas = 0;
for (const {abbr} of read('books')) read(abbr).forEach((chapter,i) => {
  for (const {n,t} of chapter) {
    const ref = [abbr,i+1,n].join(':');
    const line = t.replace(/[\[\]¶]/g,'').trim();
    assert.ok(!texts.has(ref),ref);
    texts.set(ref,line);
    const spans = verseTone(line,ref);
    let end = 0;
    for (const s of spans) {
      assert.ok(s.start>=end && s.end>s.start && s.end<=line.length,ref+' invalid speech span');
      end=s.end;
    }
    if (!/\blord\b/i.test(line)) continue;
    occurrences++;
    if (abbr==='GEN' && i<32) prior++;
    for (const m of line.matchAll(/\bthus saith the LORD\b[^,;:]*[,;:]/gi)) {
      formulas++;
      assert.equal(lordSpeechKind(m[0],ref),'reported',ref);
    }
    if (/\bthe lord (?:said|saith|spake|answered|cried)\b|\bsaid the lord\b/.test(line))
      assert.ok(!spans.some(x=>x.role==='divine'), ref+' human master');
  }
});
assert.equal(texts.size,31102);
const check = (ref, phrase, expected) => {
  const t = texts.get(ref);
  const at = t.indexOf(phrase);
  assert.ok(at>=0,ref+' missing '+phrase);
  const actual = verseTone(t,ref).find(x=>x.start<=at && x.end>at)?.role ?? '';
  assert.equal(actual,expected,ref+' '+phrase);
};
for (const [ref,phrase] of Object.entries({
 'GEN:2:16':'Of every','GEN:2:18':'It is','GEN:3:9':'Where art','GEN:3:13':'What is','GEN:3:14':'Because','GEN:3:22':'Behold',
 'GEN:4:6':'Why art','GEN:4:9':'Where is','GEN:4:15':'Therefore','GEN:6:3':'My spirit','GEN:6:7':'I will destroy','GEN:7:1':'Come thou',
 'GEN:8:21':'I will not','GEN:11:6':'Behold','GEN:12:1':'Get thee','GEN:12:7':'Unto thy seed','GEN:13:14':'Lift up',
 'GEN:15:1':'Fear not','GEN:15:4':'This shall','GEN:15:18':'Unto thy seed','GEN:17:1':'I am','GEN:18:13':'Wherefore',
 'GEN:18:17':'Shall I','GEN:18:20':'Because','GEN:18:26':'If I','GEN:25:23':'Two nations','GEN:26:2':'Go not',
 'GEN:26:24':'I am','GEN:28:13':'I am','GEN:31:3':'Return unto','GEN:31:24':'Take heed','LUK:7:31':'Whereunto'
})) check(ref,phrase,'divine');
for (const [r,p] of [['GEN:12:7','and there builded'],['GEN:4:15','And the LORD set'],['GEN:13:14','after that Lot']]) check(r,p,'');
for (const [r,p] of [['GEN:31:29','Take thou heed'],['LUK:14:23','Go out'],['JER:29:10','That after']]) check(r,p,'dialogue');
check('EXO:8:1','Let my people go','divine');
check('ACT:9:5','Who art thou','dialogue');
check('ACT:9:5','And the Lord said','');
check('ACT:9:6','Lord, what','dialogue');
check('ACT:9:10','Behold, I','dialogue');
check('2CH:34:24','Behold, I','woman');
check('2KI:22:16','Behold, I','woman');
check('2CH:34:28','So they brought','');
check('2KI:22:20','And they brought','');
check('GEN:31:35','Let it not','woman');
const expected = {
 '9:4':'Saul, Saul', '9:5':'I am Jesus', '9:6':'Arise, and go', '9:10':'Ananias.', '9:11':'Arise, and go', '9:12':'And hath seen',
 '9:13':'','9:14':'','9:15':'Go thy way','9:16':'For I will',
 '22:7':'Saul, Saul','22:8':'I am Jesus','22:10':'Arise, and go','22:18':'Make haste','22:21':'Depart:',
 '26:14':'Saul, Saul','26:15':'I am Jesus','26:16':'But rise','26:17':'Delivering','26:18':'To open'
};
for (const [key,phrase] of Object.entries(expected)) {
  const ref = 'ACT:'+key, t = texts.get(ref), spans = reviewedSpeech(t,ref);
  assert.ok(spans.length, ref);
  const jesus = spans.filter(s=>s.speaker==='Jesus');
  assert.equal(jesus.length,phrase?1:0,ref);
  if (!phrase) continue;
  const [{start,end,delivery}] = jesus;
  assert.equal(start,t.indexOf(phrase),ref);
  assert.equal(end,key==='9:10'?t.indexOf('And he said, Behold'):t.length,ref);
  assert.equal(delivery,key.startsWith('9:')?'Jesus':'Paul',ref);
  check(ref,phrase,delivery==='Jesus'?'divine':'dialogue');
  for (const cue of verseTone(t,ref).filter(s=>s.role==='divine'))
    assert.ok(delivery==='Jesus' && cue.start>=start && cue.end<=end,ref+' speech leak');
}
console.log({verses:texts.size,lordVerses:occurrences,genesisThrough32:prior,formulas,actsChecks:Object.keys(expected).length});

