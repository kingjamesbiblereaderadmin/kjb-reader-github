// Promote only the exact measured audio that the server has accepted.
// A late publish response must never change a newer trial or another verse.
export function promotePublishedTrial(state,ref,trialUrl,recording,timing){
  if(!state?.trial||state.phase!=='ready'||state.row?.ref!==ref||!trialUrl||state.trialUrl!==trialUrl||!recording?.url)return state;
  const {trial,trialUrl:discarded,startedAt,stage,...rest}=state;
  return {...rest,phase:'ready',playbackKind:'published',recording,timing,message:''};
}

export function canApproveAuditUnit({ready,applying,regenerating,unit,plan,playback}){
  if(!ready||applying||regenerating||!unit||!plan)return false;
  // A rejected/unpublished trial for this verse must not be approved as saved.
  return playback?.row?.ref!==unit.ref||(!playback.trial&&playback.phase!=='loading');
}

// Advance only forward through the caller's current search/review scope.
// Passing a single occurrence can land on a repeat in the same verse;
// approving a complete verse excludes all its other occurrences.
export function nextPublishedReviewIndex(refs,current,eligible,wholeVerse=false){
  const ref=refs[current]?.ref;
  return eligible.find(index=>index>current&&(!wholeVerse||refs[index]?.ref!==ref));
}

// Whole-verse approval is itself an explicit review decision. It does not
// depend on a preceding pronunciation push or a replayed trial.
export function shouldAdvanceAuditReview({wholeVerse=false,explicit=false,published=false}={}){
  return wholeVerse||explicit||published;
}
