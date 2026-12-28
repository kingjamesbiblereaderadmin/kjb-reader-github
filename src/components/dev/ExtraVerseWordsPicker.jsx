import React from 'react';
import {verseMark} from '@/lib/tts/wordAudit';

const button='rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';
export default function ExtraVerseWordsPicker({unit,candidates,marks,existingKeys,picked=[],onAdd,onClear}){
  const options=candidates.filter(c=>!existingKeys.has(c.key));
  return <div className="flex flex-wrap gap-2 items-center">
      <label className="min-w-0 text-xs font-medium"><span className="sr-only">Add another word to respell or try IPA</span>
        <select aria-label="Add another word to current verse review" className="block max-w-full rounded-lg border border-border bg-background px-2 py-2 text-sm" value="" disabled={!options.length} onChange={e=>{const item=options.find(c=>c.key===e.target.value);if(item)onAdd(item);}}>
          <option value="">{options.length?'+ Add another word':'All words are already in review'}</option>
          {options.map(c=>{const v=c.row.refs[c.index],decision=verseMark(marks[c.row.word],v.ref,v.occurrence)?.result;return <option key={c.key} value={c.key}>{c.label}{decision==='fix'?' · Fixed':decision==='pass'?' · Passed':''}</option>;})}
        </select>
      </label>
      {!!picked.length&&<button type="button" className={button} onClick={onClear}>Remove added ({picked.length})</button>}
  </div>;
}
