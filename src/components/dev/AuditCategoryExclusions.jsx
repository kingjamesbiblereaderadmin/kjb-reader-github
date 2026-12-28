import React from 'react';
import {exclusionOptions} from '@/lib/tts/auditCategoryFilters';

export default function AuditCategoryExclusions({value,onChange}){
  return <details className="relative text-xs">
    <summary className="cursor-pointer rounded-lg border border-border bg-background px-3 py-2">
      Exclude categories{value.length>0?' ('+value.length+')':''}
    </summary>
    <div className="mt-2 space-y-2 rounded-lg border border-border bg-background p-3">
      {exclusionOptions.map(([key,label])=><label key={key} className="flex items-center gap-2">
        <input type="checkbox" checked={value.includes(key)} onChange={e=>onChange(e.target.checked?[...value,key]:value.filter(k=>k!==key))}/>
        {label}
      </label>)}
      <p className="max-w-64 text-muted-foreground">Ordinary words are outside both name inventories. Exclude archaic words to narrow this further. Exclusions take priority over the selected category.</p>
      <button type="button" disabled={!value.length} onClick={()=>onChange([])} className="rounded border border-border px-2 py-1 disabled:opacity-40">Clear exclusions</button>
    </div>
  </details>;
}
