import test from 'node:test';
import assert from 'node:assert/strict';
import {auditHighlightParts} from './auditWordHighlight.js';
import {wordClockTokens,buildWordClock,speakingWordAt} from './wordClock.js';
import {printedText,auditDisplayText,wordTokens} from './wordAudit.js';

const partsFor=text=>auditHighlightParts(auditDisplayText(text),wordClockTokens(printedText(text)).map(m=>({start:m.index,end:m.index+m[0].length})));
const reconstruct=parts=>parts.result.map(p=>p.before+p.word).join('')+parts.tail;

test('commas, stops, colons, semicolons, exclamation and question marks share the word highlight',()=>{
  const line='Beloved, hear: love; peace. Go! Why?';
  const parts=partsFor(line);
  assert.deepEqual(parts.result.map(p=>p.word),['Beloved,','hear:','love;','peace.','Go!','Why?']);
  assert.equal(reconstruct(parts),line);
  assert.deepEqual(parts.result.map(({start,end})=>line.slice(start,end)),['Beloved','hear','love','peace','Go','Why']);
});

test('opening and closing punctuation stays with each word; no added, missing or duplicated text',()=>{
  const line='“Behold,” (he said), “go!” word—word.';
  const parts=partsFor(line);
  assert.deepEqual(parts.result.map(p=>p.word),['“Behold,”','(he','said),','“go!”','word—','word.']);
  assert.equal(reconstruct(parts),line);
});

test('pilcrows and whitespace stay outside the timed word; compound and possessive offsets remain lexical',()=>{
  const line="¶ Jehovah-nissi, Jesus' word.";
  const parts=partsFor(line);
  assert.deepEqual(parts.result.map(p=>p.word),['Jehovah-nissi,',"Jesus'",'word.']);
  assert.equal(parts.result[0].before,'¶ ');
  assert.equal(reconstruct(parts),auditDisplayText(line));
  assert.deepEqual(parts.result.map(({start,end})=>printedText(line).slice(start,end)),['Jehovah-nissi','Jesus','word']);
  const staticParts=auditHighlightParts(auditDisplayText(line),wordTokens(line));
  assert.deepEqual(staticParts,parts);
});

test('punctuation adds no timed word and the audio clock still paints the correct index',()=>{
  const line='Beloved, hear.';
  const timing={words:[{text:'Beloved',start:0,end:.5},{text:'hear',start:.5,end:1}]};
  const clock=buildWordClock(line,timing);
  const parts=partsFor(line);
  assert.equal(parts.result.length,clock.length);
  assert.equal(parts.result[speakingWordAt(clock,.25,1,0)].word,'Beloved,');
  assert.equal(parts.result[speakingWordAt(clock,.75,1,0)].word,'hear.');
});

test('chapter number punctuation uses the same display bounds; punctuation-only text is retained',()=>{
  assert.deepEqual(partsFor('Chapter 3.').result.map(p=>p.word),['Chapter','3.']);
  assert.equal(reconstruct(partsFor('¶ ...')),'¶ ...');
});
