import React,{useMemo,useState} from 'react';
import {auditProgress,savedReviewRows,unmatchedReviewRows,sortReviewOccurrences} from '@/lib/tts/wordAuditHistory';
import {auditRowsWithoutExcludedUnits,auditRowsForCategory} from '@/lib/tts/auditCategoryFilters';
import AuditCategoryExclusions from '@/components/dev/AuditCategoryExclusions';
import {occurrenceLabel,occurrenceKey,printedText} from '@/lib/tts/wordAudit';
import {validReviewTime} from '@/lib/tts/auditReviewTime';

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
export function WordAuditProgress({words,marks,ready,title='Overall audit progress',children}){
  const p=useMemo(()=>auditProgress(words,marks),[words,marks]);
  return <div className="audit-progress-card">
    <h3 className="text-sm font-semibold">{title}</h3>
    {!ready?<p className="text-sm text-muted-foreground">Loading saved review history…</p>:<div className="audit-progress-grid">
      <Progress label="Words fully reviewed" total={p.words} segments={[{label:'complete',count:p.complete,colour:'bg-emerald-600'}]} description={fmt(p.partial)+' partly reviewed · '+fmt(p.untouched)+' not started'}/>
      <Progress label="Individual occurrences" total={p.occurrences} segments={[{label:'passed',count:p.passed,colour:'bg-emerald-600'},{label:'fix saved',count:p.fixes,colour:'bg-blue-500'}]} description={fmt(p.remaining)+' remaining'}/>
      <p className="text-xs text-muted-foreground sm:col-span-2">Every printed occurrence counts separately, including repeated words and one-letter words. Earlier verse-wide passes and fixes are retained.</p>
    </div>}
    {ready&&children}
  </div>;
}

const reviewDateFormatter=new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'medium'});
function ReviewTime({decision,label}){
  const date=validReviewTime(decision?.reviewedAt),account=decision?.timeSource==='account';
  return <span className="audit-history-time" title={account?'Account save time; original decision time not recorded':undefined}>
    <span className="font-medium">{label|| (decision?.result==='fix'?'Fixed':'Passed')}:</span>{' '}
    {date?<><time dateTime={date}>{reviewDateFormatter.format(new Date(date))}</time>{account&&<span className="audit-history-time-source"> · account save</span>}</>:'Date unknown'}
  </span>;
}
function SavedOccurrence({word,v,onOpen,showWord=false}){
  return <div className="audit-history-occurrence">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {showWord&&<span className="font-semibold text-sm">{word}</span>}
        <span className="text-xs font-semibold">{occurrenceLabel(v)}</span>
        <span className={'audit-decision '+(v.decision.result==='pass'?'audit-decision-pass':'audit-decision-fix')}>{v.decision.result==='pass'?'Passed':'Fix saved'}</span>
        {v.decision.ipa&&<span className="text-xs font-medium break-all">{v.decision.ipa==='original:'?'Original spelling':v.decision.ipa.startsWith('direct:')?'Respell: '+v.decision.ipa.slice(7):'/'+v.decision.ipa+'/'}</span>}
      </div>
      <button type="button" className={button} onClick={()=>onOpen(word,v.ref,v.occurrence||1)}>Open in audit</button>
    </div>
    <ReviewTime decision={v.decision}/>
    <p className="mt-1 text-sm">{printedText(v.text).slice(0,v.start)}<mark className="rounded bg-yellow-200 text-black">{printedText(v.text).slice(v.start,v.end)}</mark>{printedText(v.text).slice(v.end)}</p>
  </div>;
}
function SavedWord({row,onOpen}){
  const [expanded,setExpanded]=useState(false);
  const [page,setPage]=useState(0);
  const max=Math.max(1,Math.ceil(row.refs.length/VERSE_PAGE));
  const current=Math.min(page,max-1);
  const {passed,fixes,remaining}=row.counts;
  const hasFix=row.refs.some(v=>v.decision.result==='fix'),hasPass=row.refs.some(v=>v.decision.result==='pass');
  return <div className="space-y-2 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <h4 className="font-semibold text-sm">{row.word}</h4>
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>{fmt(passed)} passed · {fmt(fixes)} fix saved · {fmt(row.count)} in scope</span>{remaining===0&&<span className="audit-decision audit-decision-pass">{passed===row.count?'All passed':'All reviewed'}</span>}</p>
        <div className="audit-history-times">
          {hasFix&&<ReviewTime label="Latest fix" decision={row.fixTimes.latest?.decision}/>}
          {hasPass&&<ReviewTime label="Latest pass" decision={row.passTimes.latest?.decision}/>}
        </div>
      </div>
      <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)} className={button}>{expanded?'Hide occurrences':'View '+fmt(row.refs.length)+' saved occurrence'+(row.refs.length===1?'':'s')}</button>
    </div>
    {expanded&&<div className="space-y-2 border-t border-border pt-2">
      {row.refs.slice(current*VERSE_PAGE,(current+1)*VERSE_PAGE).map(v=><SavedOccurrence key={occurrenceKey(v)} word={row.word} v={v} onOpen={onOpen}/>)}
      {max>1&&<div className="flex items-center justify-between text-xs text-muted-foreground"><button className={button} disabled={current===0} onClick={()=>setPage(current-1)}>Previous occurrences</button><span>Page {current+1} of {max}</span><button className={button} disabled={current>=max-1} onClick={()=>setPage(current+1)}>Next occurrences</button></div>}
    </div>}
  </div>;
}

