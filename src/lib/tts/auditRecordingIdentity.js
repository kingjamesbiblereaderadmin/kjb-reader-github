// Display only identity supplied by the exact stored TtsClip record.
export function auditRecordingIdentity(evidence){
  const voice=typeof evidence?.voice==='string'&&evidence.voice.trim()?evidence.voice.trim():null;
  let label=voice||'Voice unknown';
  if(voice==='en-GB-RyanNeural')label='Ryan Neural (UK)';
  else if(voice&&/^en-GB-Ryan:DragonHD/i.test(voice))label='Ryan Dragon HD (UK)';
  const time=evidence?.createdAt?new Date(evidence.createdAt):null;
  const savedAt=time&&Number.isFinite(time.getTime())?time:null;
  return {label,voice,savedAt};
}

// Review is independent of the recording's known or unknown voice. The
// badge describes the selected printed occurrence, not the entire verse.
export function auditRecordingReviewStatus({show,ready,word,occurrence,occurrenceCount,decision}={}){
  if(show!=='all'||!word)return null;
  const name=word+(occurrenceCount>1?' #'+occurrence:'');
  if(!ready)return {label:name+': Review status loading',className:'audit-count-left'};
  if(decision==='pass')return {label:name+': Passed',className:'audit-count-pass'};
  if(decision==='fix')return {label:name+': Fixed',className:'audit-count-fix'};
  return {label:name+': Not reviewed',className:'audit-count-left'};
}
