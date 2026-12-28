import { clipUrl } from '@/lib/tts/offlineAudio';
import { lookupRecordedVerse } from '@/lib/tts/recordedVerseLookup';
import {base44} from '@/api/base44Client';

let worker=null;
let sequence=0;
let active=null;
function localRecognition(samples,notify) {
  if(active) throw new Error('Another recognition is running.');
  if(!worker)worker=new Worker(new URL('./phonemeModel.worker.js',import.meta.url),{type:'module'});
  const id=++sequence;
  return new Promise((resolve,reject)=>{
    const finish=()=>{clearTimeout(timer);active=null;worker.onmessage=null;worker.onerror=null;};
    const timer=setTimeout(()=>{
      reject(new Error('Local phoneme recognition timed out. Try again on a desktop device.'));
      worker.terminate();worker=null;active=null;
    },600000);
    active={reject,finish};
    worker.onmessage=({data})=>{
      if(data.id!==id)return;
      if(data.progress){notify(data.progress);return;}
      finish();
      if(data.error)reject(new Error(data.error));else resolve(data.tokens);
    };
    worker.onerror=e=>{finish();worker.terminate();worker=null;reject(new Error(e.message||'Local phoneme worker failed.'));};
    worker.postMessage({id,samples},[samples.buffer]);
  });
}
export function cancelPhonemeDetection(){
  if(active){const {reject,finish}=active;finish();reject(new Error('Detection cancelled.'));}
  worker?.terminate();worker=null;
}

async function pcm16k(bytes){
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!Context)throw new Error('This browser cannot decode recorded audio.');
  let context;
  try{
    try{context=new Context({sampleRate:16000});}catch{context=new Context();}
    const audio=await context.decodeAudioData(bytes);
    if(!audio.length||audio.duration>120)throw new Error('Recording is empty or longer than the two-minute analysis limit.');
    const count=Math.floor(audio.duration*16000), ratio=audio.sampleRate/16000, samples=new Float32Array(count);
    const channels=Array.from({length:audio.numberOfChannels},(_,i)=>audio.getChannelData(i));
    for(let i=0;i<count;i++){
      const pos=i*ratio,low=Math.floor(pos),high=Math.min(low+1,audio.length-1),fraction=pos-low;
      for(const c of channels)samples[i]+=(c[low]*(1-fraction)+c[high]*fraction)/channels.length;
    }
    return {samples,duration:audio.duration};
  }finally{await context?.close().catch(()=>{});}
}

const recordings=new Map();
export async function loadStoredIpaEvidence(verse,word,notify=()=>{},signal){
  notify('Finding saved recording…');
  const recording=await lookupRecordedVerse(verse.ref,{buildUrl:clipUrl,signal});
  if(!recording)throw new Error('No stored recording. Nothing was synthesised.');
  if(signal?.aborted)throw new Error('Detection cancelled.');
  const response=await base44.functions.invoke('wordAuditEvidence',{ref:verse.ref,word,occurrence:verse.occurrence||1,text:verse.text,recordingRef:recording.ref,url:recording.url,...(!word?{mode:'verse'}:{})});
  const evidence=response.data??response;
  if(evidence.error)throw new Error(evidence.error);
  if(signal?.aborted)throw new Error('Detection cancelled.');
  return {evidence,recording};
}
export async function recognizeStoredIpa(recording,notify=()=>{},signal){
  let result=recordings.get(recording.url);
  if(!result){
    notify('Downloading saved MP3…');
    const file=await fetch(recording.url,{signal:signal||AbortSignal.timeout(20000)});
    if(!file.ok)throw new Error('Saved MP3 could not be downloaded.');
    const bytes=await file.arrayBuffer();
    if(!bytes.byteLength||bytes.byteLength>1500000)throw new Error('Recording exceeds analysis size limit.');
    const {samples,duration}=await pcm16k(bytes);
    if(signal?.aborted)throw new Error('Detection cancelled.');
    const tokens=await localRecognition(samples,notify);
    result={tokens,duration};
    if(recordings.size>=10)recordings.delete(recordings.keys().next().value);
    recordings.set(recording.url,result);
  }
  return result;
}
export async function detectStoredIpa(verse,word,notify=()=>{},signal){
  const {recording,evidence}=await loadStoredIpaEvidence(verse,word,notify,signal);
  return {...await recognizeStoredIpa(recording,notify,signal),evidence,recording};
}
