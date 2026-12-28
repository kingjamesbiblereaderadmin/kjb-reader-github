import React,{useMemo,useState} from 'react';
import {auditProgress,savedReviewRows,unmatchedReviewRows} from '@/lib/tts/wordAuditHistory';
import AuditCategoryExclusions from '@/components/dev/AuditCategoryExclusions';
import {occurrenceLabel,occurrenceKey,printedText} from '@/lib/tts/wordAudit';

const button='rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';
const input='mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm';
const fmt=n=>n.toLocaleString();
const percent=(n,total)=>total?100*n/total:0;
const pct=(n,total)=>total?(n===total?'100%':Math.min(99.9,percent(n,total)).toFixed(1)+'%'):'—';
const WORD_PAGE=20,VERSE_PAGE=15;

function Progress({label,total,segments,description}){
  const done=segments.reduce((sum,s)=>sum+s.count,0);
  return <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-3 text-sm"><span className="font-medium">{label}</span><span className="tabular-nums">{fmt(done)} / {fmt(total)} · {pct(done,total)}</span></div>
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total||1} aria-valuenow={done} className="flex h-2.5 overflow-hidden rounded-full bg-muted">
      {segments.map(s=><div key={s.label} className={s.colour} style={{width:percent(s.count,total)+'%'}}/>)}
    </div>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">{segments.map(s=><span key={s.label} className="inline-flex items-center gap-1.5"><span className={'h-2 w-2 rounded-full '+s.colour}/>{fmt(s.count)} {s.label}</span>)}<span>{description}</span></div>
  </div>;
}
export function WordAuditProgress({words,marks,ready,title='Overall audit progress'}){
  const p=useMemo(()=>auditProgress(words,marks),[words,marks]);
  return <div className="audit-progress-card">
    <h3 className="text-sm font-semibold">{title}</h3>
    {!ready?<p className="text-sm text-muted-foreground">Loading saved review history…</p>:<div className="audit-progress-grid">
      <Progress label="Words fully reviewed" total={p.words} segments={[{label:'complete',count:p.complete,colour:'bg-emerald-600'}]} description={fmt(p.partial)+' partly reviewed · '+fmt(p.untouched)+' not started'}/>
      <Progress label="Individual occurrences" total={p.occurrences} segments={[{label:'passed',count:p.passed,colour:'bg-emerald-600'},{label:'fix saved',count:p.fixes,colour:'bg-blue-500'}]} description={fmt(p.remaining)+' remaining'}/>
      <p className="text-xs text-muted-foreground sm:col-span-2">Every printed occurrence counts separately, including repeated words and one-letter words. Earlier verse-wide passes and fixes are retained.</p>
    </div>}
  </div>;
}

function SavedWord({row,onOpen}){
  const [expanded,setExpanded]=useState(false);
  const [page,setPage]=useState(0);
  const max=Math.max(1,Math.ceil(row.refs.length/VERSE_PAGE));
  const current=Math.min(page,max-1);
  const {passed,fixes,remaining}=row.counts;
  return <div className="space-y-2 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h4 className="font-semibold text-sm">{row.word}</h4><p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>{fmt(passed)} passed · {fmt(fixes)} fix saved · {fmt(row.count)} in all</span>{remaining === 0 && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">{passed===row.count?'All passed':'All reviewed'}</span>}</p></div>
      <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)} className={button}>{expanded?'Hide occurrences':'View '+fmt(row.refs.length)+' saved occurrence'+(row.refs.length===1?'':'s')}</button>
    </div>
    {expanded&&<div className="space-y-2 border-t border-border pt-2">
      {row.refs.slice(current*VERSE_PAGE,(current+1)*VERSE_PAGE).map(v=><div key={occurrenceKey(v)} className="rounded-lg border border-border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold">{occurrenceLabel(v)}</span><span className={'rounded-full px-2 py-0.5 text-xs font-medium '+(v.decision.result==='pass'?'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400':'bg-blue-500/10 text-blue-600 dark:text-blue-400')}>{v.decision.result==='pass'?'Passed':'Fix saved'}</span>{v.decision.ipa&&<span className="text-xs font-medium">{v.decision.ipa==='original:'?'Original spelling':v.decision.ipa.startsWith('direct:')?'Respell: '+v.decision.ipa.slice(7):'/'+v.decision.ipa+'/'}</span>}</div><button type="button" className={button} onClick={()=>onOpen(row.word,v.ref,v.occurrence||1)}>Open in audit</button></div>
        <p className="mt-2 text-sm">{printedText(v.text).slice(0,v.start)}<mark className="rounded bg-yellow-200 text-black">{printedText(v.text).slice(v.start,v.end)}</mark>{printedText(v.text).slice(v.end)}</p>
      </div>)}
      {max>1&&<div className="flex items-center justify-between text-xs text-muted-foreground"><button className={button} disabled={current===0} onClick={()=>setPage(current-1)}>Previous occurrences</button><span>Page {current+1} of {max}</span><button className={button} disabled={current>=max-1} onClick={()=>setPage(current+1)}>Next occurrences</button></div>}
    </div>}
  </div>;
}

