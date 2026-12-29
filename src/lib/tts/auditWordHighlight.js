// Presentation-only bounds. Do not expand the timing tokens or occurrence
// index: those offsets are also used for IPA alignment and saved corrections.
const isOpening=char=>/[\p{Ps}\p{Pi}"']/u.test(char);
const isTrailing=char=>char!=='¶'&&/\p{P}/u.test(char)&&!/[\p{Ps}\p{Pi}]/u.test(char);

export function auditHighlightParts(text,spans){
  let cursor=0;
  const result=spans.map(({start,end},i)=>{
    let displayStart=start,displayEnd=end;
    // Include opening quotes/brackets touching this word and not already
    // assigned to a preceding word. Whitespace and pilcrows remain separate.
    while(displayStart>cursor&&isOpening(text[displayStart-1]))displayStart--;
    const limit=spans[i+1]?.start??text.length;
    while(displayEnd<limit&&isTrailing(text[displayEnd]))displayEnd++;
    const part={start,end,before:text.slice(cursor,displayStart),word:text.slice(displayStart,displayEnd)};
    cursor=displayEnd;
    return part;
  });
  return {result,tail:text.slice(cursor)};
}
