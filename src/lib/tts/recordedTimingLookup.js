// Exact take and reference first. A chapter announcement's MP3 may be
// shared across many books, so an unscoped ten-row URL query is insufficient.
export const canonicalTimingRef=ref=>String(ref||'').replace(/^JUD:/,'JDE:').replace(/^([1-3A-Z]{3}:\d{1,3}:[^:]+):(?:h\d+|v\d+|p\d+)$/,'$1');
const rows=page=>Array.isArray(page)?page:page?.items||[];
export async function lookupExactRecordedTiming(entity,ref,url){
  const canonical=canonicalTimingRef(ref);
  if(!canonical||!url)return null;
  const refs=[canonical,...(canonical.startsWith('JDE:')?['JUD:'+canonical.slice(4)]:[])];
  for(const candidate of refs){
    const page=await entity.filter({ref:candidate,audio_url:url},{sort:'-created_date',limit:10});
    const match=rows(page).find(row=>row.audio_url===url&&canonicalTimingRef(row.ref)===canonical);
    if(match)return match;
  }
  // For identical chapter-announcement audio and the identical printed
  // number only, a measured copy for another book is the same spoken unit.
  const chapter=canonical.match(/^[1-3A-Z]{3}:(\d{1,3}):chapter$/);
  if(chapter){
    const page=await entity.filter({audio_url:url,ref:{$regex:'^[1-3A-Z]{3}:'+chapter[1]+':chapter$'}},{sort:'-created_date',limit:10});
    return rows(page).find(row=>row.audio_url===url&&canonicalTimingRef(row.ref).match(/^[1-3A-Z]{3}:(\d{1,3}):chapter$/)?.[1]===chapter[1])||null;
  }
  return null;
}
