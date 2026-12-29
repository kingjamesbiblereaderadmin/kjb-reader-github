// Reference-aware assessment and explicit administrator timing, not a
// fabricated fallback for a failed transcription.
export const auditPrintedText = (text) => text.replace(/[[\]]/g,'').replace(/([A-Za-z])[¶\uFFFD\u000F]/g,"$1'").replace(/(^|[\s(])[¶\uFFFD\u000F](?=[a-z])/g,'$1Æ').replace(/[¶\uFFFD\u000F]/g,' ').replace(/[\u2019\u2018\u02bc]/g,"'");
export const auditTokens = text => [...auditPrintedText(text).matchAll(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)].map(m=>m[0]);
const normalized = text => String(text||'').normalize('NFKD').toLowerCase().replace(/æ/g,'ae').replace(/[^\p{L}\p{N}]/gu,'');
export function checkedAuditIntervals(text, duration, words) {
  const expected=auditTokens(text);
  if(!Number.isFinite(duration)||duration<=0||duration>300||expected.length<1||expected.length>250||!Array.isArray(words)||words.length!==expected.length)return null;
  const result=[];
  for(let i=0;i<expected.length;i++){
    const word=words[i];
    if(!word||word.text!==expected[i]||!Number.isFinite(word.start)||!Number.isFinite(word.end)||word.start<0||word.start>=duration||word.end<=word.start||word.end>duration+0.002||i>0&&word.start<=result[i-1].start)return null;
    result.push({text:expected[i],start:word.start,end:Math.min(duration,word.end)});
  }
  return result;
}
export function referenceAssessmentIntervals(text,duration,response){
  const expected=auditTokens(text),items=response?.NBest?.[0]?.Words;
  if(!Array.isArray(items)||items.length>250||!(response.RecognitionStatus==='Success'||response.RecognitionStatus===0))return {words:null,suggestions:[]};
  const suggestions=items.map(w=>({text:String(w.Word||'').slice(0,100),start:Number(w.Offset)/1e7,end:(Number(w.Offset)+Number(w.Duration))/1e7,error:String(w.PronunciationAssessment?.ErrorType||w.ErrorType||'')}))
    .filter(w=>w.text&&Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.start>=0&&w.end>w.start&&w.end<=duration+0.002&&w.error!=='Omission');
  // An inserted, omitted or split word is left for manual review. A
  // mispronunciation flag is not an omission: pronunciation is judged by ear.
  if(items.length!==expected.length||suggestions.length!==expected.length||suggestions.some((w,i)=>w.error==='Insertion'||normalized(w.text)!==normalized(expected[i])))return {words:null,suggestions};
  const words=checkedAuditIntervals(text,duration,suggestions.map((w,i)=>({...w,text:expected[i]})));
  return {words,suggestions};
}
export function checkedAssessmentWav(encoded) {
  if(typeof encoded!=='string'||!encoded.length||encoded.length>1300000)return null;
  let bytes;
  try{bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));}catch{return null;}
  if(bytes.length<46||bytes.length>960044)return null;
  const v=new DataView(bytes.buffer),tag=(i)=>String.fromCharCode(...bytes.subarray(i,i+4));
  if(tag(0)!=='RIFF'||tag(8)!=='WAVE'||tag(12)!=='fmt '||tag(36)!=='data'||v.getUint32(4,true)!==bytes.length-8||v.getUint32(16,true)!==16||v.getUint16(20,true)!==1||v.getUint16(22,true)!==1||v.getUint32(24,true)!==16000||v.getUint32(28,true)!==32000||v.getUint16(32,true)!==2||v.getUint16(34,true)!==16||v.getUint32(40,true)!==bytes.length-44||(bytes.length-44)%2)return null;
  return {bytes,duration:(bytes.length-44)/32000};
}
export async function assessAuditReference(text,wav,key){
  const params=new TextEncoder().encode(JSON.stringify({ReferenceText:auditPrintedText(text).trim(),GradingSystem:'HundredMark',Granularity:'Word',Dimension:'Comprehensive',EnableMiscue:'True'}));
  let binary='';for(let i=0;i<params.length;i+=8192)binary+=String.fromCharCode(...params.subarray(i,i+8192));
  const response=await fetch('https://southeastasia.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-GB&format=detailed',{
    method:'POST',headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'audio/wav; codecs=audio/pcm; samplerate=16000','Accept':'application/json','Pronunciation-Assessment':btoa(binary)},body:wav.bytes,signal:AbortSignal.timeout(30000)
  });
  if(!response.ok)throw new Error('Reference alignment service: '+response.status);
  return referenceAssessmentIntervals(text,wav.duration,await response.json());
}
