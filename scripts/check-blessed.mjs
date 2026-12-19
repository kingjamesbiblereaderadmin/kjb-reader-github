import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {approvedIpaFor, needsApprovedContextRecording} from '../base44/shared/approvedContextSsml.ts';

const book = id => JSON.parse(readFileSync(new URL('../ios/Watch/KJBWatch/bible/'+id+'.json', import.meta.url), 'utf8'));
const readings = new Map();
const verb = 'blɛst', adjective = 'ˈblɛsɪd';
for (const {abbr} of book('books')) book(abbr).forEach((chapter,i) => {
  for (const {n,t} of chapter) {
    const line = t.replace(/[¶\[\]]/g,'').trim();
    const ref = abbr+':'+(i+1)+':'+n;
    const hits = [...line.matchAll(/\bblessed\b/gi)].map(({0:word,index}) =>
      approvedIpaFor(word, line.slice(0,index), line.slice(index+word.length)));
    if (!hits.length) continue;
    assert.ok(needsApprovedContextRecording(line),ref);
    assert.ok(hits.every(x=>x===verb || x===adjective),ref);
    readings.set(ref,hits);
  }
});
assert.equal(readings.size,287);
const all = [...readings.values()].flat();
assert.equal(all.length,302);
// Preserve explicit approved passive readings; remaining aggregate is checked by contextual audit.
assert.deepEqual(readings.get('GEN:12:3'),[verb]);
assert.deepEqual(readings.get('GEN:28:14'),[verb]);
assert.deepEqual(readings.get('GEN:27:33'),[verb,verb]);
assert.equal([...readings.values()].filter(a=>a.length===2).length,15);
assert.deepEqual([...readings].filter(([,a])=>new Set(a).size>1), [
  ['GEN:14:19',[verb,adjective]],
  ['1CH:29:10',[verb,adjective]], ['PSA:118:26',[adjective,verb]],
  ['EPH:1:3',[adjective,verb]]
]);
for (const ref of ['ACT:20:35','TIT:2:13','REV:20:6']) assert.deepEqual(readings.get(ref),[adjective],ref);
console.log('Verified 302 blessed readings in 287 verses, including four mixed pairs.');
