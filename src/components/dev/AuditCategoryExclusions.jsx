import React,{useMemo,useState} from 'react';
import {exclusionOptions,auditRowsForCategory} from '@/lib/tts/auditCategoryFilters';

export default function AuditCategoryExclusions({value,onChange,words=[],matchCategory,exceptions={},onExceptionsChange}){
  const [open,setOpen]=useState(false);
  const [selected,setSelected]=useState('');
  const [query,setQuery]=useState('');
  const [page,setPage]=useState(0);
  const category=selected||value[0]||exclusionOptions[0][0];
  const allowed=new Set(exceptions[category]||[]);
  const members=useMemo(()=>open&&matchCategory?auditRowsForCategory(words,category,matchCategory):[],[open,words,category,matchCategory]);
  const matching=members.filter(row=>row.word.toLowerCase().includes(query.trim().toLowerCase()));
  const current=Math.min(page,Math.max(0,Math.ceil(matching.length/50)-1));
  const toggle=(word,excluded)=>{
    const next=new Set(allowed);
    if(excluded)next.delete(word);else next.add(word);
    onExceptionsChange?.({...exceptions,[category]:[...next]});
  };
  const toggleAll=excluded=>{
    // Apply to the complete category, not just the current page or search.
    onExceptionsChange?.({...exceptions,[category]:excluded?[]:members.map(row=>row.word)});
  };
  return <details className="audit-category-exclusions relative text-xs" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer rounded-lg border border-border bg-background px-3 py-2">
      Exclude categories{value.length>0?' ('+value.length+')':''}
    </summary>
    {open&&<div className="audit-exclusion-content mt-2 rounded-lg border border-border bg-background p-3">
      <div className="space-y-2">
        {exclusionOptions.map(([key,label])=><div key={key} className="audit-exclusion-option">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={value.includes(key)} onChange={e=>{setSelected(key);setQuery('');setPage(0);onChange(e.target.checked?[...value,key]:value.filter(k=>k!==key));}}/>
            {label}
          </label>
          <button type="button" className="audit-exclusion-view" aria-pressed={category===key} onClick={()=>{setSelected(key);setQuery('');setPage(0);}} aria-label={'View words in '+label}>View words</button>
        </div>)}
        <button type="button" disabled={!value.length} onClick={()=>onChange([])} className="rounded border border-border px-2 py-1 disabled:opacity-40">Clear exclusions</button>
      </div>
      <div className="audit-exclusion-preview">
        <b>{exclusionOptions.find(([id])=>id===category)?.[1]}</b>
        <span>{members.length.toLocaleString()} words · {allowed.size.toLocaleString()} exceptions</span>
        <input aria-label="Search category words" className="audit-input" type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}} placeholder="Find a word"/>
        <p className="text-muted-foreground">{value.includes(category)?'Uncheck a word to allow it through this exclusion.':'Preview this category; enable its exclusion to apply these settings.'}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="audit-button" disabled={!members.length||!onExceptionsChange} onClick={()=>toggleAll(true)}>Check all</button>
          <button type="button" className="audit-button" disabled={!members.length||!onExceptionsChange} onClick={()=>toggleAll(false)}>Uncheck all</button>
        </div>
        <p className="text-muted-foreground">Check all and Uncheck all apply to the entire category.</p>
        <div className="audit-exclusion-words">
          {matching.slice(current*50,(current+1)*50).map(row=><label key={row.word} className="audit-exclusion-word">
            <input type="checkbox" checked={!allowed.has(row.word)} disabled={!onExceptionsChange} onChange={e=>toggle(row.word,e.target.checked)} aria-label={'Exclude '+row.word+' from this category'}/>
            <span>{row.word}</span><span className="text-muted-foreground">{row.count.toLocaleString()}</span>
          </label>)}
          {!matching.length&&<p>No matching words.</p>}
        </div>
        <div className="flex items-center justify-between gap-1">
          <button type="button" className="audit-button" disabled={current===0} onClick={()=>setPage(current-1)}>Previous</button>
          <span>{matching.length?current*50+1:0}–{Math.min((current+1)*50,matching.length)} / {matching.length}</span>
          <button type="button" className="audit-button" disabled={(current+1)*50>=matching.length} onClick={()=>setPage(current+1)}>Next</button>
        </div>
        {allowed.size>0&&<button type="button" className="audit-button" onClick={()=>onExceptionsChange?.({...exceptions,[category]:[]})}>Reset exceptions</button>}
      </div>
      <p className="audit-exclusion-note text-muted-foreground">A recording containing any still-excluded occurrence stays hidden, even if reviewed. Ordinary uses of name homographs remain ordinary. Words in multiple categories must be allowed in every applicable exclusion.</p>
    </div>}
  </details>;
}
