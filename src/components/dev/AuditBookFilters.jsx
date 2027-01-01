import React from 'react';
import AuditCategoryExclusions from '@/components/dev/AuditCategoryExclusions';
import {AUDIT_SECTIONS} from '@/lib/tts/verseIpaReview';

export default function AuditBookFilters({books,book,chapter,filters,category,custom,categoryOptions,excludedCategories,exclusionPreview,busy,onChange,onBook,onChapter,onCategory,onCustom,onExclusions,onReset}){
  const available=books.filter(b=>filters.testament==='all'||b.testament===filters.testament);
  const selected=available.find(b=>b.abbr===book);
  return <>
    <div className="audit-filter-grid">
      <label className="audit-field">Testament<select className="audit-input" value={filters.testament} disabled={busy} onChange={e=>onChange({testament:e.target.value})}><option value="all">All Scripture</option><option value="old">Old Testament</option><option value="new">New Testament</option></select></label>
      <label className="audit-field">Book<select className="audit-input" value={book} disabled={busy} onChange={e=>onBook(e.target.value)}><option value="all">All matching books</option>{available.map(b=><option key={b.abbr} value={b.abbr}>{b.shortName}</option>)}</select></label>
      <label className="audit-field">Chapter<select className="audit-input" value={chapter} disabled={busy||!selected} onChange={e=>onChapter(e.target.value)}><option value="all">{selected?'Entire book':'All chapters'}</option>{selected&&<option value="0">Book opening / title page</option>}{Array.from({length:selected?.chapters||0},(_,i)=><option key={i+1} value={i+1}>Chapter {i+1}</option>)}</select></label>
      <label className="audit-field">Review status<select className="audit-input" value={filters.status} disabled={busy} onChange={e=>onChange({status:e.target.value})}><option value="attention">Needs attention</option><option value="unmarked">Not fully reviewed</option><option value="all">All recordings</option><option value="partial">Partly reviewed</option><option value="completed">Completed</option><option value="fix">Fix saved</option><option value="later">Marked for later</option></select></label>
      <label className="audit-field">Word category<select className="audit-input" value={category} disabled={busy} onChange={e=>onCategory(e.target.value)}>{categoryOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <label className="audit-field">Spoken section<select className="audit-input" value={filters.section} disabled={busy} onChange={e=>onChange({section:e.target.value})}>{AUDIT_SECTIONS.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    </div>
    {category==='custom'&&<label className="audit-field">Custom word list<textarea className="audit-input" value={custom} disabled={busy} onChange={e=>onCustom(e.target.value)} rows={2}/></label>}
    <div className="audit-search-grid">
      <label className="audit-field">Word or words<input className="audit-input" type="search" placeholder="e.g. beloved" value={filters.find} disabled={busy} onChange={e=>onChange({find:e.target.value})}/></label>
      <label className="audit-field">Bible reference<input className="audit-input" type="search" placeholder="e.g. Jude 1:3" value={filters.reference} disabled={busy} onChange={e=>onChange({reference:e.target.value})}/></label>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <label className="audit-check"><input type="checkbox" checked={filters.exact} disabled={busy} onChange={e=>onChange({exact:e.target.checked})}/> Whole word</label>
      <fieldset disabled={busy} className="w-full min-w-0"><AuditCategoryExclusions value={excludedCategories} onChange={onExclusions} {...exclusionPreview}/></fieldset>
      <button type="button" className="audit-button" disabled={busy} onClick={onReset}>Clear book review filters</button>
    </div>
  </>;
}
