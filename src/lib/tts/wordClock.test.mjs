import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWordClock,speakingWordAt,completedWordsAt} from './wordClock.js';
import watchWordHighlight from './watchWordHighlight.js';
import {readFileSync} from 'node:fs';
const measured=(words)=>({duration:words.length+1,words:words.map((text,i)=>({text,start:i+.2,end:i+.8}))});
test('misheard adjacent archaic words keep individual measured onsets',()=>{
  const c=buildWordClock('And he denieth sheweth the truth',measured(['And','he','denied','showed','the','truth']));
  assert.deepEqual(c.starts,[.2,1.2,2.2,3.2,4.2,5.2]);
  assert.equal(speakingWordAt(c,2.3,1,0),2);
  assert.equal(speakingWordAt(c,3.3,1,0),3);
});
test('split name maps to its whole spoken span, next word stays on its own onset',()=>{
  const c=buildWordClock('And the Jehovah-nissi was there',measured(['And','the','Jehovah','nissi','was','there']));
  assert.deepEqual(c.starts,[.2,1.2,2.2,4.2,5.2]);
  assert.equal(c[2],3.8);
});
test('ambiguous missing intervals and invalid timestamps cannot masquerade as measured sync',()=>{
  assert.equal(buildWordClock('And the word of truth was given to them',measured(['And','the','of','truth','was','given','to','them'])),null);
  const broken=measured(['And','God']);broken.words[1].start=NaN;
  assert.equal(buildWordClock('And God',broken),null);
});
test('real exported Genesis timing is mapped on each measured onset; speed scales only display lead',()=>{
  const row=JSON.parse(readFileSync(new URL('../../../audio-data/timings/GEN.json',import.meta.url)))['GEN:1:5'];
  const c=buildWordClock('And God called the light Day, and the darkness he called Night. And the evening and the morning were the first day.',{duration:row.duration,words:row.words.map(([text,start,end])=>({text,start,end}))});
  assert.deepEqual(c.starts,row.words.map(w=>w[1]));
  for(let i=0;i<c.length;i++)assert.equal(speakingWordAt(c,c.starts[i],1,0),i);
  assert.equal(speakingWordAt(c,.35,.5),0);
  assert.equal(speakingWordAt(c,.35,1.3),1);
  assert.equal(completedWordsAt(c,.43),1);
});
test('word paint follows audio clock, pauses, seeks and stops with no queued render',()=>{
  const audio=Object.assign(new EventTarget(),{currentTime:0,paused:true,ended:false,readyState:2,playbackRate:1});
  const painted=[];let n=0;const pending=new Map();
  const requestFrame=cb=>{pending.set(++n,cb);return n;};
  const cancelFrame=id=>pending.delete(id);
  const tick=()=>{const [id,cb]=pending.entries().next().value;pending.delete(id);cb();};
  const c=buildWordClock('And God said',measured(['And','God','said']));
  const cleanup=watchWordHighlight(audio,c,i=>painted.push(i),{requestFrame,cancelFrame});
  assert.deepEqual(painted,[-1]);assert.equal(pending.size,0);
  audio.paused=false;audio.dispatchEvent(new Event('playing'));
  audio.currentTime=.25;tick();assert.equal(painted.at(-1),0);
  audio.currentTime=1.25;tick();assert.equal(painted.at(-1),1);
  audio.paused=true;audio.dispatchEvent(new Event('pause'));assert.equal(pending.size,0);
  audio.currentTime=2.25;audio.dispatchEvent(new Event('seeked'));assert.equal(painted.at(-1),2);
  audio.ended=true;audio.dispatchEvent(new Event('ended'));assert.equal(painted.at(-1),-1);
  cleanup();assert.equal(pending.size,0);
});

test('number and joined-word recognition uses measured multi-word span without invented internal onsets',()=>{
  const c=buildWordClock('And Enos lived after he begat Cainan eight hundred and fifteen years',measured(['And','Enos','lived','after','he','begat','Canaan','815','years']));
  assert.ok(c);
  assert.deepEqual(c.groups[7],[7,10]);
  assert.deepEqual(c.starts.slice(7,11),[7.2,7.2,7.2,7.2]);
  assert.equal(speakingWordAt(c,7.3,1,0),7);
  assert.equal(completedWordsAt(c,7.8),11);
  assert.equal(speakingWordAt(c,8.3,1,0),11);
  const joined=buildWordClock('And the ill favoured and leanfleshed kine',measured(['And','the','ill-favored','and','lean-fleshed','kine']));
  assert.ok(joined);
  assert.deepEqual(joined.groups[2],[2,3]);
  assert.equal(speakingWordAt(joined,2.3,1,0),2);
});

test('chapter numeral follows the recorded onset, including spoken multiword numbers',()=>{
 const real=JSON.parse(readFileSync(new URL('../../../audio-data/timings/GEN.json',import.meta.url)))['GEN:3:chapter'];
 const clock=buildWordClock('Chapter 3',{words:real.words.map(([text,start,end])=>({text,start,end}))});
 assert.deepEqual(clock.starts,[.19,.67]);
 assert.equal(speakingWordAt(clock,.3,1,0),0);
 assert.equal(speakingWordAt(clock,.67,1,0),1);
 const multiple=buildWordClock('Chapter 119',measured(['Chapter','one','hundred','and','nineteen']));
 assert.deepEqual(multiple.starts,[.2,1.2]);assert.equal(multiple[1],4.8);
 assert.equal(speakingWordAt(multiple,1.2,1,0),1);
});

test('Judges 11:35 repeated ending and inserted words are not valid word clocks',()=>{
 const text='for I have opened my mouth unto the LORD, and I cannot go back.';
 const words=text.match(/\w+/g);
 assert.ok(buildWordClock(text,measured(words)));
 assert.equal(buildWordClock(text,measured([...words,...words.slice(4)])),null);
 assert.equal(buildWordClock(text,measured([...words.slice(0,5),'extra',...words.slice(5)])),null);
});
