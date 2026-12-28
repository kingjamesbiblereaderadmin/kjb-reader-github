import React,{useMemo} from 'react';
import {displayRef,printedText,unitReviewCandidates} from '@/lib/tts/wordAudit';
import VerseIpaPanel from './VerseIpaPanel';
import AuditIpaWord from './AuditIpaWord';
import {previewVerseIpa} from '@/lib/tts/auditIpaPreview';

// Clicking printed words opens exact occurrence editors.
// Evidence inspection uses this same verse and never changes the search.
export default function VerseWordReviewGroup({unit,cards,shared,playback,activePlayer,regeneration,renderEditor,wordIndex,marks,existingKeys,onAdd,busy,setBusy,revision,epoch,scope}){
  const text=printedText(unit.text);
  const candidates=useMemo(()=>unitReviewCandidates(wordIndex,unit),[wordIndex,unit.ref,unit.text]);
  const byKey=useMemo(()=>new Map(candidates.map(c=>[c.row.word+'#'+c.row.refs[c.index].occurrence,c])),[candidates]);
  const ipaPreview=useMemo(()=>previewVerseIpa(unit,marks),[unit.ref,unit.text,marks]);
  let offset=0;
  const highlighted=candidates.map(c=>{
    const v=c.row.refs[c.index],word=text.slice(v.start,v.end),editing=existingKeys.has(c.key);
    const part=<React.Fragment key={c.key}>{text.slice(offset,v.start)}<AuditIpaWord reading={ipaPreview.get(v.start+':'+v.end)}>{editing?<mark className="rounded bg-yellow-200 px-0.5 text-black">{word}</mark>:<button type="button" className="inline cursor-pointer rounded-sm underline decoration-dotted underline-offset-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary" title={'Add '+c.label+' to review'} aria-label={'Add '+c.label+' to review'} onClick={()=>onAdd(c)}>{word}</button>}</AuditIpaWord></React.Fragment>;
    offset=v.end;
    return part;
  });
  return <section aria-label={displayRef(unit)+' word review'} className="min-w-0 space-y-2 rounded-xl border border-border p-3">
    <h3 className="text-sm font-semibold text-foreground">{displayRef(unit)}</h3>
    {activePlayer?React.cloneElement(activePlayer,{ipaPreview}):<p className="font-serif text-sm text-foreground leading-relaxed">{highlighted}{text.slice(offset)}</p>}
    {playback}
    <p className="text-xs text-muted-foreground">Click a word to correct it. IPA below words: saved fix or reference; — = unavailable.</p>
    {cards.length>0?<div className="divide-y divide-border border-y border-border">{cards.map(renderEditor)}</div>:<p className="text-xs text-muted-foreground">Select a printed word to review.</p>}
    {regeneration}
    <details className="text-xs text-muted-foreground">
      <summary className="w-fit cursor-pointer select-none">{unit.verse>0?'Verse IPA':'Section IPA'}</summary>
      <div className="mt-2"><VerseIpaPanel key={unit.ref+'|'+epoch} unit={unit} busy={busy} setBusy={setBusy} revision={revision} scope={scope}
        reviewState={(word,occurrence)=>{const c=byKey.get(word+'#'+occurrence);return !c?'unavailable':existingKeys.has(c.key)?'editing':'available';}}
        onReviewWord={(word,occurrence)=>{const c=byKey.get(word+'#'+occurrence);if(c&&!existingKeys.has(c.key))onAdd(c);}}/></div>
    </details>
  </section>;
}
