// A saved cursor follows the word, not its changing list index. Completing
// an item under Not fully reviewed moves to the next matching word without
// skipping one because the earlier item vanished.
export function resolveAuditWordPosition(rows,cursor={},alphabetical=true){
  const size=rows.length;
  if(!size)return 0;
  const word=cursor.word||'';
  if(word){
    const exact=rows.findIndex(row=>row.word===word);
    if(exact>=0)return exact;
    if(alphabetical){
      const next=rows.findIndex(row=>row.word.localeCompare(word)>=0);
      return next<0?size:next;
    }
  }
  return Math.max(0,Math.min(size,Number.isInteger(cursor.index)?cursor.index:0));
}

export function auditWordNeighbours(rows,cursor,alphabetical=true){
  const index=resolveAuditWordPosition(rows,cursor,alphabetical);
  const present=rows[index]?.word===cursor?.word;
  return {index,present,previous:index>0?index-1:-1,next:present?index+1:index};
}

// Keep the ordered original scope separate from the pending result list:
// previous can revisit resolved items; next still follows the review filter.
export function auditScopedNeighbours(scope,pending,current,key){
  const index=scope.findIndex(item=>key(item)===current);
  const pendingKeys=new Set(pending.map(key));
  return {index,previous:index<0?scope.at(-1):scope[index-1],next:index<0?undefined:scope.slice(index+1).find(item=>pendingKeys.has(key(item)))};
}

export function auditOccurrenceNeighbours(refs,scope,pending,index){
  const ref=refs[index]?.ref;
  return {
    previousOccurrence:scope.findLast(i=>i<index),
    nextOccurrence:pending.find(i=>i>index),
    previousVerse:scope.findLast(i=>i<index&&refs[i].ref!==ref),
    nextVerse:pending.find(i=>i>index&&refs[i].ref!==ref),
  };
}

// Show positions relative to the active filters. A deliberately reopened
// reviewed occurrence has a separate, clearly labelled unfiltered position.
export function auditFilteredPosition(refs,index,scope,eligible){
  const outsideFilter=!eligible.includes(index);
  const positions=outsideFilter?scope:eligible;
  const current=refs[index]?.ref;
  const verses=[...new Set(positions.map(i=>refs[i]?.ref).filter(Boolean))];
  return {outsideFilter,occurrence:positions.indexOf(index)+1,occurrences:positions.length,
    verse:verses.indexOf(current)+1,verses:verses.length};
}

// A selected unit may use the same cursor as a deliberate revisit. The
// cursor alone does not mean the current item is excluded by the filter.
export function isAuditOutsideFilter(cursor,ref,word,position,eligibleRefs){
  if(!cursor)return false;
  if(cursor.ref===ref)return (eligibleRefs!=null&&!eligibleRefs.has(ref))||!!position?.outsideFilter;
  return !!cursor.word&&cursor.word===word&&!!position?.outsideFilter;
}
