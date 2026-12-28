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
