// Promote only the exact measured audio that the server has accepted.
// A late publish response must never change a newer trial or another verse.
export function promotePublishedTrial(state,ref,trialUrl,recording,timing){
  if(!state?.trial||state.phase!=='ready'||state.row?.ref!==ref||!trialUrl||state.trialUrl!==trialUrl||!recording?.url)return state;
  const {trial,trialUrl:discarded,startedAt,stage,...rest}=state;
  return {...rest,phase:'ready',recording,timing,message:''};
}

export function canApproveAuditUnit({ready,applying,regenerating,unit,plan,playback}){
  if(!ready||applying||regenerating||!unit||!plan)return false;
  // A rejected/unpublished trial for this verse must not be approved as saved.
  return playback?.row?.ref!==unit.ref||(!playback.trial&&playback.phase!=='loading');
}
