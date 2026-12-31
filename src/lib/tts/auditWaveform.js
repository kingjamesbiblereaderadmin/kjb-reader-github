// A waveform is derived from the actual retained audio, never estimated from text.
export function waveformPeaks(buffer, bins=4096){
  const n=buffer.length, count=Math.min(n,bins);
  if(!count||!buffer.numberOfChannels)return [];
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  return Array.from({length:count},(_,i)=>{
    const from=Math.floor(i*n/count),to=Math.floor((i+1)*n/count);
    let low=0,high=0;
    for(const channel of channels)for(let j=from;j<to;j++){low=Math.min(low,channel[j]);high=Math.max(high,channel[j]);}
    return [low,high];
  });
}
export const clampTime=(time,min,max)=>Math.max(min,Math.min(max,time));
export const validBoundary=value=>value!==''&&value!=null&&Number.isFinite(Number(value));
export function timelineTime(fraction,start,span){return start+clampTime(fraction,0,1)*span;}
export function timingWindow(duration,zoom,center){
  const span=duration/zoom;
  return {span,start:clampTime(center-span/2,0,Math.max(0,duration-span))};
}
export function wordAtTime(rows,time){
  return rows.findIndex(row=>validBoundary(row.start)&&validBoundary(row.end)&&time>=Number(row.start)&&time<Number(row.end));
}
export function draggedBoundary(rows,index,field,time,duration){
  if(!rows[index]||!Number.isFinite(time)||!Number.isFinite(duration)||duration<=0)return null;
  const row=rows[index],previous=rows.slice(0,index).reverse().find(x=>validBoundary(x.start)),next=rows.slice(index+1).find(x=>validBoundary(x.start));
  let min=0,max=duration;
  if(field==='start'){
    if(previous)min=Number(previous.start)+0.001;
    if(next)max=Math.min(max,Number(next.start)-0.001);
    if(validBoundary(row.end))max=Math.min(max,Number(row.end)-0.001);
    max=Math.min(max,duration-0.001);
  }else if(field==='end'){
    if(validBoundary(row.start))min=Number(row.start)+0.001;
  }else return null;
  return min<=max?clampTime(time,min,max).toFixed(3):null;
}
