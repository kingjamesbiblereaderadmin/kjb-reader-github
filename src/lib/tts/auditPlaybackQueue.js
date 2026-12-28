// A gated queue never leaves a verse until the reviewer explicitly decides,
// including the final verse. Normal recording queues retain auto-advance.
export function nextReviewQueue(queue,event){
  if(!queue)return null;
  if(queue.reviewGate){
    if(event==='ended'||event==='unavailable')return queue.awaitingReview?null:{type:'waiting',...(event==='unavailable'?{unavailable:true}:{})};
    if(event!=='reviewed'||!queue.awaitingReview)return null;
  }else if(event!=='ended'&&event!=='next')return null;
  const index=queue.index+1;
  return index>=queue.rows.length?{type:'complete'}:{type:'advance',index};
}

// One recording per spoken unit, independent of repeated word occurrences.
export function matchingAuditVerses(refs,scope=null,eligible=null){
  const seen=new Set();
  return refs.filter(row=>(eligible?eligible(row):row.occurrence===1)&&(!scope||scope.has(row.ref))&&!seen.has(row.ref)&&(seen.add(row.ref),true));
}
export const canPlayAllAuditVerses=rows=>rows.length>1;
