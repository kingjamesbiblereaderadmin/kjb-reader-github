import * as ort from 'onnxruntime-web/wasm';
import wasmPath from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';
import mjsPath from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url';
import { decodeCtc,normalizePhonemeAudio } from './phonemeDecode';

const MODEL = 'https://huggingface.co/KXRM/wav2vec2-lv-60-espeak-cv-ft-onnx/resolve/e778443e0e8b6326c3f3971fabf9105a563b0610/';
const MODEL_SIZE = 355394026;
const CACHE = 'kjb-phoneme-model-e778443';
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = {wasm:new URL(wasmPath,self.location.href).href,mjs:new URL(mjsPath,self.location.href).href};
let session, vocabulary;

async function getModel(progress) {
  const cache = await caches.open(CACHE).catch(()=>null);
  const url=MODEL+'phonemes_int8.onnx';
  const cached=await cache?.match(url).catch(()=>null);
  if(cached) {progress('Loading cached phoneme model…');return new Uint8Array(await cached.arrayBuffer());}
  const response=await fetch(url,{signal:AbortSignal.timeout(240000)});
  if(!response.ok||!response.body) throw new Error('Phoneme model download failed (HTTP '+response.status+').');
  // Cache the stream independently of the inference copy. If the browser
  // denies quota, the session can still use the downloaded model.
  const saving=cache?.put(url,response.clone()).catch(()=>{});
  const reader=response.body.getReader();
  const bytes=new Uint8Array(MODEL_SIZE);
  let offset=0,last=-1;
  while(true) {
    const {done,value}=await reader.read();
    if(done) break;
    if(offset+value.length>bytes.length) throw new Error('Unexpected model file size.');
    bytes.set(value,offset);offset+=value.length;
    const percent=Math.floor(100*offset/MODEL_SIZE);
    if(percent!==last){last=percent;progress('Downloading pronunciation model… '+percent+'%');}
  }
  if(offset!==MODEL_SIZE) throw new Error('Model download was incomplete.');
  // Cache writing can be slow; inference can begin from the downloaded bytes.
  void saving;
  return bytes;
}

async function initialise(progress) {
  if(session)return;
  progress('Preparing local phoneme model…');
  const response=await fetch(MODEL+'vocab.json',{signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw new Error('Phoneme vocabulary unavailable.');
  const vocab=await response.json();
  vocabulary=Object.fromEntries(Object.entries(vocab).map(([token,id])=>[id,token]));
  const model=await getModel(progress);
  progress('Initialising local recognition…');
  session=await ort.InferenceSession.create(model,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
}
self.onmessage=async({data})=>{
  const {id,samples}=data;
  const progress=message=>self.postMessage({id,progress:message});
  try {
    await initialise(progress);
    const rate=16000, total=samples.length/rate, step=10, overlap=0.75;
    const tokens=[];
    for(let at=0;at<total;at+=step){
      const from=Math.max(0,at-overlap),to=Math.min(total,at+step+overlap);
      const chunk=samples.slice(Math.round(from*rate),Math.round(to*rate));
      if(chunk.length<400)continue;
      progress('Analysing recording… '+Math.min(Math.ceil(total),Math.ceil(at+step))+' of '+Math.ceil(total)+' seconds of audio');
      const result=await session.run({audio:new ort.Tensor('float32',normalizePhonemeAudio(chunk),[1,chunk.length])});
      const tensor=result.logits;
      if(!tensor||tensor.dims.length!==3)throw new Error('Unexpected phoneme model output.');
      const decoded=decodeCtc(tensor.data,tensor.dims[1],tensor.dims[2],vocabulary);
      for(const t of decoded){
        const start=t.start+from,end=t.end+from,mid=(start+end)/2;
        if(mid>=at&&mid<Math.min(at+step,total))tokens.push({token:t.token,start,end});
      }
    }
    self.postMessage({id,tokens});
  }catch(error){ self.postMessage({id,error:error.message||'Local recognition failed.',fatal:!session}); }
};
