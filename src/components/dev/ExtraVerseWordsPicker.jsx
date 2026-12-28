import React from 'react';
import {verseMark} from '@/lib/tts/wordAudit';

const button='rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';
export default function ExtraVerseWordsPicker({unit,candidates,marks,existingKeys,picked=[],onAdd,onClear}){
  const options=candidates.filter(c=>!existingKeys.has(c.key));
  return <div className="space-y-1">
    <div className="flex flex-wrap gap-2 items-end">
      <label className="flex-1 min-w-0 text-xs font-medium">Add another word to respell or try IPA
        <select aria-label="Add another word to current verse review" className="block mt-1 w-full max-w-md rounded-lg border border-border bg-background px-2 py-2 text-sm" value="" disabled={!options.length} onChange={e=>{const item=options.find(c=>c.key===e.target.value);if(item)onAdd(item);}}>
          <option value="">{options.length?'Select another word (+)':'All words are already in review'}</option>
          {options.map(c=>{const v=c.row.refs[c.index],decision=verseMark(marks[c.row.word],v.ref,v.occurrence)?.result;return <option key={c.key} value={c.key}>{c.label}{decision==='fix'?' · Fixed':decision==='pass'?' · Passed':''}</option>;})}
        </select>
      </label>
      {!!picked.length&&<button type="button" className={button} onClick={onClear}>Remove added words ({picked.length})</button>}
    </div>
    <p className="text-xs text-muted-foreground">Choose or click words in the {unit.verse>0?'verse':'section'} to add their own fields. Regenerate once to test all entered corrections together.</p>
  </div>;
}
