// The queue identifies the spoken take, not the searched word. Duplicate
// word cards in one verse share a single analysis. A trial is never confused
// with the saved recording, even while its timestamps are being prepared.
export function auditIpaJob(unit,revision='',take=null) {
  const trial=!!take?.trial;
  const url=take?.url||'';
  const key=JSON.stringify([unit.ref,unit.text,trial?'trial':'saved',revision||'',url,trial?!!take?.timing:null]);
  return {key,unit,take,waiting:trial&&!url};
}

export function orderAuditIpaJobs(entries,priorityGroup=''){
  const chosen=entries.find(entry=>entry.groupKey===priorityGroup);
  const ordered=chosen?[chosen,...entries.filter(entry=>entry!==chosen)]:entries;
  const seen=new Set();
  return ordered.filter(job=>!seen.has(job.key)&&(seen.add(job.key),true));
}
export function nextAuditIpaJob(jobs,completed){
  return jobs.find(job=>!job.waiting&&!completed.has(job.key))||null;
}
export function auditIpaQueueCounts(jobs,completed){
  const settled=jobs.map(job=>completed.get(job.key)).filter(Boolean);
  return {total:jobs.length,checked:settled.length,detected:settled.filter(result=>result.rows?.some(row=>row.ipa)).length,unavailable:settled.filter(result=>!result.rows?.some(row=>row.ipa)).length};
}

export function rememberAuditIpaResult(cache,key,result,visibleKeys,limit=120){
  const next=new Map(cache);next.delete(key);next.set(key,result);
  // Never evict a currently displayed verse and accidentally queue it again.
  for(const id of next.keys()){
    if(next.size<=Math.max(limit,visibleKeys.size))break;
    if(!visibleKeys.has(id))next.delete(id);
  }
  return next;
}
