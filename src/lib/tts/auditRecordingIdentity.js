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
