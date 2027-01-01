import {verseMark} from './wordAudit.js';
import {auditReviewRefs} from './verseIpaReview.js';

const tally=()=>({total:0,passed:0,fixes:0,remaining:0});
const add=(a,b)=>{for(const key of ['total','passed','fixes','remaining'])a[key]+=b[key];};
export const auditRecordingComplete=p=>!!p?.total&&!p.remaining&&!p.verificationPending;
const complete=auditRecordingComplete;
const summary=()=>({...tally(),books:{done:0,total:0},chapters:{done:0,total:0},verses:{done:0,total:0},recordings:{done:0,total:0}});
const record=(p,u,t)=>{
  add(p,t);
  if(t.verificationPending)p.verificationPending=(p.verificationPending||0)+1;
  p.recordings.total++;if(complete(t))p.recordings.done++;
  if(u.verse>0){p.verses.total++;if(complete(t))p.verses.done++;}
};
const bookKey=unit=>unit.ref.split(':')[0];
export const auditChapterKey=unit=>bookKey(unit)+':'+unit.chapter;

// All denominators come from the unfiltered inventory. Iterate the printed
// occurrence index once; a fix (including a respell) counts just like a pass.
export function auditBookProgress(books,units,words,marks={},verificationRefs=new Set()){
  const byUnit=new Map(units.map(u=>[u.ref,tally()])),laterByUnit=new Map();
  for(const row of words){
    const mark=marks[row.word];
    for(const v of row.refs){
      const p=byUnit.get(v.ref);if(!p)continue;
      p.total++;
      const decision=verseMark(mark,v.ref,v.occurrence),result=decision?.result;
      if(decision?.later)laterByUnit.set(v.ref,(laterByUnit.get(v.ref)||0)+1);
      p[result==='pass'?'passed':result==='fix'?'fixes':'remaining']++;
    }
  }
  for(const ref of verificationRefs){const p=byUnit.get(ref);if(p)p.verificationPending=true;}
  const overall=summary(),byBook=new Map(),byChapter=new Map();
  for(const book of books){
    const p=summary();p.books.total=1;p.chapters.total=book.chapters;
    byBook.set(book.abbr,p);
    for(let n=1;n<=book.chapters;n++){
      const chapter=summary();chapter.chapters.total=1;byChapter.set(book.abbr+':'+n,chapter);
    }
  }
  for(const unit of units){
    const book=byBook.get(bookKey(unit)),key=auditChapterKey(unit),p=byUnit.get(unit.ref);
    if(!book||!p)continue;
    if(!byChapter.has(key))byChapter.set(key,summary());
    record(overall,unit,p);record(book,unit,p);record(byChapter.get(key),unit,p);
  }
  for(const book of books){
    const p=byBook.get(book.abbr);
    for(let n=1;n<=book.chapters;n++){
      const c=byChapter.get(book.abbr+':'+n);
      // Do not treat a missing or empty chapter inventory as completed.
      if(complete(c)&&c.verses.total>0&&complete(byUnit.get(book.abbr+':'+n+':chapter'))){c.chapters.done=1;p.chapters.done++;}
    }
    const opening=complete(byUnit.get(book.abbr+':0:book-full'));
    const titleRequired=book.abbr==='GEN'||book.abbr==='MAT';
    const title=!titleRequired||complete(byUnit.get(book.abbr+':0:title'));
    if(complete(p)&&opening&&title&&p.chapters.done===p.chapters.total)p.books.done=1;
    for(const key of ['books','chapters']){
      overall[key].done+=p[key].done;overall[key].total+=p[key].total;
    }
  }
  return {overall,byBook,byChapter,byUnit,laterByUnit};
}

// Completion for the selected book/chapter uses the full inventory, never the
// filtered playback queue or the session's heard set. Exclusions and later
// marks are diagnostics only and may overlap.
export function auditReviewScopeProgress(inventory,progress,excludedRefs=new Set()){
  const result={total:0,done:0,pending:0,pendingVerses:0,later:0,excluded:0};
  for(const unit of inventory){
    result.total++;
    if(complete(progress.byUnit.get(unit.ref))){result.done++;continue;}
    result.pending++;
    if(unit.verse>0)result.pendingVerses++;
    if(progress.laterByUnit?.get(unit.ref)>0)result.later++;
    if(excludedRefs.has(unit.ref))result.excluded++;
  }
  return {...result,complete:result.total>0&&result.pending===0};
}

// Filter the playback inventory, not the global completion statistics.
// Inclusion selects matching word occurrences; exclusions hide the entire
// recording, even when an excluded word is already reviewed.
export function filterBookReviewUnits(units,rows,marks,{status='all',excludedRefs=new Set(),byUnit,terms=[],exact=true}={}){
  const laterRefs=new Set();
  const candidates=new Map(units.filter(u=>!excludedRefs.has(u.ref)).map(u=>[u.ref,tally()]));
  for(const row of rows){
    const mark=marks[row.word];
    for(const v of row.refs){
      const p=candidates.get(v.ref);if(!p)continue;
      p.total++;
      const decision=verseMark(mark,v.ref,v.occurrence),result=decision?.result;
      if(decision?.later)laterRefs.add(v.ref);
      p[result==='pass'?'passed':result==='fix'?'fixes':'remaining']++;
    }
  }
  const matchingTerms=terms.length>1&&['attention','unmarked','partial','fix','later'].includes(status)?auditReviewRefs(rows,new Set(candidates.keys()),(row,v)=>{
    const result=verseMark(marks[row.word],v.ref,v.occurrence)?.result;
    return status==='attention'?(!!verseMark(marks[row.word],v.ref,v.occurrence)?.later|| (result!=='pass'&&result!=='fix')):status==='later'?!!verseMark(marks[row.word],v.ref,v.occurrence)?.later:status==='fix'?result==='fix':result!=='pass'&&result!=='fix';
  },terms,exact):null;
  return units.filter(u=>{
    if(matchingTerms&&!matchingTerms.has(u.ref))return false;
    const p=candidates.get(u.ref);if(!p?.total)return false;
    if(status==='later')return laterRefs.has(u.ref);
    const full=byUnit?.get(u.ref)||p;
    if(status==='attention')return laterRefs.has(u.ref)||p.remaining>0||!!full.verificationPending;
    if(status==='unmarked')return p.remaining>0||!!full.verificationPending;
    if(status==='partial')return (p.remaining>0||full.verificationPending)&&full.remaining<full.total;
    if(status==='completed')return complete(full);
    if(status==='fix')return p.fixes>0;
    return true;
  });
}

// Preserve reading position if the current recording disappears on approval;
// never jump backwards/wrap to a reviewed recording.
export function selectBookReviewUnit(scope,eligible,cursor){
  if(!cursor)return eligible[0];
  if(cursor==='finished')return undefined;
  const current=eligible.find(u=>u.ref===cursor);
  if(current)return current;
  const at=scope.findIndex(u=>u.ref===cursor);
  if(at<0)return eligible[0];
  const following=new Set(scope.slice(at+1).map(u=>u.ref));
  return eligible.find(u=>following.has(u.ref));
}
