import React,{useMemo} from 'react';
import {displayRef,printedText,unitReviewCandidates} from '@/lib/tts/wordAudit';
import ExtraVerseWordsPicker from './ExtraVerseWordsPicker';
import VerseIpaPanel from './VerseIpaPanel';

// Both the dropdown and the printed words open exact occurrence editors.
// Evidence inspection uses this same verse and never changes the search.
export default function VerseWordReviewGroup({unit,cards,shared,playback,regeneration,renderEditor,wordIndex,marks,existingKeys,picked,onAdd,onClear,busy,setBusy,revision,epoch,scope}){
  const text=printedText(unit.text);
  const candidates=useMemo(()=>unitReviewCandidates(wordIndex,unit),[wordIndex,unit.ref,unit.text]);
  const byKey=useMemo(()=>new Map(candidates.map(c=>[c.row.word+'#'+c.row.refs[c.index].occurrence,c])),[candidates]);
  let offset=0;
  const highlighted=candidates.map(c=>{
    const v=c.row.refs[c.index],word=text.slice(v.start,v.end),editing=existingKeys.has(c.key);
    const part=<React.Fragment key={c.key}>{text.slice(offset,v.start)}{editing?<mark className="rounded bg-yellow-200 px-0.5 text-black">{word}</mark>:<button type="button" className="inline cursor-pointer rounded-sm underline decoration-dotted underline-offset-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary" title={'Add '+c.label+' to review'} aria-label={'Add '+c.label+' to review'} onClick={()=>onAdd(c)}>{word}</button>}</React.Fragment>;
    offset=v.end;
    return part;
  });
  return <section aria-label={displayRef(unit)+' word review'} className={shared?'min-w-0 space-y-3 border-t border-border pt-3':'min-w-0 space-y-3 rounded-xl border border-border p-3'}>
    {!shared&&<>
      <h3 className="text-sm font-semibold text-foreground">{displayRef(unit)}</h3>
      <p className="text-sm text-foreground">{highlighted}{text.slice(offset)}</p>
      {playback}
    </>}
    <ExtraVerseWordsPicker unit={unit} candidates={candidates} marks={marks} existingKeys={existingKeys} picked={picked} onAdd={onAdd} onClear={onClear}/>
    <VerseIpaPanel key={unit.ref+'|'+epoch} unit={unit} busy={busy} setBusy={setBusy} revision={revision} scope={scope}
      reviewState={(word,occurrence)=>{const c=byKey.get(word+'#'+occurrence);return !c?'unavailable':existingKeys.has(c.key)?'editing':'available';}}
      onReviewWord={(word,occurrence)=>{const c=byKey.get(word+'#'+occurrence);if(c&&!existingKeys.has(c.key))onAdd(c);}}/>
    {cards.length>0?<div className={cards.length>1?'grid grid-cols-1 gap-3 lg:grid-cols-2':'grid grid-cols-1 gap-3'}>{cards.map(renderEditor)}</div>:<p className="text-sm text-muted-foreground">No matching word occurrences remaining. Select a word above to review it.</p>}
    <div className="border-t border-border pt-3">{regeneration}</div>
  </section>;
}
