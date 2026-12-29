import {buildWordClock,wordClockTokens} from './wordClock.js';
import {printedText} from './wordAudit.js';

export function measuredWordRange(unit,timing,duration){
  const text=printedText(unit.text),tokens=wordClockTokens(text),clock=buildWordClock(text,timing);
  const index=tokens.findIndex(t=>t.index===unit.start&&t.index+t[0].length===unit.end);
  if(!clock||index<0||clock.groups?.[index]||!Number.isFinite(clock.starts?.[index]))throw new Error('This word has no separate measured timestamp. Measure its recording first.');
  const min=index?clock[index-1]:0,max=index+1<clock.length?clock.starts[index+1]:duration;
  const start=Math.max(0,min,clock.starts[index]),end=Math.min(duration,max,clock[index]);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end-start<0.025)throw new Error('The measured word overlaps its neighbours too much to clip safely.');
  return {start,end,min:Math.max(0,min),max:Math.min(duration,max),index,tokens,clock};
}
