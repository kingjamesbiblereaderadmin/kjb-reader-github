import React from 'react';

const fmt=n=>n.toLocaleString();
const percent=(done,total)=>total?(done===total?'100%':Math.min(99.99,100*done/total).toFixed(2)+'%'):'—';

function Bar({label,done,total}){
  return <div className="audit-completion-metric">
    <span className="audit-completion-label font-medium">{label}</span>
    <span className="audit-completion-count tabular-nums">{fmt(done)} / {fmt(total)} · {percent(done,total)}</span>
    <progress className="audit-ipa-progress" max={Math.max(1,total)} value={done} aria-label={label}/>
  </div>;
}

export default function AuditBookProgress({progress,ready,book,chapter,embedded=false}){
  if(!ready)return null;
  const {overall,byBook,byChapter}=progress;
  const selected=book&&byBook.get(book.abbr);
  const selectedChapter=book&&chapter!=='all'&&byChapter.get(book.abbr+':'+chapter);
  const scopeBars=(p,label)=><>
    <Bar label={label+' recordings completed'} done={p.recordings.done} total={p.recordings.total}/>
    <Bar label={label+' word occurrences reviewed'} done={p.passed+p.fixes} total={p.total}/>
  </>;
  return <div className={embedded?"space-y-3 border-t border-border pt-3":"audit-progress-card"}>
    {!embedded&&<h3 className="text-sm font-semibold">Bible completion</h3>}
    <div className="audit-progress-grid audit-completion-grid">
      <Bar label="Books completed" {...overall.books}/>
      <Bar label="Chapters completed" {...overall.chapters}/>
      <Bar label="Verses completed" {...overall.verses}/>
      <Bar label="All recordings completed (including notes)" {...overall.recordings}/>
    </div>
    <p className="text-xs text-muted-foreground">Completion uses every saved word occurrence, including book names, chapter announcements, headings, title pages, colophons and closing lines. Filters never change these totals. Recordings with pending verification, later-review flags or unpushed edits are not completed.</p>
    {selected&&<div className="space-y-2 border-t border-border pt-3">
      <h4 className="text-sm font-semibold">{book.shortName} progress</h4>
      <div className="audit-progress-grid audit-completion-grid">
        <Bar label={book.shortName+' chapters completed'} {...selected.chapters}/>
        <Bar label={book.shortName+' verses completed'} {...selected.verses}/>
        {scopeBars(selected,book.shortName)}
      </div>
    </div>}
    {selectedChapter&&<div className="space-y-2 border-t border-border pt-3">
      <h4 className="text-sm font-semibold">{chapter==='0'?book.shortName+' opening':book.shortName+' '+chapter} progress</h4>
      <div className="audit-progress-grid audit-completion-grid">{scopeBars(selectedChapter,'Selected chapter')}</div>
    </div>}
  </div>;
}

