import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {displayRef,auditDisplayText,auditNotePilcrow,unitReviewCandidates,verseMark} from '@/lib/tts/wordAudit';
import VerseIpaPanel from './VerseIpaPanel';
import AuditIpaWord from './AuditIpaWord';
import AuditPilcrows from './AuditPilcrows';
import {auditHighlightParts} from '@/lib/tts/auditWordHighlight';
import {previewVerseIpa} from '@/lib/tts/auditIpaPreview';
import {mergeAuditIpaEstimate} from '@/lib/tts/phonemeDecode';
import {getSavedAuditRecording,invalidateSavedAuditRecording} from '@/lib/tts/savedAuditRecording';
import {loadSavedOverrideEvidence} from '@/lib/tts/phonemeDetect';
import {focusAuditPanel} from '@/lib/tts/auditPanelFocus';
import {auditRecordingIdentity} from '@/lib/tts/auditRecordingIdentity';
import {automaticAuditReviewCards} from '@/lib/tts/auditAutomaticReview';

// Clicking printed words opens exact occurrence editors.
// Evidence inspection uses this same verse and never changes the search.
export default function VerseWordReviewGroup({unit,cards,shared,focusRequest,onFocusHandled,headerControls,reviewActions,referenceSelector,recordingReviewStatus,activePlayer,onPrepareRecording,regeneration,renderEditor,wordIndex,marks,existingKeys,onAdd,busy,setBusy,revision,epoch,scope,autoInspect,acoustic={},overrideEvidence,trialActive=false,trialCorrections,draftModes,onFocus,onRetryIpa,showReviewDecisions,reviewReady,reopenDisabled,onReopen,onToggleLater}){
  const cardRef=useRef(null);
  const focusedRequest=useRef(null);
  useLayoutEffect(()=>{
    if(!focusRequest||focusedRequest.current===focusRequest.id)return;
    focusedRequest.current=focusRequest.id;
    focusAuditPanel(cardRef.current,focusRequest.kind,focusRequest.word,focusRequest.occurrence);
    onFocusHandled?.(focusRequest.id);
  },[focusRequest?.id]);
  const [savedEvidence,setSavedEvidence]=useState(null);
  const evidenceKey=unit.ref+'|'+(revision||'');
  // This metadata-only lookup is independent of audio recognition and never
  // calls Azure. Use the same exact recording revision as the reader.
  useEffect(()=>{
    if(overrideEvidence?.metadataAvailable||!cardRef.current)return;
    const controller=new AbortController();
    let observer;
    const inspect=async()=>{
      setSavedEvidence({key:evidenceKey,phase:'loading'});
      try{
        let recording=await getSavedAuditRecording(unit.ref);
        if(revision&&recording?.url!==revision){
          invalidateSavedAuditRecording(unit.ref);
          recording=await getSavedAuditRecording(unit.ref);
        }
        if(!recording||revision&&recording.url!==revision)throw new Error('Recording unavailable');
        const evidence=await loadSavedOverrideEvidence(unit,recording,controller.signal);
        if(!controller.signal.aborted)setSavedEvidence({key:evidenceKey,phase:'done',evidence});
      }catch{
        if(!controller.signal.aborted)setSavedEvidence({key:evidenceKey,phase:'unavailable'});
      }
    };
    if(typeof IntersectionObserver==='undefined')inspect();
    else{
      observer=new IntersectionObserver(entries=>{
        if(entries.some(e=>e.isIntersecting)){observer.disconnect();inspect();}
      },{rootMargin:'180px'});
      observer.observe(cardRef.current);
    }
    return ()=>{observer?.disconnect();controller.abort();};
  },[evidenceKey,unit.ref,unit.text,revision,!!overrideEvidence?.metadataAvailable]);
  useEffect(()=>{
    if(!onPrepareRecording||!cardRef.current)return;
    // Preload the visible/nearby review card, not the entire Bible or even
    // every result on the page. The Play button stays available immediately.
    if(typeof IntersectionObserver==='undefined'){onPrepareRecording(unit.ref);return;}
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){
        observer.disconnect();onPrepareRecording(unit.ref);
      }
    },{rootMargin:'180px'});
    observer.observe(cardRef.current);
    return ()=>observer.disconnect();
  },[onPrepareRecording,unit.ref,revision]);
  const text=auditDisplayText(unit.text);
  const candidates=useMemo(()=>unitReviewCandidates(wordIndex,unit),[wordIndex,unit.ref,unit.text]);
  const [decisionsOpen,setDecisionsOpen]=useState(!!showReviewDecisions);
  useEffect(()=>setDecisionsOpen(!!showReviewDecisions),[showReviewDecisions,unit.ref]);
  const decisions=useMemo(()=>candidates.map(card=>{const v=card.row.refs[card.index];return {card,decision:verseMark(marks[card.row.word],v.ref,v.occurrence)};}),[candidates,marks]);
  const reviewed=decisions.filter(({decision})=>['pass','fix'].includes(decision?.result)).length;
  const laterCount=decisions.filter(({decision})=>decision?.later).length;
  const byKey=useMemo(()=>new Map(candidates.map(c=>[c.row.word+'#'+c.row.refs[c.index].occurrence,c])),[candidates]);
  const verified=savedEvidence?.key===evidenceKey?savedEvidence:null;
  const evidence=overrideEvidence||verified?.evidence||(!revision?acoustic.overrideEvidence:null);
  const reviewCards=useMemo(()=>automaticAuditReviewCards(cards,candidates,marks,evidence,trialCorrections,draftModes),[cards,candidates,marks,evidence,trialCorrections,draftModes]);
  const visibleKeys=new Set([...existingKeys,...reviewCards.filter(c=>c.automatic).map(c=>c.key)]);
  const recordingPhase=evidence?'done':verified?.phase||'loading';
  const identity=auditRecordingIdentity(evidence);
  const referenceIpa=useMemo(()=>previewVerseIpa(unit,marks,evidence,trialCorrections||[]),[unit.ref,unit.text,marks,evidence,trialCorrections]);
  const ipaPreview=useMemo(()=>{
    const readings=new Map(referenceIpa);
    for(const row of acoustic.rows||[])if(row.ipa){const key=row.offset+':'+row.endOffset;readings.set(key,mergeAuditIpaEstimate(readings.get(key),row));}
    return readings;
  },[referenceIpa,acoustic.rows]);
  const parts=auditHighlightParts(text,candidates.map(c=>c.row.refs[c.index]));
  const highlighted=candidates.map((c,i)=>{
    const {start,end,before,word}=parts.result[i],editing=visibleKeys.has(c.key);
    return <React.Fragment key={c.key}><AuditPilcrows text={before}/><AuditIpaWord reading={ipaPreview.get(start+':'+end)}>{editing?<mark className="rounded bg-yellow-200 px-0.5 text-black">{word}</mark>:<button type="button" className="inline cursor-pointer rounded-sm underline decoration-dotted underline-offset-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary" title={'Add '+c.label+' to review'} aria-label={'Add '+c.label+' to review'} onClick={()=>onAdd(c)}>{word}</button>}</AuditIpaWord></React.Fragment>;
  });
  return <section ref={cardRef} onFocusCapture={onFocus} onPointerDownCapture={onFocus} aria-label={displayRef(unit)+' word review'} className={"audit-verse-card "+(activePlayer?"audit-verse-active":"")}>
    <div className="audit-verse-header"><h3 className="audit-reference-title">{referenceSelector||displayRef(unit)}</h3>{headerControls}</div>
    <div className="audit-verse-reading">
      {!trialActive&&<div className="audit-recording-identity" aria-label="Saved reader recording details">
        <span className="audit-recording-voice" title={identity.voice||'No verified voice metadata'}>{recordingPhase==='loading'?'Checking saved voice…':identity.label}</span>
        {recordingReviewStatus&&<span className={'audit-count-chip '+recordingReviewStatus.className} title="Saved review status for this exact word occurrence">{recordingReviewStatus.label}</span>}
        <span>{identity.savedAt?<>Saved <time dateTime={identity.savedAt.toISOString()}>{new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short'}).format(identity.savedAt)}</time></>:recordingPhase!=='loading'?'Saved date unknown':null}</span>
      </div>}
      {activePlayer?React.cloneElement(activePlayer,{ipaPreview,reviewActions,reviewSelection:{...activePlayer.props.reviewSelection,existingKeys:visibleKeys}}):<>
        <p className="audit-verse-text">{auditNotePilcrow(unit,text)&&<AuditPilcrows text="¶"/>}{highlighted}<AuditPilcrows text={parts.tail}/></p>
        {reviewActions}
      </>}
      <p className="text-xs text-muted-foreground">Flagged words and saved pronunciation changes appear below automatically. Click other printed words to add them.</p>
    </div>
    {reviewReady&&<details className="audit-review-decisions" open={decisionsOpen} onToggle={e=>setDecisionsOpen(e.currentTarget.open)}>
      <summary><b>{reviewed===decisions.length?'All words reviewed':reviewed?'Partly reviewed':'Not reviewed'}</b> · {reviewed}/{decisions.length}{laterCount>0?' · '+laterCount+' marked for later':''}</summary>
      {decisionsOpen&&<div className="audit-decision-panel">
        <div className="audit-decision-grid">{decisions.map(({card,decision})=>{
          const done=['pass','fix'].includes(decision?.result);
          const text=decision?.later?'Marked for later':decision?.result==='pass'?'Passed':decision?.result==='fix'?'Fix saved':'Not reviewed';
          return <div key={card.key} className="audit-decision-item">
            <button type="button" className="audit-decision-word" onClick={()=>{if(!visibleKeys.has(card.key))onAdd(card);}} title={'Open '+card.label+' in word review'}>{card.label}</button>
            <span className={'audit-decision '+(decision?.later?'audit-decision-later':decision?.result==='pass'?'audit-decision-pass':decision?.result==='fix'?'audit-decision-fix':'audit-decision-pending')}>{text}</span>
            {done&&<button type="button" className="audit-button audit-undo-review" disabled={reopenDisabled} aria-label={'Undo review of '+card.label} onClick={()=>onReopen(card.key)}>Undo</button>}
            <button type="button" className="audit-button audit-mark-later" disabled={reopenDisabled} aria-pressed={!!decision?.later} aria-label={(decision?.later?'Remove later flag for ':'Mark for later review: ')+card.label} onClick={()=>onToggleLater(card)}>{decision?.later?'Unflag':'Later'}</button>
          </div>;
        })}</div>
        <button type="button" className="audit-button audit-undo-review" disabled={reopenDisabled||!reviewed} onClick={()=>onReopen(null)}>Reopen whole {unit.verse>0?'verse':'section'}</button>
      </div>}
    </details>}
    {(autoInspect||acoustic.rows)&&acoustic.status&&<div role="status" className={"audit-acoustic-status "+(acoustic.phase==='done'?'audit-acoustic-done':'')}><span>{acoustic.status}</span>{acoustic.phase==='error'&&<button type="button" className="underline text-foreground" onClick={onRetryIpa}>Retry</button>}</div>}
    {reviewCards.length>0?<div className="audit-editors"><h4 className="text-xs font-semibold text-muted-foreground">Word review</h4><div className="divide-y divide-border">{reviewCards.map(card=>renderEditor(card,evidence,recordingPhase,acoustic,trialActive))}</div></div>:<p className="text-xs text-muted-foreground">Select a printed word to review.</p>}
    {regeneration}
    <details className="audit-evidence">
      <summary>{unit.verse>0?'Verse IPA':'Section IPA'}</summary>
      <div className="mt-2"><VerseIpaPanel key={unit.ref+'|'+epoch} unit={unit} busy={busy} setBusy={setBusy} revision={revision} scope={scope} autoInspect={autoInspect}
        reviewState={(word,occurrence)=>{const c=byKey.get(word+'#'+occurrence);return !c?'unavailable':visibleKeys.has(c.key)?'editing':'available';}}
        onReviewWord={(word,occurrence)=>{const c=byKey.get(word+'#'+occurrence);if(c&&!visibleKeys.has(c.key))onAdd(c);}}/></div>
    </details>
  </section>;
}


