// Match recorded words to the printed words, never divide audio time by text length.
export const wordClockTokens = (text) => [...String(text || '').matchAll(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)];
const tokens = text => wordClockTokens(text).map(m=>m[0]);
const ordinals=Object.fromEntries('first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'.split(' ').map((w,i)=>[w,String(i+1)+'ordinal']));
const normal = (word) => {
  const w=String(word || '').normalize('NFKD').toLowerCase().replace(/æ/g, 'ae').replace(/[^\p{L}\p{N}]/gu, '');
  const match=w.match(/^(\d+)(st|nd|rd|th)$/);
  if(match){const n=Number(match[1]),suffix=n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th');if(match[2]===suffix)return String(n)+'ordinal';}
  return ordinals[w]||w;
};

// Speech recognition may write numbers as digits and join printed words
// ("round about" -> "roundabout", "ill favoured" -> "ill-favored"). A single
// measured boundary cannot be divided into several invented word boundaries.
const equivalent = word=>word.replace(/favoured/g,'favored').replace(/favour/g,'favor').replace(/honour/g,'honor').replace(/colour/g,'color').replace(/labour/g,'labor');
const numbers = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((w,i)=>[w,i]));
Object.assign(numbers,{a:1,an:1,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,threescore:60,fourscore:80});
function numberValue(words) {
  let total=0,part=0,seen=false;
  for(const w of words){
    if(w==='and'){if(!seen)return null;continue;}
    if(Object.hasOwn(numbers,w)){part+=numbers[w];seen=true;continue;}
    if(w==='hundred'){part=Math.max(1,part)*100;seen=true;continue;}
    if(w==='thousand'||w==='million'){total+=Math.max(1,part)*(w==='thousand'?1000:1000000);part=0;seen=true;continue;}
    return null;
  }
  return seen?total+part:null;
}
function sameSpan(a,b){
  if(equivalent(a.join(''))===equivalent(b.join('')))return true;
  return (b.length===1&&/^\d+$/.test(b[0])&&numberValue(a)===Number(b[0]))||(a.length===1&&/^\d+$/.test(a[0])&&numberValue(b)===Number(a[0]));
}
// Find an ordered segmentation of a gap between matching anchors. A one
// for one spelling error retains its own timing; merged recognised numbers
// and compounds retain their honest full measured span. Prefer exact groups
// over guessing substitutions; reject a gap whose words have no measured span.
function mapGap(source,target){
  const n=source.length,m=target.length,memo=new Map();
  function solve(i,j){
    if(i===n&&j===m)return {score:0,spans:[]};
    if(i===n||j===m)return null;
    const key=i+','+j;if(memo.has(key))return memo.get(key);
    let best=null;
    for(let a=1;a<=Math.min(10,n-i);a++)for(let b=1;b<=Math.min(10,m-j);b++){
      const exact=sameSpan(source.slice(i,i+a),target.slice(j,j+b));
      // Multiple unknown tokens must not be assigned a fabricated boundary.
      if(!exact&&!(a===1&&b===1)&&!(n===1&&a===1&&b===m))continue;
      const next=solve(i+a,j+b);if(!next)continue;
      const score=next.score+(exact?4*(a+b):a===1&&b===1?1:0);
      if(!best||score>best.score)best={score,spans:[[i,j,a,b],...next.spans]};
    }
    memo.set(key,best);return best;
  }
  return solve(0,0)?.spans||null;
}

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
  if (!numericLabel && table[0][0] / Math.max(n, m) < 0.55 && !sameSpan(source,target)) return null;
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
  const groups = new Array(n);
  let previousSource = -1, previousHeard = -1;
  for (const [si, hi] of [...anchors, [n, m]]) {
    // The recogniser may spell a run of archaic words differently. If both
    // sides have the same number of words, preserve EACH measured interval
    // in order rather than stamping the entire run with its first onset.
    const printedGap = si - previousSource - 1;
    const heardGap = hi - previousHeard - 1;
    if(printedGap===0&&heardGap>0)return null; // Unmatched inserted speech is not a valid clock.
    if(printedGap>0){
      const spans=mapGap(source.slice(previousSource+1,si),target.slice(previousHeard+1,hi));
      if(!spans)return null;
      for(const [pi,hj,pc,hc] of spans){
        const first=previousSource+1+pi,last=first+pc-1;
        const heardFirst=previousHeard+1+hj,heardLast=heardFirst+hc-1;
        for(let k=first;k<=last;k++){
          starts[k]=heard[heardFirst].start;
          ends[k]=heard[heardLast].end;
          if(pc>1)groups[k]=[first,last];
        }
      }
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
  ends.groups = groups;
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
  const index=lo-1;
  return clock.groups?.[index]?.[0]??index;
}

export function completedWordsAt(clock, seconds) {
  let lo = 0, hi = clock.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (clock[mid] <= seconds) lo = mid + 1; else hi = mid;
  }
  return lo;
}