export default function WordAuditHistory({words,marks,ready,categoryOptions,selectCategory,excludedCategories,onExclusionsChange,onOpen}){
  const [scope,setScope]=useState('all'),[query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[page,setPage]=useState(0);
  const scoped=useMemo(()=>words.filter(w=>selectCategory(w,scope)),[words,scope,selectCategory]);
  const rows=useMemo(()=>savedReviewRows(scoped,marks,query,filter),[scoped,marks,query,filter]);
  const unmatched=useMemo(()=>unmatchedReviewRows(words,marks),[words,marks]);
  const max=Math.max(1,Math.ceil(rows.length/WORD_PAGE)),current=Math.min(page,max-1);
  const matched=rows.reduce((sum,r)=>sum+r.refs.length,0);
  return <div className="space-y-4">
    <div className="audit-filter-card audit-history-filters">
      <label className="audit-field audit-history-search">Search saved reviews<input className="audit-input" type="search" placeholder="Word, verse reference or IPA" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}}/></label>
      <label className="audit-field">Category<select className="audit-input" value={scope} onChange={e=>{setScope(e.target.value);setPage(0);}}>{categoryOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <AuditCategoryExclusions value={excludedCategories} onChange={value=>{onExclusionsChange(value);setPage(0);}}/>
      <label className="audit-field">Decision<select className="audit-input" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}><option value="all">All saved</option><option value="pass">Passed</option><option value="fix">Fix saved</option></select></label>
    </div>
    {(scope!=='all'||excludedCategories.length>0)&&<WordAuditProgress words={scoped} marks={marks} ready={ready} title="Category progress"/>}
    {!ready?<p className="text-sm text-muted-foreground">Loading saved decisions…</p>:<>
      <p className="text-sm text-muted-foreground">{fmt(rows.length)} matching {rows.length===1?'word':'words'} · {fmt(matched)} saved {matched===1?'occurrence':'occurrences'}</p>
      <div className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
        {rows.slice(current*WORD_PAGE,(current+1)*WORD_PAGE).map(row=><SavedWord key={row.word+'|'+scope+'|'+filter+'|'+query} row={row} onOpen={onOpen}/>)}
        {!rows.length&&<p className="p-6 text-center text-sm text-muted-foreground">No saved reviews match these filters.</p>}
      </div>
      {max>1&&<div className="flex items-center justify-between text-xs text-muted-foreground"><button className={button} disabled={current===0} onClick={()=>setPage(current-1)}>Previous words</button><span>Page {current+1} of {max}</span><button className={button} disabled={current>=max-1} onClick={()=>setPage(current+1)}>Next words</button></div>}
      {unmatched.length>0&&<details className="rounded-lg border border-border p-3"><summary className="cursor-pointer text-sm font-medium">{fmt(unmatched.length)} older saved decisions outside the current inventory</summary><p className="my-2 text-xs text-muted-foreground">These are retained but excluded from progress counts.</p><ul className="max-h-80 space-y-1 overflow-y-auto text-xs">{unmatched.map((r,i)=><li key={r.word+'|'+r.ref+'|'+i}>{r.word} · {r.ref} · {r.decision.result==='pass'?'Passed':'Fix saved'} {r.decision.ipa||''}</li>)}</ul></details>}
    </>}
  </div>;
}