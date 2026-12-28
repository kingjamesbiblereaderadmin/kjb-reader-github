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
