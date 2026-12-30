import test from 'node:test';
import assert from 'node:assert/strict';
import verseWords from './verseWords.js';
import {buildWordClock,wordClockTokens} from './wordClock.js';

// Just enough DOM: one verse whose text is split over several text nodes.
function paint(...pieces){
  const root={querySelector:()=>null,contains:()=>true,closest:()=>null,textContent:pieces.join('')};
  const block={};
  const parent={closest:selector=>selector.startsWith('sup')?null:block};
  const nodes=pieces.map(nodeValue=>({nodeValue,parentElement:parent,previousSibling:null}));
  globalThis.NodeFilter={SHOW_TEXT:4};
  globalThis.document={
    createTreeWalker(){let i=0;return {nextNode:()=>nodes[i++]||null};},
    createRange(){return {
      setStart(node,offset){this.startContainer=node;this.startOffset=offset;},
      setEnd(node,offset){this.endContainer=node;this.endOffset=offset;}};}
  };
  return verseWords(root).map(word=>word.ranges.map(r=>r.startContainer.nodeValue.slice(r.startOffset,r.endOffset)).join(''));
}

test('the painted word takes its attached punctuation',()=>{
  assert.deepEqual(paint('And, behold: it is; so. Why? Lo! (Even) “thus” he said,'),
    ['And,','behold:','it','is;','so.','Why?','Lo!','(Even)','“thus”','he','said,']);
});
test('apostrophes, hyphens and compounds stay whole',()=>{
  assert.deepEqual(paint("Aaron’s sons’ Maher-shalal-hash-baz, Beth-el’s."),['Aaron’s','sons’','Maher-shalal-hash-baz,','Beth-el’s.']);
});
test('punctuation in another element joins its word, pilcrows do not',()=>{
  assert.deepEqual(paint('¶ It ','was',', and ','is','.'),['It','was,','and','is.']);
});
test('punctuation adds no words, so recorded timestamps are unchanged',()=>{
  const text='“Lo,” (said) he: yea!';
  assert.equal(paint(text).length,wordClockTokens(text).length);
  const clock=buildWordClock(text,{words:['lo','said','he','yea'].map((w,i)=>({text:w,start:i,end:i+0.5}))});
  assert.deepEqual([...clock.starts],[0,1,2,3]);
});
