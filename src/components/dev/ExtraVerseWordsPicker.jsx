import React,{useMemo,useState} from 'react';
import {unitReviewCandidates,verseMark} from '@/lib/tts/wordAudit';

const button='rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';
export default function ExtraVerseWordsPicker({unit,words,marks,exclude=[],picked=[],onAdd,onClear}){
  const [open,setOpen]=useState(false);
  const [choice,setChoice]=useState('');
  const candidates=useMemo(()=>open?unitReviewCandidates(words,unit):[],[open,words,unit]);
  const options=candidates.filter(c=>!exclude.includes(c.key)&&!picked.includes(c.key));
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} onClick={()=>setOpen(x=>!x)}>{open?'Close word picker':'Review other words in this '+(unit.verse>0?'verse':'section')}</button>
      {!!picked.length&&<button type="button" className={button} onClick={onClear}>Remove temporary review cards</button>}
    </div>
    {open&&<div className="flex flex-wrap gap-2 items-end">
      <label className="text-xs">Choose another printed occurrence
        <select className="block max-w-full rounded border border-border bg-background px-2 py-2 text-sm" value={choice} onChange={e=>setChoice(e.target.value)}>
          <option value="">Select a word</option>
          {options.map(c=>{const v=c.row.refs[c.index],decision=verseMark(marks[c.row.word],v.ref,v.occurrence)?.result;return <option key={c.key} value={c.key}>{c.label}{decision==='fix'?' · Fixed':decision==='pass'?' · Passed':''}</option>;})}
        </select>
      </label>
      <button type="button" className={button} disabled={!options.some(c=>c.key===choice)} onClick={()=>{const item=options.find(c=>c.key===choice);if(item){onAdd(item);setChoice('');}}}>Add temporary review</button>
      {!options.length&&<p className="text-xs text-muted-foreground">Every word is already in the current review.</p>}
    </div>}
  </div>;
}
