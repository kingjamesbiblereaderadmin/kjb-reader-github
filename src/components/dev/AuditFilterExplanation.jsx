import React from 'react';

export default function AuditFilterExplanation({diagnosis,onClear,label='Show all matching recordings',busy=false,versesOnly=false}){
  if(!diagnosis)return null;
  const {initial,reductions}=diagnosis;
  return <div className="audit-filter-card space-y-2 text-xs" role="status" aria-label="Why no search results">
    <p className="font-semibold text-sm">{versesOnly?'Why no Bible verses?':'Why no results?'}</p>
    {!initial?<p>No recordings contain the requested word(s) together under the current whole-word or partial-word search. Check the spelling or try a partial-word search.</p>:<>
      <p>{initial.toLocaleString()} matching {versesOnly?'Bible verses':'recordings'} before the filters.</p>
      {reductions.length>0?<ul className="list-disc pl-5 space-y-1">{reductions.map(({label,before,after,independent})=><li key={label}><b>{label}</b>: {before.toLocaleString()} → {after.toLocaleString()}{independent?' (also blocks all original matches)':''}</li>)}</ul>:<p>No recordings meet the selected combination of search and review criteria.</p>}
    </>}
    {onClear&&<button type="button" className="audit-button" disabled={busy} onClick={onClear}>{label}</button>}
  </div>;
}