export default function WordAuditHistory({words,marks,ready,categoryOptions,selectCategory,excludedCategories,excludedUnitRefs,onExclusionsChange,exclusionPreview,onOpen}){
  const [scope,setScope]=useState('all'),[query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[page,setPage]=useState(0);
  const [sort,setSort]=useState('recent'),[method,setMethod]=useState('all'),[dateStatus,setDateStatus]=useState('all'),[from,setFrom]=useState(''),[to,setTo]=useState(''),[layout,setLayout]=useState('words');
  const change=(setter,value)=>{setter(value);setPage(0);};
  const scoped=useMemo(()=>auditRowsWithoutExcludedUnits(auditRowsForCategory(words,scope,selectCategory),excludedUnitRefs),[words,scope,selectCategory,excludedUnitRefs]);
  const rows=useMemo(()=>savedReviewRows(scoped,marks,query,filter,{sort,method,dateStatus,from,to}),[scoped,marks,query,filter,sort,method,dateStatus,from,to]);
  const unmatched=useMemo(()=>unmatchedReviewRows(words,marks),[words,marks]);
  const occurrences=useMemo(()=>layout==='occurrences'?sortReviewOccurrences(rows.flatMap(row=>row.refs.map(v=>({...v,word:row.word}))),sort):null,[layout,rows,sort]);
  const results=occurrences??rows;
  const max=Math.max(1,Math.ceil(results.length/WORD_PAGE)),current=Math.min(page,max-1);
  const matched=rows.reduce((sum,r)=>sum+r.refs.length,0);
  const filterKey=[scope,filter,query,sort,method,dateStatus,from,to,...excludedCategories].join('|');
  return <div className="space-y-4">
    <div className="audit-filter-card audit-history-filters">
      <label className="audit-field audit-history-search">Search saved reviews<input className="audit-input" type="search" placeholder="Word, verse reference or IPA" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}}/></label>
      <label className="audit-field">Category<select className="audit-input" value={scope} onChange={e=>{setScope(e.target.value);setPage(0);}}>{categoryOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <AuditCategoryExclusions value={excludedCategories} onChange={value=>{onExclusionsChange(value);setPage(0);}} {...exclusionPreview} onExceptionsChange={value=>{exclusionPreview?.onExceptionsChange?.(value);setPage(0);}}/>
      <label className="audit-field">Decision<select className="audit-input" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}><option value="all">All saved</option><option value="pass">Passed</option><option value="fix">Fix saved</option></select></label>
      <label className="audit-field">Sort by<select className="audit-input" value={sort} onChange={e=>change(setSort,e.target.value)}>
        <option value="recent">Latest review first</option><option value="oldest">Oldest review first</option><option value="fix-recent">Latest fix first</option><option value="fix-oldest">Oldest fix first</option><option value="az">Word A–Z</option><option value="za">Word Z–A</option><option value="count-desc">Most saved occurrences</option><option value="count-asc">Fewest saved occurrences</option>
      </select></label>
      <label className="audit-field">Reading method<select className="audit-input" value={method} onChange={e=>change(setMethod,e.target.value)}>
        <option value="all">All methods</option><option value="original">Original spelling fix</option><option value="respell">Respelling</option><option value="ipa">IPA</option><option value="pass">Passed</option><option value="unspecified">Unspecified fix</option>
      </select></label>
      <label className="audit-field">Review date<select className="audit-input" value={dateStatus} onChange={e=>{change(setDateStatus,e.target.value);if(e.target.value==='unknown'){setFrom('');setTo('');}}}>
        <option value="all">All dates</option><option value="known">Known dates</option><option value="review">Recorded review times</option><option value="account">Account-save dates</option><option value="unknown">Unknown dates</option>
      </select></label>
      <label className="audit-field">Layout<select className="audit-input" value={layout} onChange={e=>change(setLayout,e.target.value)}><option value="words">Group by word</option><option value="occurrences">Individual occurrences</option></select></label>
      <label className="audit-field">From date<input type="date" className="audit-input" value={from} max={to||undefined} disabled={dateStatus==='unknown'} onChange={e=>change(setFrom,e.target.value)}/></label>
      <label className="audit-field">To date<input type="date" className="audit-input" value={to} min={from||undefined} disabled={dateStatus==='unknown'} onChange={e=>change(setTo,e.target.value)}/></label>
      <button type="button" className="audit-button audit-history-reset" onClick={()=>{setScope('all');setQuery('');setFilter('all');setSort('recent');setMethod('all');setDateStatus('all');setFrom('');setTo('');setLayout('words');onExclusionsChange([]);setPage(0);}}>Reset filters</button>

    </div>
    {(scope!=='all'||excludedCategories.length>0)&&<WordAuditProgress words={scoped} marks={marks} ready={ready} title="Category progress"/>}
    {!ready?<p className="text-sm text-muted-foreground">Loading saved decisions…</p>:<>
      <p className="text-sm text-muted-foreground">{fmt(rows.length)} matching {rows.length===1?'word':'words'} · {fmt(matched)} saved {matched===1?'occurrence':'occurrences'}</p>
      <p className="text-xs text-muted-foreground">Dates use your device's time zone. Older account-save dates are labelled; imported decisions without dates remain unknown.</p>
      <div className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
        {occurrences?occurrences.slice(current*WORD_PAGE,(current+1)*WORD_PAGE).map(v=><div className="p-2" key={v.word+'|'+occurrenceKey(v)}><SavedOccurrence word={v.word} v={v} onOpen={onOpen} showWord/></div>):rows.slice(current*WORD_PAGE,(current+1)*WORD_PAGE).map(row=><SavedWord key={row.word+'|'+filterKey} row={row} onOpen={onOpen}/>)}
        {!rows.length&&<p className="p-6 text-center text-sm text-muted-foreground">No saved reviews match these filters.</p>}
      </div>
      {max>1&&<div className="flex items-center justify-between text-xs text-muted-foreground"><button className={button} disabled={current===0} onClick={()=>setPage(current-1)}>Previous {layout==='occurrences'?'occurrences':'words'}</button><span>Page {current+1} of {max}</span><button className={button} disabled={current>=max-1} onClick={()=>setPage(current+1)}>Next {layout==='occurrences'?'occurrences':'words'}</button></div>}
      {unmatched.length>0&&<details className="rounded-lg border border-border p-3"><summary className="cursor-pointer text-sm font-medium">{fmt(unmatched.length)} older saved decisions outside the current inventory</summary><p className="my-2 text-xs text-muted-foreground">These are retained but excluded from progress counts.</p><ul className="max-h-80 space-y-1 overflow-y-auto text-xs">{unmatched.map((r,i)=><li key={r.word+'|'+r.ref+'|'+i}>{r.word} · {r.ref} · {r.decision.result==='pass'?'Passed':'Fix saved'} {r.decision.ipa||''} · <ReviewTime decision={r.decision}/></li>)}</ul></details>}
    </>}
  </div>;
}
