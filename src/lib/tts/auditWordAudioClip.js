import {base44} from '@/api/base44Client';
import {getSavedAuditRecording} from './savedAuditRecording';
import {lookupExactRecordedTiming} from './recordedTimingLookup';
import {downloadAuditAudio} from './auditAudioDownload';
import {buildWordClock,wordClockTokens} from './wordClock';
import {printedText} from './wordAudit';

export function measuredWordRange(unit,timing,duration){
  const text=printedText(unit.text),tokens=wordClockTokens(text),clock=buildWordClock(text,timing);
  const index=tokens.findIndex(t=>t.index===unit.start&&t.index+t[0].length===unit.end);
  if(!clock||index<0||clock.groups?.[index]||!Number.isFinite(clock.starts?.[index]))throw new Error('This word has no separate measured timestamp. Measure its recording first.');
  const min=index?clock[index-1]:0,max=index+1<clock.length?clock.starts[index+1]:duration;
  const start=Math.max(0,min,clock.starts[index]),end=Math.min(duration,max,clock[index]);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end-start<0.025)throw new Error('The measured word overlaps its neighbours too much to clip safely.');
  return {start,end,min:Math.max(0,min),max:Math.min(duration,max),index,tokens,clock};
}
export async function loadWordAudio(unit,signal){
  const recording=await getSavedAuditRecording(unit.ref);
  if(!recording?.url)throw new Error('No saved recording for this occurrence.');
  const timing=await lookupExactRecordedTiming(base44.entities.AudioTiming,unit.ref,recording.url);
  if(!timing?.words?.length)throw new Error('No measured timestamps for this exact recording.');
  const bytes=await downloadAuditAudio(recording,{signal,serverDownload:async take=>{
    const response=await base44.functions.invoke('wordAuditEvidence',{mode:'audio',ref:unit.ref,recordingRef:take.ref,url:take.url});
    return response.data??response;
  }});
  if(signal?.aborted)throw new Error('Cancelled.');
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!Context)throw new Error('This browser cannot decode audio.');
  const context=new Context();
  try{
    const buffer=await context.decodeAudioData(bytes);
    if(!buffer.length||buffer.duration>120)throw new Error('Recording is empty or exceeds the two-minute limit.');
    const samples=new Float32Array(buffer.length);
    for(let ch=0;ch<buffer.numberOfChannels;ch++){const data=buffer.getChannelData(ch);for(let i=0;i<data.length;i++)samples[i]+=data[i]/buffer.numberOfChannels;}
    return {unit,recording,timing,samples,rate:buffer.sampleRate,range:measuredWordRange(unit,timing,buffer.duration)};
  }finally{await context.close().catch(()=>{});}
}
export function cutWord(take,start,end){
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<take.range.min-0.00001||end>take.range.max+0.00001||end-start<0.025)throw new Error('Adjust the boundaries within the neighbouring words.');
  return take.samples.slice(Math.round(start*take.rate),Math.round(end*take.rate));
}
export function spliceWord(source,sourceStart,sourceEnd,target,targetStart,targetEnd){
  if(!source.unit.auditWord||source.unit.auditWord!==target.unit.auditWord||source.unit.ref===target.unit.ref&&source.unit.occurrence===target.unit.occurrence)throw new Error('Choose a different occurrence of the same printed word.');
  const clip=cutWord(source,sourceStart,sourceEnd);cutWord(target,targetStart,targetEnd);
  const a=Math.round(targetStart*target.rate),b=Math.round(targetEnd*target.rate),count=Math.max(1,Math.round(clip.length*target.rate/source.rate));
  const insert=new Float32Array(count);
  for(let i=0;i<count;i++){const pos=Math.min(clip.length-1,i*source.rate/target.rate),lo=Math.floor(pos),hi=Math.min(clip.length-1,lo+1);insert[i]=clip[lo]+(clip[hi]-clip[lo])*(pos-lo);}
  // Blend the endpoints inside the inserted segment. No neighbouring samples
  // are removed and the duration is exactly the inserted sample count.
  const fade=Math.min(Math.floor(count/2),Math.round(target.rate*0.005));
  for(let i=0;i<fade;i++){const weight=(i+1)/(fade+1);insert[i]=insert[i]*weight+(target.samples[a-1]||0)*(1-weight);const j=count-1-i;insert[j]=insert[j]*weight+(target.samples[b]||0)*(1-weight);}
  const samples=new Float32Array(target.samples.length-(b-a)+count);
  samples.set(target.samples.subarray(0,a));samples.set(insert,a);samples.set(target.samples.subarray(b),a+count);
  const delta=(count-(b-a))/target.rate,{clock,tokens,index}=target.range;
  const words=tokens.map((t,i)=>({text:t[0],start:i===index?a/target.rate:clock.starts[i]+(i>index?delta:0),end:i===index?(a+count)/target.rate:clock[i]+(i>index?delta:0)}));
  return {samples,rate:target.rate,timing:{ref:target.unit.ref,duration:samples.length/target.rate,words,method:'locally-adjusted-splice',sourceRef:source.unit.ref,sourceUrl:source.recording.url,targetUrl:target.recording.url}};
}
export function wordClipWav(samples,rate){
  const buffer=new ArrayBuffer(44+samples.length*2),view=new DataView(buffer);
  const tag=(offset,value)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
  tag(0,'RIFF');view.setUint32(4,buffer.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++){const sample=Math.max(-1,Math.min(1,samples[i]));view.setInt16(44+i*2,sample<0?sample*32768:sample*32767,true);}
  return new Blob([buffer],{type:'audio/wav'});
}
