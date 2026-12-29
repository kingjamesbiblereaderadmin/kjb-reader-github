import {getSavedAuditRecording,invalidateSavedAuditRecording} from './savedAuditRecording';
import {downloadAuditAudio} from './auditAudioDownload';
import {base44} from '@/api/base44Client';
import {lookupExactRecordedTiming} from '@/lib/tts/recordedTimingLookup';
import {ipaDeadline} from './ipaDeadline';

let worker=null;
let sequence=0;
let active=null;
const modelError=message=>Object.assign(new Error(message),{code:'IPA_MODEL_UNAVAILABLE'});
function localRecognition(samples,notify) {
  if(active) throw new Error('Another recognition is running.');
  if(!worker){try{worker=new Worker(new URL('./phonemeModel.worker.js',import.meta.url),{type:'module'});}catch(e){throw modelError(e.message||'Local phoneme worker could not start.');}}
  const id=++sequence;
  return new Promise((resolve,reject)=>{
    const finish=()=>{clearTimeout(timer);active=null;worker.onmessage=null;worker.onerror=null;};
    const timer=setTimeout(()=>{
      reject(modelError('Local phoneme recognition timed out. Try again on a desktop device.'));
      worker.terminate();worker=null;active=null;
    },600000);
    active={reject,finish};
    worker.onmessage=({data})=>{
      if(data.id!==id)return;
      if(data.progress){notify(data.progress);return;}
      finish();
      if(data.error)reject(data.fatal?modelError(data.error):new Error(data.error));else resolve(data.tokens);
    };
    worker.onerror=e=>{finish();worker.terminate();worker=null;reject(modelError(e.message||'Local phoneme worker failed.'));};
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
  const recording=await ipaDeadline('Saved recording lookup',15000,signal,()=>getSavedAuditRecording(verse.ref));
  if(!recording)throw new Error('No stored recording. Nothing was synthesised.');
  if(signal?.aborted)throw new Error('Detection cancelled.');
  const response=await ipaDeadline('Saved IPA evidence lookup',25000,signal,()=>base44.functions.invoke('wordAuditEvidence',{ref:verse.ref,word,occurrence:verse.occurrence||1,text:verse.text,recordingRef:recording.ref,url:recording.url,...(!word?{mode:'verse'}:{})}));
  const evidence=response.data??response;
  if(evidence.error)throw new Error(evidence.error);
  if(signal?.aborted)throw new Error('Detection cancelled.');
  return {evidence,recording};
}
const overrideEvidenceCache=new Map();
// Read-only exact-recording evidence, not a new Azure request. When old
// recordings lack metadata the UI must distinguish the audit decision from
// confirmed synthesis instructions.
export async function loadSavedOverrideEvidence(unit,recording,signal){
  const key=JSON.stringify([unit.ref,recording.url]);
  const cached=overrideEvidenceCache.get(key);
  if(cached)return cached;
  let actual=recording;
  if(!actual.ref){
    actual=await ipaDeadline('Saved recording lookup',15000,signal,()=>getSavedAuditRecording(unit.ref));
    if(!actual||actual.url!==recording.url||!actual.ref)throw new Error('Exact recording metadata unavailable.');
  }
  const response=await ipaDeadline('Saved override lookup',20000,signal,()=>base44.functions.invoke('wordAuditEvidence',{mode:'overrides',ref:unit.ref,text:unit.text,recordingRef:actual.ref,url:actual.url}));
  const evidence=response.data??response;
  if(evidence.error||evidence.url!==actual.url)throw new Error(evidence.error||'Exact recording metadata unavailable.');
  const result={overrides:evidence.overrides||{},metadataAvailable:evidence.metadataAvailable===true,voice:evidence.voice||null,createdAt:evidence.createdAt||null,timingVersion:evidence.timingVersion??null};
  if(overrideEvidenceCache.size>=150)overrideEvidenceCache.delete(overrideEvidenceCache.keys().next().value);
  overrideEvidenceCache.set(key,result);
  return result;
}
// The automatic queue needs only the actual saved MP3 and its exact timing,
// not the dictionary/SSML evidence for every word. Use the same lookup as
// the player, including shared chapter-announcement timing.
export async function loadRecordingForIpa(unit,knownUrl,notify=()=>{},signal){
  notify('Finding saved recording…');
  const recording=knownUrl?{url:knownUrl}:await ipaDeadline('Saved recording lookup',15000,signal,()=>getSavedAuditRecording(unit.ref));
  if(!recording)throw new Error('No stored recording. Nothing was synthesised.');
  notify('Finding exact word timestamps…');
  const timing=await ipaDeadline('Word timestamp lookup',20000,signal,()=>lookupExactRecordedTiming(base44.entities.AudioTiming,unit.ref,recording.url));
  return {recording,timing};
}
export async function recognizeStoredIpa(recording,notify=()=>{},signal,unit){
  let result=recordings.get(recording.url);
  if(!result){
    notify('Downloading saved MP3…');
    const bytes=await downloadAuditAudio(recording,{signal,notify,serverDownload:unit?async take=>{
      // If the active player has only the URL, resolve the stored reference
      // before requesting bytes. Never switch to a different take/timing.
      const actual=take.ref?take:await getSavedAuditRecording(unit.ref);
      if(!actual||actual.url!==take.url||!actual.ref)throw new Error('The recording has changed. Reload the verse and retry.');
      try{
        const response=await base44.functions.invoke('wordAuditEvidence',{mode:'audio',ref:unit.ref,recordingRef:actual.ref,url:actual.url});
        return response.data??response;
      }catch(error){
        if(error.response?.status===409)invalidateSavedAuditRecording(unit.ref);
        throw error;
      }
    }:undefined});
    notify('Decoding saved MP3…');
    const {samples,duration}=await ipaDeadline('Audio decoding',30000,signal,()=>pcm16k(bytes));
    if(signal?.aborted)throw new Error('Detection cancelled.');
    const tokens=await localRecognition(samples,notify);
    result={tokens,duration};
    if(recordings.size>=60)recordings.delete(recordings.keys().next().value);
    recordings.set(recording.url,result);
  }
  return result;
}
export async function detectStoredIpa(verse,word,notify=()=>{},signal){
  const {recording,evidence}=await loadStoredIpaEvidence(verse,word,notify,signal);
  return {...await recognizeStoredIpa(recording,notify,signal,verse),evidence,recording};
}
