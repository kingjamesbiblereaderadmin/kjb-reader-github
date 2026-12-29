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

// Always retain the filtered denominators. Revisiting a hidden occurrence
// does not add it back to the active results or swap to a different total.
export function auditFilteredPosition(refs,index,scope,eligible){
  const occurrence=eligible.indexOf(index)+1;
  const current=refs[index]?.ref;
  const verses=[...new Set(eligible.map(i=>refs[i]?.ref).filter(Boolean))];
  const verse=verses.indexOf(current)+1,outsideFilter=!occurrence;
  return {outsideFilter,occurrence,occurrences:eligible.length,verse,verses:verses.length,
    originalOccurrence:outsideFilter?scope.indexOf(index)+1:null,
    originalOccurrences:outsideFilter?scope.length:null};
}

export function auditCounterText(position,total){
  return (position>0?position.toLocaleString():'—')+'/'+total.toLocaleString();
}

// Selecting a recording can change the visual layout, but not the search
// semantics or the total produced by the active review filter.
export function auditReadingScope({termCount,hasReference,sort}){
  const singleWord=termCount===1&&!hasReference&&(sort==='auto'||sort==='az');
  const hasUnitSearch=hasReference||termCount>0;
  const readingOrder=termCount>1||sort==='reading'||sort==='longest'||(sort==='auto'&&hasUnitSearch&&!singleWord);
  return {singleWord,hasUnitSearch,readingOrder};
}

// A selected unit may use the same cursor as a deliberate revisit. The
// cursor alone does not mean the current item is excluded by the filter.
export function isAuditOutsideFilter(cursor,ref,word,position,eligibleRefs){
  if(!cursor)return false;
  if(cursor.ref===ref)return (eligibleRefs!=null&&!eligibleRefs.has(ref))||!!position?.outsideFilter;
  return !!cursor.word&&cursor.word===word&&!!position?.outsideFilter;
}

// Keep a selected printed occurrence as the anchor of the shared verse card.
// Navigating to another occurrence must not silently fall back to the first
// matching spelling (especially when the same word occurs twice).
export function selectAuditNavigationAnchor(cards,target){
  return cards.find(c=>!c.extra&&c.row.word===target?.word&&c.index===target?.index&&c.row.refs[c.index]?.ref===target?.ref)
    ||cards.find(c=>!c.extra)||cards[0];
}

// Word navigation remains independent of verse navigation. Prefer the new
// word in the current unit, then its eligible occurrences elsewhere.
export function auditWordTarget(refs,scope,eligible,currentRef,backward=false,remembered){
  const candidates=backward?scope:eligible;
  if(remembered!=null&&candidates.includes(remembered))return remembered;
  const pendingHere=eligible.find(i=>refs[i]?.ref===currentRef);
  if(pendingHere!=null)return pendingHere;
  const same=candidates.find(i=>refs[i]?.ref===currentRef);
  if(same!=null)return same;
  return eligible[0]??candidates[0];
}


// Stable positions within the search/category/reference scope, independent of
// a shrinking review-status filter. Filtered counts remain separate.
export function auditScopedPosition(refs,index,scope){
  const refsInScope=[...new Set(scope.map(i=>refs[i]?.ref).filter(Boolean))];
  return {occurrence:scope.indexOf(index)+1,occurrences:scope.length,verse:refsInScope.indexOf(refs[index]?.ref)+1,verses:refsInScope.length};
}
