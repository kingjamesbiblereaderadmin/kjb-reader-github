// Match recorded words to the printed words, never divide audio time by text length.
export const wordClockTokens = (text) => [...String(text || '').matchAll(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)];
const tokens = text => wordClockTokens(text).map(m=>m[0]);
const normal = (word) => String(word || '').normalize('NFKD').toLowerCase().replace(/æ/g, 'ae').replace(/[^\p{L}\p{N}]/gu, '');

export function buildWordClock(text, recording) {
  const source = tokens(text).map(normal);
  const heard = recording?.words || [];
  const target = heard.map((w) => normal(w.text));
  const n = source.length, m = target.length;
  if (!n || !m || n > 250 || m > 250 || heard.some((w,i)=>
    !Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<w.start||(i>0&&w.start<heard[i-1].start))) return null;
  const table = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      table[i][j] = source[i] === target[j] ? 1 + table[i + 1][j + 1] : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  // One Hebrew name may be recognised as several syllables. Its complete
  // measured span is still the one printed word, not an estimated duration.
  if (n === 1) { const clock = [heard[m - 1].end]; clock.starts = [heard[0].start]; return clock; }
  // Short chapter labels may recognise a number as several spoken words.
  const numericLabel = n <= 3 && source.some((word) => /^\d+$/.test(word)) && table[0][0] > 0;
  if (!numericLabel && table[0][0] / Math.max(n, m) < 0.55) return null;
  // A fully matching count and exact words in identical positions are strong
  // evidence for substitutions (e.g. "denieth" recognised as "denied").
  // Prefer the positional alignment if it matches as many tokens as the LCS;
  // otherwise repeated words could shift the whole run by one position.
  if (n===m&&source.filter((word,index)=>word===target[index]).length===table[0][0]) {
    let end=0;const clock=heard.map(w=>(end=Math.max(end,w.end)));
    clock.starts=heard.map(w=>w.start);
    return clock;
  }
  const anchors = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (source[i] === target[j]) { anchors.push([i++, j++]); }
    else if (table[i + 1][j] >= table[i][j + 1]) i += 1;
    else j += 1;
  }
  const ends = new Array(n);
  const starts = new Array(n);
  let previousSource = -1, previousHeard = -1;
  for (const [si, hi] of [...anchors, [n, m]]) {
    // The recogniser may spell a run of archaic words differently. If both
    // sides have the same number of words, preserve EACH measured interval
    // in order rather than stamping the entire run with its first onset.
    const printedGap = si - previousSource - 1;
    const heardGap = hi - previousHeard - 1;
    if (printedGap === heardGap) {
      for (let k=1;k<=printedGap;k++) {
        const measured=heard[previousHeard+k];
        starts[previousSource+k]=measured.start;
        ends[previousSource+k]=measured.end;
      }
    } else if (printedGap === 1 && heardGap > 0) {
      // One respelt or hyphenated word can produce several recogniser tokens.
      starts[previousSource+1]=heard[previousHeard+1].start;
      ends[previousSource+1]=heard[hi-1].end;
    } else if (printedGap > 0) {
      // No individual measured boundary exists for every printed word here.
      // Do not manufacture timings or jump several highlights at once.
      return null;
    }
    if (si < n) { ends[si] = heard[hi].end; starts[si] = heard[hi].start; }
    previousSource = si;
    previousHeard = hi;
  }
  for (let k = 1; k < ends.length; k += 1) {
    ends[k] = Math.max(ends[k - 1], ends[k]);
    starts[k] = Math.max(starts[k - 1], starts[k]);
  }
  ends.starts = starts;
  return ends;
}

// Paint from measured STARTS, not the previous word's recognised end. Small
// overlaps in speech recognition must never hold the highlight a word behind.
// Lead is measured in real listening seconds, then converted to source audio
// seconds. At half/double speed a fixed source-time offset feels very different.
export function speakingWordAt(clock, seconds, playbackRate=1, leadSeconds=0.08) {
  if (!clock?.length || !Number.isFinite(seconds)) return -1;
  const starts = clock.starts;
  if (!starts?.length) return completedWordsAt(clock, seconds);
  let lo = 0, hi = starts.length;
  const displayTime = seconds + leadSeconds * (Number.isFinite(playbackRate)&&playbackRate>0?playbackRate:1);
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (starts[mid] <= displayTime) lo = mid + 1; else hi = mid;
  }
  return lo - 1;
}

export function completedWordsAt(clock, seconds) {
  let lo = 0, hi = clock.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (clock[mid] <= seconds) lo = mid + 1; else hi = mid;
  }
  return lo;
}