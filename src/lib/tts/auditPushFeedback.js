// Keep the exact card visible until the user dismisses its local publication
// result. A successful fix can otherwise disappear under "Not fully reviewed",
// which unmounts the clicked button and makes the page jump.
export function retainPushCards(cards,feedback,scope){
  const result=[...cards];
  const active=Object.values(feedback).filter(f=>f.scope===scope&&f.card).sort((a,b)=>a.position-b.position);
  for(const f of active){
    if(result.some(c=>c.key===f.card.key))continue;
    result.splice(Math.min(Math.max(0,f.position),result.length),0,{...f.card,retainedPush:true});
  }
  return result;
}
export function pushMethod(reading){
  return reading==='original:'?'original':reading.startsWith('direct:')?'respell':'ipa';
}
