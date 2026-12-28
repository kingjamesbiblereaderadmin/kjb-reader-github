// CTC greedy phoneme decoding. Preserve blank-separated repetitions and
// approximate 20ms frame times instead of pretending the estimate is exact IPA.
export function decodeCtc(logits, frames, vocabSize, vocabulary, frameSeconds = 0.02) {
  if (logits.length !== frames * vocabSize) throw new Error('Unexpected phoneme model output');
  const result = [];
  let previous = -1;
  for (let f = 0; f < frames; f++) {
    const offset = f * vocabSize;
    let best = 0;
    for (let k = 1; k < vocabSize; k++) if (logits[offset + k] > logits[offset + best]) best = k;
    const token = vocabulary[best];
    const special = !token || token.startsWith('<') || token==='|' || !token.trim();
    if(!special){
      // CTC emission timing is approximate. Retain the strongest actual
      // frame, and its posterior as a heuristic (not a calibrated accuracy).
      let sum=0;
      for(let k=0;k<vocabSize;k++)sum+=Math.exp(logits[offset+k]-logits[offset+best]);
      const confidence=1/sum,peak=(f+.5)*frameSeconds;
      if(best!==previous)result.push({token,start:f*frameSeconds,end:(f+1)*frameSeconds,peak,confidence});
      else if(result.length){
        const last=result[result.length-1];
        last.end=(f+1)*frameSeconds;
        if(confidence>last.confidence){last.confidence=confidence;last.peak=peak;}
      }
    }
    previous = best;
  }
  return result;
}

export function phonemesInRange(tokens, start, end) {
  return tokens.filter(t => (t.start + t.end) / 2 >= start && (t.start + t.end) / 2 < end)
    .map(t => t.token).join(' ').trim();
}
// Attribute each detected sound at most once. Measured word clocks and CTC
// frames come from different recognizers, so allow a small gap tolerance.
// Never stretch a word into its neighbour or invent a missing phoneme.
export function alignPhonemeTokens(clock,tokens,duration,{gapTolerance=.09,ambiguity=.018}={}){
  const ranges=Array.from(clock||[],(end,i)=>({i,start:clock.starts?.[i],end:Math.min(end,duration)}))
    .filter(r=>Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.end>r.start);
  const assigned=new Map(ranges.map(r=>[r.i,{tokens:[],uncertain:false,boundaryAdjusted:false}]));
  for(const token of tokens||[]){
    if(!token.token||!Number.isFinite(token.start)||!Number.isFinite(token.end)||token.end<=token.start)continue;
    const mid=(token.start+token.end)/2;
    const peak=Number.isFinite(token.peak)&&token.peak>=token.start&&token.peak<=token.end?token.peak:mid;
    const candidates=ranges.map(r=>({...r,distance:Math.max(r.start-peak,peak-r.end,0),contains:peak>=r.start&&peak<r.end,
      overlap:Math.max(0,Math.min(token.end,r.end)-Math.max(token.start,r.start))}))
      .filter(r=>r.distance<=gapTolerance)
      .sort((a,b)=>Number(b.contains)-Number(a.contains)||a.distance-b.distance||b.overlap-a.overlap||a.i-b.i);
    const first=candidates[0],second=candidates[1];
    if(!first)continue;
    // A gap token equally close to two words, or an emission equally
    // overlapping two measured words, is unsafe to assign to either.
    if(second&&((!first.contains&&!second.contains&&Math.abs(second.distance-first.distance)<ambiguity)||
      (first.contains&&second.contains&&Math.abs(first.overlap-second.overlap)<ambiguity))){
      assigned.get(first.i).uncertain=true;assigned.get(second.i).uncertain=true;continue;
    }
    const result=assigned.get(first.i);
    result.tokens.push(token);
    if(!first.contains){result.boundaryAdjusted=true;result.uncertain=true;}
    if(Number.isFinite(token.confidence)&&token.confidence<.55)result.uncertain=true;
  }
  return assigned;
}

export function comparableIpa(value) {
  return String(value || '').normalize('NFC').replace(/[\s/\[\]ˈˌ.͜͡]/gu,'').replace(/ɡ/g,'g').replace(/ɹ/g,'r');
}
export function compareIpa(detected, expected) {
  const a=comparableIpa(detected), b=comparableIpa(expected);
  return a&&b?(a===b?'similar':'different'):'unknown';
}


// Wav2Vec2 feature extraction normally standardizes each input waveform.
// The raw ONNX inference bypasses the framework's audio feature extractor.
export function normalizePhonemeAudio(samples) {
  if (!samples.length) return samples;
  let mean=0;
  for(const v of samples)mean+=v;
  mean/=samples.length;
  let variance=0;
  for(const v of samples)variance+=(v-mean)**2;
  const scale=Math.sqrt(variance/samples.length+1e-7);
  return Float32Array.from(samples,v=>(v-mean)/scale);
}


// Keep the actual acoustic estimate separate from the dictionary or saved
// instruction; a mismatch is evidence to listen, never an automatic fix.
export function mergeAuditIpaEstimate(reference,detected){
  if(!detected?.ipa)return reference;
  const comparison=compareIpa(detected.ipa,reference?.ipa);
  const uncertain=!!detected.uncertain||comparison==='different';
  return {...reference,ipa:detected.ipa,acoustic:true,uncertain,referenceIpa:reference?.ipa||null,referenceSource:reference?.source,
    source:'Detected audio estimate (approximate)'+(comparison==='different'?' · differs from reference; listen to verify':'')+(detected.uncertain?' · uncertain phoneme or boundary':'')};
}
