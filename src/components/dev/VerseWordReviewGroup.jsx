import React,{useMemo} from 'react';
import {displayRef,printedText,unitReviewCandidates} from '@/lib/tts/wordAudit';
import VerseIpaPanel from './VerseIpaPanel';
import AuditIpaWord from './AuditIpaWord';
import {previewVerseIpa} from '@/lib/tts/auditIpaPreview';

// Clicking printed words opens exact occurrence editors.
// Evidence inspection uses this same verse and never changes the search.
export default function VerseWordReviewGroup({unit,cards,shared,playback,activePlayer,regeneration,renderEditor,wordIndex,marks,existingKeys,onAdd,busy,setBusy,revision,epoch,scope,autoInspect,acoustic={},overrideEvidence,trialCorrections,onFocus,onRetryIpa,summary}){
  const text=printedText(unit.text);
  const candidates=useMemo(()=>unitReviewCandidates(wordIndex,unit),[wordIndex,unit.ref,unit.text]);
  const byKey=useMemo(()=>new Map(candidates.map(c=>[c.row.word+'#'+c.row.refs[c.index].occurrence,c])),[candidates]);
  const evidence=overrideEvidence||acoustic.overrideEvidence;
  const referenceIpa=useMemo(()=>previewVerseIpa(unit,marks,evidence,trialCorrections||[]),[unit.ref,unit.text,marks,evidence,trialCorrections]);
  const ipaPreview=useMemo(()=>{
    const readings=new Map(referenceIpa);
    for(const row of acoustic.rows||[])if(row.ipa)readings.set(row.offset+':'+row.endOffset,{...readings.get(row.offset+':'+row.endOffset),ipa:row.ipa,acoustic:true,source:'Detected from the actual recording (approximate)'});
    return readings;
  },[referenceIpa,acoustic.rows]);
  let offset=0;
  const highlighted=candidates.map(c=>{
    const v=c.row.refs[c.index],word=text.slice(v.start,v.end),editing=existingKeys.has(c.key);
    const part=<React.Fragment key={c.key}>{text.slice(offset,v.start)}<AuditIpaWord reading={ipaPreview.get(v.start+':'+v.end)}>{editing?<mark className="rounded bg-yellow-200 px-0.5 text-black">{word}</mark>:<button type="button" className="inline cursor-pointer rounded-sm underline decoration-dotted underline-offset-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary" title={'Add '+c.label+' to review'} aria-label={'Add '+c.label+' to review'} onClick={()=>onAdd(c)}>{word}</button>}</AuditIpaWord></React.Fragment>;
    offset=v.end;
    return part;
  });
  return <section onFocusCapture={onFocus} onPointerDownCapture={onFocus} aria-label={displayRef(unit)+' word review'} className={"audit-verse-card "+(activePlayer?"audit-verse-active":"")}>
    <div className="audit-verse-header"><h3 className="text-lg font-semibold text-foreground">{displayRef(unit)}</h3>{summary}</div>
    <div className="audit-verse-reading">
      {activePlayer?React.cloneElement(activePlayer,{ipaPreview}):<p className="audit-verse-text">{highlighted}{text.slice(offset)}</p>}
      {!activePlayer&&playback&&<div className="audit-player-panel audit-player-inactive"><h4 className="audit-player-title">Saved recording</h4>{playback}</div>}
      <p className="text-xs text-muted-foreground">Click any printed word to review its pronunciation.</p>
    </div>
    {(autoInspect||acoustic.rows)&&acoustic.status&&<div role="status" className={"audit-acoustic-status "+(acoustic.phase==='done'?'audit-acoustic-done':'')}><span>{acoustic.status}</span>{acoustic.phase==='error'&&<button type="button" className="underline text-foreground" onClick={onRetryIpa}>Retry</button>}</div>}
    {cards.length>0?<div className="audit-editors"><h4 className="text-xs font-semibold text-muted-foreground">Word review</h4><div className="divide-y divide-border">{cards.map(renderEditor)}</div></div>:<p className="text-xs text-muted-foreground">Select a printed word to review.</p>}
    {regeneration}
    <details className="audit-evidence">
      <summary>{unit.verse>0?'Verse IPA':'Section IPA'}</summary>
      <div className="mt-2"><VerseIpaPanel key={unit.ref+'|'+epoch} unit={unit} busy={busy} setBusy={setBusy} revision={revision} scope={scope} autoInspect={autoInspect}
        reviewState={(word,occurrence)=>{const c=byKey.get(word+'#'+occurrence);return !c?'unavailable':existingKeys.has(c.key)?'editing':'available';}}
        onReviewWord={(word,occurrence)=>{const c=byKey.get(word+'#'+occurrence);if(c&&!existingKeys.has(c.key))onAdd(c);}}/></div>
    </details>
  </section>;
}
