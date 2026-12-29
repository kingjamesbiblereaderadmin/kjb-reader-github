import {printedText} from './wordAudit.js';
import {wordClockTokens} from './wordClock.js';
export const timingWords=text=>wordClockTokens(printedText(text)).map(m=>m[0]);
const normal=text=>String(text||'').normalize('NFKD').toLowerCase().replace(/æ/g,'ae').replace(/[^\p{L}\p{N}]/gu,'');
export function seedTimingDraft(text,suggestions=[]){
  const words=timingWords(text),valid=suggestions.filter(w=>w&&w.error!=='Insertion'&&w.error!=='Omission'&&Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.start>=0&&w.end>w.start);
  const exact=words.length===valid.length&&words.every((w,i)=>normal(w)===normal(valid[i].text));
  let last=-1;
  return words.map((word,i)=>{
    const key=normal(word);
    let index=exact?i:-1;
    if(!exact&&words.filter(w=>normal(w)===key).length===1&&valid.filter(w=>normal(w.text)===key).length===1)index=valid.findIndex(w=>normal(w.text)===key);
    if(index<=last)return {text:word,start:'',end:''};
    last=index;
    return {text:word,start:valid[index].start.toFixed(3),end:valid[index].end.toFixed(3)};
  });
}
export function numericTimingDraft(rows,duration){
  if(!Number.isFinite(duration)||duration<=0||duration>300||!rows.length||rows.length>250)return null;
  const words=rows.map(row=>({...row,start:row.start===''?NaN:Number(row.start),end:row.end===''?NaN:Number(row.end)}));
  return words.every((w,i)=>Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.start>=0&&w.start<duration&&w.end>w.start&&w.end<=duration+0.002&&(i===0||w.start>words[i-1].start))?words:null;
}
export function endsFromOnsets(rows,duration){
  return rows.map((row,i)=>({...row,end:row.end!==''?row.end:(i===rows.length-1&&Number.isFinite(duration)?duration.toFixed(3):(rows[i+1]?.start??''))}));
}
