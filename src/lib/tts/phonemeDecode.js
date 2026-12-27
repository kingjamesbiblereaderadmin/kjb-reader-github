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
    const special = !token || token.startsWith('<');
    if (!special && best !== previous) result.push({token,start:f*frameSeconds,end:(f+1)*frameSeconds});
    else if (!special && result.length) result[result.length-1].end = (f+1)*frameSeconds;
    previous = best;
  }
  return result;
}

export function phonemesInRange(tokens, start, end) {
  return tokens.filter(t => (t.start + t.end) / 2 >= start && (t.start + t.end) / 2 < end)
    .map(t => t.token).join(' ').trim();
}
export function comparableIpa(value) {
  return String(value || '').normalize('NFC').replace(/[\s/\[\]ˈˌ.͜͡]/gu,'').replace(/ɡ/g,'g').replace(/ɹ/g,'r');
}
export function compareIpa(detected, expected) {
  const a=comparableIpa(detected), b=comparableIpa(expected);
  return a&&b?(a===b?'similar':'different'):'unknown';
}
