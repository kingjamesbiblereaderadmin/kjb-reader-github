import React from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';

// The label and independent arrows always stay together, even when the
// surrounding command strip needs to wrap on a small display.
export default function AuditNavigator({label,position,previous,next,onPrevious,onNext,disabled=false,nextLocked=false,detail}){
  return <div className="audit-navigator" role="group" aria-label={label+' navigation'}>
    <button type="button" className="audit-nav-arrow" disabled={disabled||previous==null} onClick={onPrevious} aria-label={'Previous '+label.toLowerCase()} title={'Previous '+label.toLowerCase()+' (including reviewed)'}><ChevronLeft className="h-4 w-4"/></button>
    <span className="audit-nav-counter" title={detail} aria-live="polite">{label} {position}</span>
    <button type="button" className="audit-nav-arrow" disabled={disabled||nextLocked||next==null} onClick={onNext} aria-label={'Next '+label.toLowerCase()} title={'Next '+label.toLowerCase()+' (filtered matches)'}><ChevronRight className="h-4 w-4"/></button>
  </div>;
}
