import {approvedIpaFor} from '../../../base44/shared/approvedContextSsml.ts';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { getBibleData } from '@/lib/bibleCache';
import { BIBLE_BOOKS } from '@/lib/bibleData';
import { fetchChapterSync, resolveSubscript, resolveColophon, resolveEndMarker } from '@/lib/bibleApi';
import { loadOverrides } from '@/lib/bibleTextOverrides';
import { AUDIT_SECTIONS, matchesAuditReference, collectAuditUnits, readingAuditPage, matchesAuditSection, sectionTextMatches, orderedAuditMatches, matchesAuditPhrase, auditWordSearchTerms, matchesAuditWord, auditWordSearchRefs, selectedAuditUnit, createAuditReviewMatcher, auditReviewRefs, longestAuditUnits, auditSearchTermCounts, auditFilteredTotals, diagnoseAuditFilters } from '@/lib/tts/verseIpaReview';
import { buildWordList, displayRef, occurrenceLabel, occurrenceKey, printedText, auditDisplayText, auditNotePilcrow, printedWordRoot, verseMark, savedVerseMark, verseStatus, reviewCounts, fixLines, planUnitApproval, planVisibleUnitApprovals, planUnitReopen, planUnitLater, planListenedApproval, unitReviewCandidates, isPendingOccurrence, unitReviewProgress } from '@/lib/tts/wordAudit';
import { auditNoteUnits } from '@/lib/tts/auditNoteUnits';
import useRecordedVersePlayer from '@/hooks/useRecordedVersePlayer';
import useSavedWordReplay from '@/hooks/useSavedWordReplay';
import {matchingAuditVerses,canPlayAllAuditVerses} from '@/lib/tts/auditPlaybackQueue';
import useAutomaticVerseIpa from '@/hooks/useAutomaticVerseIpa';
import {auditIpaJob,orderAuditIpaJobs} from '@/lib/tts/auditIpaQueue';
import {loadSavedOverrideEvidence} from '@/lib/tts/phonemeDetect';
import {recordedWordReading,auditOverrideIndicator} from '@/lib/tts/auditOverrideIndicator';
import {auditRecordingReviewStatus} from '@/lib/tts/auditRecordingIdentity';
import {canApproveAuditUnit,nextPublishedReviewIndex,shouldAdvanceAuditReview} from '@/lib/tts/auditPublishedTrial';
import {applyReviewEvent} from '@/lib/tts/wordAuditEvents';
import useWordAuditReview from '@/hooks/useWordAuditReview';
import { rememberAuditRecording } from '@/lib/tts/offlineAudio';
import {invalidateSavedAuditRecording} from '@/lib/tts/savedAuditRecording';
import { buildWordClock } from '@/lib/tts/wordClock';
import categories from '@/lib/tts/auditCategories.json';
import commonRp from '@/lib/tts/commonRpBacktrack.json';
import groupedRp from '@/lib/tts/groupedRpReview.json';
import belovedReviewTargets from '@/lib/tts/belovedReviewTargets.json';
import {commonRpTarget,commonRpDraft,commonRpLabel} from '@/lib/tts/commonRpReference.js';
import { auditCategoryOptions as categoryOptions, createAuditCategoryMatcher, normalCategoryKey, validExcludedCategories, validExclusionExceptions, auditExcludedUnitRefs, auditScopeWithoutExcludedUnits, auditRowsForCategory } from '@/lib/tts/auditCategoryFilters';
import AuditCategoryExclusions from '@/components/dev/AuditCategoryExclusions';
import AuditFilterExplanation from '@/components/dev/AuditFilterExplanation';
import RecordedVersePlayer from '@/components/dev/RecordedVersePlayer';
import ReaderPushNotice from '@/components/dev/ReaderPushNotice';
import {combinedUnitEdits,combinedRequest,matchesCombinedTrial,changedVerse,groupReviewCards} from '@/lib/tts/auditCombinedReview';
import {invokeIndependentTrial} from '@/lib/tts/independentAuditQueue';
import {prepareAuditTrial,retainedTrialVariant,rememberTrialVariant,forgetTrialVariants,latestTrialForReading,replayOrGenerateAuditTrial} from '@/lib/tts/auditTrialRequest';
import {retainPushCards} from '@/lib/tts/auditPushFeedback';
import {resolveAuditWordPosition,auditScopedNeighbours,auditOccurrenceNeighbours,auditFilteredPosition,isAuditOutsideFilter,selectAuditNavigationAnchor,auditWordTarget,auditCounterText,auditReadingScope,auditScopedPosition} from '@/lib/tts/auditWordBrowse';
import AuditNavigator from '@/components/dev/AuditNavigator';
import VerseWordReviewGroup from '@/components/dev/VerseWordReviewGroup';
import WordAudioClipPanel from '@/components/dev/WordAudioClipPanel';
import AuditTimingEditor from '@/components/dev/AuditTimingEditor';
import {referenceWavForTrial} from '@/lib/tts/auditReferenceAudio';
import { ChevronLeft, ChevronDown, Play, X, Search, SlidersHorizontal, Check, History, AudioLines, Copy, RefreshCw, Upload, Headphones } from 'lucide-react';
import WordAuditHistory, {WordAuditProgress} from '@/components/dev/WordAuditHistory';
import AuditBookFilters from '@/components/dev/AuditBookFilters';
import AuditBookProgress from '@/components/dev/AuditBookProgress';
import {auditBookProgress,auditRecordingComplete,auditReviewScopeProgress,filterBookReviewUnits,selectBookReviewUnit,auditChapterKey} from '@/lib/tts/auditBookProgress';
import {bulkReadingPlan} from '@/lib/tts/auditBulkReading';
import {HAST_ONCE,runHastOnce,hastTrialStore} from '@/lib/tts/auditHastOnce';
import GroupedRpBatchControl from '@/components/dev/GroupedRpBatchControl';
import {createAuditMediaQueue} from '@/lib/tts/auditMediaQueue';
import './wordAudit.css';

const PAGE_SIZE = 20;
const DEFAULT_BOOK_FILTERS={testament:'all',status:'unmarked',section:'all',find:'',reference:'',exact:true};
// A blob: URL, because iOS Safari and WKWebView often refuse to play data: audio.
const trialUrl = base64 => URL.createObjectURL(new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type: 'audio/mpeg' }));
const VIEW='kjb-word-audit-view-v2';
const dropOldStart=saved=>(saved&&saved.after==='abundantly'&&saved.wordLayout!=='word'?{...saved,after:''}:saved)||{};
const readView=()=>{try{const saved=JSON.parse(localStorage.getItem(VIEW));return saved?dropOldStart(saved):{...dropOldStart(JSON.parse(localStorage.getItem('kjb-word-audit-view-v1')||'{}')),legacyPosition:true};}catch{return {};}};
const button = 'audit-button';
const primaryButton=button+' audit-button-primary';
const playButton=button+' audit-action-play';
const tryButton=button+' audit-action-try';
const passButton=button+' audit-action-pass';
const approveButton=button+' audit-action-approve';
const pushButton=button+' audit-action-push';
const matchesCategory = createAuditCategoryMatcher(categories);
const previewCategory=(row,include,exclude=[],list=new Set(),v)=>matchesCategory(row,include,exclude,list,{},v);
const optionLabel=(options,key)=>options.find(([value])=>value===key)?.[1]||key;
const statusLabels={attention:'Needs attention',unmarked:'Not fully reviewed',fix:'Marked Fix',later:'Marked for later',passed:'Fully passed',completed:'Completed',partial:'Partly reviewed'};
const verseUnit=u=>Number(u.verse)>0;

// Match the combined-trial backend's syntax before offering an IPA to copy.
const cleanCopyIpa=value=>String(value||'').trim().replace(/^\/([^/]+)\/$/,'$1').replace(/^\[([^\]]+)\]$/,'$1').trim().normalize('NFC');
const validCopyIpa=value=>/^[a-z\u00e6\u00f0\u00f8\u014b\u0250-\u02af\u02b0-\u02ff\u0300-\u036f\u03b2\u03b8\u03c7. ]{1,120}$/u.test(cleanCopyIpa(value));

export default function BibleNamePronunciationTester() {
  const [words, setWords] = useState([]);
  const [independentPreview,setIndependentPreview]=useState(false);
  const [independentRequestId,setIndependentRequestId]=useState('');
  const invokeTrial=(payload,independent=independentPreview)=>independent?invokeIndependentTrial(base44,payload,{onQueued:setIndependentRequestId}):base44.functions.invoke('testPronunciation',payload);
  const {marks,ready,record,recordBatch,syncStatus,retry}=useWordAuditReview(words);
  const [auditTab,setAuditTab]=useState(()=>['history','readthrough'].includes(readView().auditTab)?readView().auditTab:'review');
  const sectionMode=auditTab==='readthrough';
  const [readBook,setReadBook]=useState(()=>readView().readBook||'GEN');
  const [readChapter,setReadChapter]=useState(()=>readView().readChapter||'1');
  const [readFilters,setReadFilters]=useState(()=>({...DEFAULT_BOOK_FILTERS,...readView().readFilters}));
  const [readAutoNext,setReadAutoNext]=useState(()=>readView().readAutoNext!==false);
  const [reviewAutoNext,setReviewAutoNext]=useState(()=>readView().reviewAutoNext!==false);
  const [readCursor,setReadCursor]=useState('');
  const [rpReviewRefs,setRpReviewRefs]=useState(null);
  const [rpQueueError,setRpQueueError]=useState('');
  const [readRevisit,setReadRevisit]=useState(false);
  const [heard,setHeard]=useState(()=>new Set());
  const [flagged,setFlagged]=useState(()=>new Set());
  const [after, setAfter] = useState(()=>readView().legacyPosition&&readView().after==='abundantly'?'':(readView().after??''));
  const [startDraft,setStartDraft]=useState(after);
  const [wordLayout,setWordLayout]=useState(()=>readView().wordLayout==='word'?'word':'list');
  const [wordCursor,setWordCursor]=useState(()=>readView().wordCursor||{word:'',index:0});
  const [show, setShow] = useState(()=>readView().show??'unmarked');
  const [category, setCategory] = useState(()=>readView().category??'all');
  const [excludedCategories, setExcludedCategories] = useState(()=>validExcludedCategories(readView().excludedCategories));
  const [exclusionExceptions,setExclusionExceptions]=useState(()=>validExclusionExceptions(readView().exclusionExceptions));
  const exceptionSets=useMemo(()=>Object.fromEntries(Object.entries(exclusionExceptions).map(([key,list])=>[key,new Set(list)])),[exclusionExceptions]);
  const filteredCategoryMatcher=useCallback((row,include='all',exclude=[],list=new Set(),occurrence)=>matchesCategory(row,include,exclude,list,exceptionSets,occurrence),[exceptionSets]);
  const [custom, setCustom] = useState(()=>readView().custom??'');
  const [find, setFind] = useState('');
  const [reference,setReference]=useState('');
  const [section,setSection]=useState('all');
  const [sectionText,setSectionText]=useState('');
  const [matchWord, setMatchWord] = useState(true);
  const [multiMode,setMultiMode]=useState('auto');
  const [sort, setSort] = useState(()=>readView().sortMode===2?readView().sort??'auto':'auto');
  const [pickedRef,setPickedRef]=useState('');
  // Temporary navigation override only; never changes persisted decisions.
  const [revisit,setRevisit]=useState(null);
  const [reviewTarget,setReviewTarget]=useState(null);
  const [temporary,setTemporary]=useState({});
  const [temporaryEpoch,setTemporaryEpoch]=useState(0);
  const previousPlayedRef=useRef(null);
  const [applying, setApplying] = useState('');
  const [pushFeedback,setPushFeedback]=useState({});
  const [regenerated,setRegenerated]=useState({});
  const [timingDrafts,setTimingDrafts]=useState({});
  const [regenFeedback,setRegenFeedback]=useState({});
  const regenCache=useRef(new Map());
  const trialVariants=useRef(new Map());
  const retainedTrialUrls=useRef(new Set());
  useEffect(()=>()=>{for(const url of retainedTrialUrls.current)URL.revokeObjectURL(url);retainedTrialUrls.current.clear();},[]);
  const regenInFlight=useRef(null);
  const [regenActive,setRegenActive]=useState('');
  const [detecting, setDetecting] = useState('');
  const [autoAudioIpa,setAutoAudioIpa]=useState(true);
  const [ipaFocus,setIpaFocus]=useState('');
  const [audioRevisions,setAudioRevisions]=useState({});
  const [activeOverrideEvidence,setActiveOverrideEvidence]=useState(null);
  const [pushedOverrideEvidence,setPushedOverrideEvidence]=useState({});
  const [page, setPage] = useState(()=>readView().legacyPosition&&readView().after==='abundantly'?0:(readView().page??0));
  const [refIndex, setRefIndex] = useState(()=>readView().readingOrderVersion===1?readView().refIndex??{}:{});
  const [drafts, setDrafts] = useState({});
  const [respells, setRespells] = useState({});
  const [readingModes,setReadingModes]=useState({});
  const draftModesByRef=useMemo(()=>{
    const grouped=new Map();
    for(const [key,mode] of Object.entries(readingModes)){
      const ref=key.split('|')[1]?.split('#')[0];
      if(!ref)continue;
      if(!grouped.has(ref))grouped.set(ref,{});
      grouped.get(ref)[key]=mode;
    }
    return grouped;
  },[readingModes]);
  const [copiedReading,setCopiedReading]=useState(null);
  const [hastRun,setHastRun]=useState(null);
  const [hastNotes,setHastNotes]=useState([]);
  useEffect(()=>{let alive=true;if(ready)base44.auth.me().then(me=>me?.role==='admin'&&me.id?hastTrialStore(me.id).loadNotes():[]).then(notes=>{if(alive)setHastNotes(notes||[]);}).catch(()=>{});return()=>{alive=false;};},[ready]);
  const hastPause=useRef(false);
  const hastRunning=useRef(false);
  const [hastBackgroundActive,setHastBackgroundActive]=useState(false);
  const mediaQueue=useMemo(()=>createAuditMediaQueue(),[]);
  const [hastPendingRefs,setHastPendingRefs]=useState(()=>new Set());
  const batchPendingRef=useRef(new Set());
  const updateBatchPending=value=>{batchPendingRef.current=value;setHastPendingRefs(value);};
  const batchLocked=ref=>hastBackgroundActive&&hastPendingRefs.has(ref);
  const rejectPendingEdit=ref=>{if(!hastRunning.current||!batchPendingRef.current.has(ref))return false;setStatus('This recording is waiting for the hast batch. Edit it after regeneration.');return true;};
  useEffect(()=>()=>{hastPause.current=true;},[]);
  const manualSchedule=work=>mediaQueue.run(work);
  const [bulkReading,setBulkReading]=useState(()=>{try{return JSON.parse(localStorage.getItem('kjb-audit-bulk-reading'))||null;}catch{return null;}});
  const saveBulkReading=reading=>{setBulkReading(reading);try{if(reading)localStorage.setItem('kjb-audit-bulk-reading',JSON.stringify(reading));else localStorage.removeItem('kjb-audit-bulk-reading');}catch{}};
  const [clipSelection,setClipSelection]=useState(null);
  const [focusRequest,setFocusRequest]=useState(null);
  const focusSequence=useRef(0);
  const requestFocus=target=>setFocusRequest({...target,id:++focusSequence.current});
  const [status, setStatus] = useState('Loading the PCE text…');
  const player = useRecordedVersePlayer('app',{reviewGate:true,inlinePlayer:true,onRecordingEnded:unit=>{if(sectionMode)setHeard(old=>old.has(unit.ref)?old:new Set([...old,unit.ref]));}});

  const wordReplay=useSavedWordReplay(()=>player.audioRef.current?.pause());

  useEffect(() => {
    let live = true;
    Promise.all([getBibleData(),loadOverrides()])
      .then(([data]) => {
        if (!live) return;
        const versesForChapter = (book, chapter) => fetchChapterSync(book, chapter)?.verses;
        const list = buildWordList(BIBLE_BOOKS, data, versesForChapter, auditNoteUnits(BIBLE_BOOKS, data, versesForChapter, {subscript:resolveSubscript,colophon:resolveColophon,end:resolveEndMarker}));
        const saved=readView();
        if(saved.legacyPosition&&saved.readingOrderVersion===1){setRefIndex(Object.fromEntries(Object.entries(saved.refIndex||{}).map(([word,index])=>[word,Math.max(0,list.find(w=>w.word===word)?.refs.findIndex(v=>v.verseIndex===index+1)??0)])));}
        setWords(list);
        setStatus('');
      })
      .catch(e => { if (live) setStatus(e.message || 'Could not load the Bible text'); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if(!words.length)return;
    try { localStorage.setItem(VIEW, JSON.stringify({after,show,category,excludedCategories,exclusionExceptions,custom,page,refIndex,auditTab,sort,wordLayout,wordCursor,readBook,readChapter,readFilters,readAutoNext,reviewAutoNext,sortMode:2,readingOrderVersion:1})); } catch {}
  }, [after,show,category,excludedCategories,exclusionExceptions,custom,page,refIndex,auditTab,sort,wordLayout,wordCursor,readBook,readChapter,readFilters,readAutoNext,reviewAutoNext,words.length]);
  useEffect(()=>setStartDraft(after),[after]);

  const closeTemporaryReview=useCallback(()=>{
    setTemporary({});
    setTemporaryEpoch(n=>n+1);
    setPushFeedback(old=>Object.fromEntries(Object.entries(old).filter(([,f])=>!f.card?.extra)));
  },[]);
  const active = player.state.row;
  useEffect(()=>{
    const ref=active?.ref;
    if(!ref)return;
    // Queue advance / normal playback also closes temporary words. Replaying
    // another take of the same reference is not navigation.
    if(player.queue?.active&&changedVerse(previousPlayedRef.current,ref))closeTemporaryReview();
    previousPlayedRef.current=ref;
  },[active?.ref,player.queue?.active,closeTemporaryReview]);
  useEffect(() => {
    if (!active?.auditWord) return;
    const row = words.find(w => w.word === active.auditWord);
    const index = row?.refs.findIndex(v => v.ref === active.ref && v.occurrence === active.occurrence) ?? -1;
    if (index >= 0) setRefIndex(prev => ({ ...prev, [row.word]: index }));
  }, [active, words]);

  const counts = useMemo(() => new Map(words.filter(w => marks[w.word]).map(w => [w.word, reviewCounts(w, marks[w.word])])), [words, marks]);
  const searchTerms=useMemo(()=>auditWordSearchTerms(find),[find]);
  const customList=useMemo(()=>new Set(custom.split(/[\s,;]+/).filter(Boolean).map(normalCategoryKey)),[custom]);
  const categoryMatch=useCallback((row,v)=>filteredCategoryMatcher(row,category,[],customList,v),[filteredCategoryMatcher,category,customList]);
  const categoryProjection=useMemo(()=>auditRowsForCategory(words,category,filteredCategoryMatcher,customList),[words,category,filteredCategoryMatcher,customList]);
  const categoryKeys=useMemo(()=>new Set(categoryProjection.map(w=>w.word)),[categoryProjection]);
  // The cards always use the full canonical row; only search/status uses
  // the projected occurrences so saved occurrence indexes never shift.
  const categoryWords=useMemo(()=>words.filter(w=>categoryKeys.has(w.word)),[words,categoryKeys]);
  const units=useMemo(()=>collectAuditUnits(words,BIBLE_BOOKS),[words]);
  const excludedUnitRefs=useMemo(()=>auditExcludedUnitRefs(words,excludedCategories,filteredCategoryMatcher),[words,excludedCategories,filteredCategoryMatcher]);
  const wordIndex=useMemo(()=>new Map(words.map(w=>[w.word,w])),[words]);
  const bulkPlan=useMemo(()=>bulkReading&&ready?bulkReadingPlan(wordIndex.get(bulkReading.word),marks,bulkReading):null,[bulkReading,wordIndex,marks,ready]);
  const laterCount=useMemo(()=>Object.values(marks).reduce((n,mark)=>n+Object.values(mark?.laterReviews||{}).filter(Boolean).length,0),[marks]);
  const verificationRefs=useMemo(()=>new Set([...flagged,...draftModesByRef.keys(),...Object.keys(regenerated),...Object.keys(timingDrafts).filter(ref=>timingDrafts[ref]===regenerated[ref]?.url),...hastPendingRefs]),[flagged,draftModesByRef,regenerated,timingDrafts,hastPendingRefs]);
  const bookProgress=useMemo(()=>auditBookProgress(BIBLE_BOOKS,units,words,marks,verificationRefs),[units,words,marks,verificationRefs]);
  const readBookInfo=BIBLE_BOOKS.find(b=>b.abbr===readBook);
  const readTerms=useMemo(()=>auditWordSearchTerms(readFilters.find),[readFilters.find]);
  const readRows=useMemo(()=>categoryProjection.filter(w=>matchesAuditWord(w,readTerms,readFilters.exact)),[categoryProjection,readTerms,readFilters.exact]);
  const readInventory=useMemo(()=>{
    if(!sectionMode)return [];
    const books=new Set(BIBLE_BOOKS.filter(b=>(readBook==='all'||b.abbr===readBook)&&(readFilters.testament==='all'||b.testament===readFilters.testament)).map(b=>b.abbr));
    return units.filter(u=>books.has(u.ref.split(':')[0])&&(readChapter==='all'||u.chapter===Number(readChapter)));
  },[sectionMode,units,readBook,readChapter,readFilters.testament]);
  const readOverall=useMemo(()=>auditReviewScopeProgress(readInventory,bookProgress,excludedUnitRefs),[readInventory,bookProgress,excludedUnitRefs]);
  const readScope=useMemo(()=>{
    if(rpReviewRefs)return units.filter(u=>rpReviewRefs.has(u.ref));
    const scope=readInventory.filter(u=>matchesAuditSection(u.ref,readFilters.section)&&matchesAuditReference(u,readFilters.reference,BIBLE_BOOKS));
    const refs=auditWordSearchRefs(readRows,readTerms,readFilters.exact,new Set(scope.map(u=>u.ref)));
    const categoryRefs=category==='all'?refs:auditReviewRefs(readRows,refs,()=>true);
    return scope.filter(u=>categoryRefs.has(u.ref)&&!excludedUnitRefs.has(u.ref));
  },[readInventory,readFilters,readRows,readTerms,category,excludedUnitRefs,rpReviewRefs,units]);
  const readUnits=useMemo(()=>sectionMode&&ready?(rpReviewRefs?readScope.filter(u=>unitReviewProgress(u,marks).remaining!==0):filterBookReviewUnits(readScope,readRows,marks,{status:readFilters.status,byUnit:bookProgress.byUnit,terms:readTerms,exact:readFilters.exact})):[],[sectionMode,ready,readScope,readRows,marks,readFilters.status,bookProgress,readTerms,readFilters.exact,rpReviewRefs]);
  const readCurrent=ready?((readRevisit?readScope.find(u=>u.ref===readCursor):null)||selectBookReviewUnit(readScope,readUnits,active?.ref||readCursor)):undefined;
  const readIndex=readUnits.findIndex(u=>u.ref===readCurrent?.ref);
  const readScopeIndex=readScope.findIndex(u=>u.ref===readCurrent?.ref);
  const readEligibleRefs=useMemo(()=>new Set(readUnits.map(u=>u.ref)),[readUnits]);
  const readPrevious=!ready?undefined:readScopeIndex<0?readScope.at(-1):readScope[readScopeIndex-1];
  const readNext=readScopeIndex<0?undefined:readScope.slice(readScopeIndex+1).find(u=>readEligibleRefs.has(u.ref));
  const bookChoices=BIBLE_BOOKS.filter(b=>readFilters.testament==='all'||b.testament===readFilters.testament);
  const currentBookKey=readBook==='all'?(readCurrent||readScope.at(-1))?.ref.split(':')[0]:readBook;
  const currentBookPosition=bookChoices.findIndex(b=>b.abbr===currentBookKey);
  const selectedBook=bookChoices[currentBookPosition];
  const chapterNumber=readChapter==='all'?((readCurrent||readScope.at(-1))?.chapter??0):Number(readChapter);
  const chapterAnchor=readCurrent||readScope.at(-1);
  const chapterTextUnits=chapterAnchor?readScope.filter(u=>auditChapterKey(u)===auditChapterKey(chapterAnchor)):[];
  const readHeard=readUnits.filter(u=>heard.has(u.ref)).length;
  const readFlagged=readUnits.filter(u=>flagged.has(u.ref)).length;
  // Avoid thousands of option elements when reviewing an entire testament.
  const readDropdownUnits=readUnits.length>1000&&readCurrent?readUnits.filter(u=>auditChapterKey(u)===auditChapterKey(readCurrent)):readUnits.length>1000?[]:readUnits;
  useEffect(()=>{if(sectionMode&&active?.ref)setReadCursor(active.ref);},[sectionMode,active?.ref]);
  useEffect(()=>{
    if(sectionMode&&ready&&active?.ref&&!readEligibleRefs.has(active.ref)&&!applying&&!readRevisit){
      player.stop();
    }
  },[sectionMode,ready,active?.ref,readEligibleRefs,applying,readRevisit,player.stop]);
  const referenceRefs=useMemo(()=>{
    if(!reference.trim()&&!sectionText.trim()&&section==='all')return null;
    const refs=new Set();
    for(const v of units)if(matchesAuditSection(v.ref,sectionText.trim()&&section==='all'?'notes':section)&&matchesAuditReference(v,reference,BIBLE_BOOKS)&&sectionTextMatches(v,sectionText))refs.add(v.ref);
    return refs;
  },[units,reference,section,sectionText]);
  const permittedRefs=useMemo(()=>auditScopeWithoutExcludedUnits(units,referenceRefs,excludedUnitRefs),[units,referenceRefs,excludedUnitRefs]);
  const {singleWord:singleWordScope,hasUnitSearch,readingOrder:reviewReadingOrder}=auditReadingScope({termCount:searchTerms.length,hasReference:referenceRefs!==null,sort});
  const sharedRefs = useMemo(()=>{
    const sameUnit=auditWordSearchRefs(categoryProjection,searchTerms,matchWord,permittedRefs);
    if(searchTerms.length<2||multiMode!=='phrase')return sameUnit;
    return new Set(units.filter(u=>sameUnit.has(u.ref)&&matchesAuditPhrase(u,find.replace(/[,;]+/g," "))).map(u=>u.ref));
  },[categoryProjection,searchTerms,matchWord,permittedRefs,multiMode,find,units]);
  const singleWordBrowse=singleWordScope&&pickedRef==='';
  const readingOrder=searchTerms.length>1||sort==='reading'||sort==='longest'||(sort==='auto'&&hasUnitSearch&&!singleWordBrowse);
  const effectiveSort=sort==='auto'?'az':sort;
  const matchesReview=useMemo(()=>{
    const review=createAuditReviewMatcher(marks,counts,show,reviewReadingOrder);
    return (row,v)=>categoryMatch(row,v)&&review(row,v);
  },[marks,counts,show,reviewReadingOrder,categoryMatch]);
  const searchRows=useMemo(()=>{
    const start=effectiveSort==='az'&&!reviewReadingOrder?after.trim().toLowerCase():'';
    return categoryWords.filter(w=>{
      if(find.trim()&&(!searchTerms.length||!matchesAuditWord(w,searchTerms,matchWord)))return false;
      if(sharedRefs&&!w.refs.some(v=>sharedRefs.has(v.ref)&&categoryMatch(w,v)))return false;
      if(!find.trim()&&!reference.trim()&&!sectionText.trim()&&start&&w.word.localeCompare(start)<0)return false;
      return true;
    });
  },[categoryWords,after,find,matchWord,searchTerms,sharedRefs,referenceRefs,reference,sectionText,reviewReadingOrder,effectiveSort,categoryMatch]);
  const filteredRefs=useMemo(()=>auditReviewRefs(searchRows,sharedRefs,matchesReview,searchTerms,matchWord),[searchRows,sharedRefs,matchesReview,searchTerms,matchWord]);
  const termCounts=useMemo(()=>searchTerms.length>1?auditSearchTermCounts(searchRows,searchTerms,matchWord,filteredRefs,matchesReview):[],[searchRows,searchTerms,matchWord,filteredRefs,matchesReview]);
  const orderedUnits=useMemo(()=>sort==='longest'?longestAuditUnits(units):units,[sort,units]);
  const rawUnitRefs=useMemo(()=>{
    if(!readingOrder&&!sharedRefs)return null;
    const refs=new Set();
    for(const row of searchRows)for(const v of row.refs)if((!sharedRefs||sharedRefs.has(v.ref))&&categoryMatch(row,v))refs.add(v.ref);
    return refs;
  },[readingOrder,sharedRefs,searchRows,categoryMatch]);
  const scopeUnits=useMemo(()=>orderedAuditMatches(orderedUnits,rawUnitRefs),[orderedUnits,rawUnitRefs]);
  const navigationRefs=useMemo(()=>filteredRefs??(rawUnitRefs?auditReviewRefs(searchRows,rawUnitRefs,matchesReview):null),[filteredRefs,rawUnitRefs,searchRows,matchesReview]);
  const matchedUnits=useMemo(()=>orderedAuditMatches(orderedUnits,navigationRefs),[orderedUnits,navigationRefs]);
  const searchRowSet=useMemo(()=>new Set(searchRows.map(row=>row.word)),[searchRows]);
  const filteredTotals=useMemo(()=>auditFilteredTotals(searchRows,navigationRefs,matchesReview),[searchRows,navigationRefs,matchesReview]);
  const readCount=useMemo(()=>({
    verses:readUnits.filter(verseUnit).length,totalVerses:readInventory.filter(verseUnit).length,
    announcements:readUnits.filter(u=>u.ref.endsWith(':chapter')).length,
  }),[readInventory,readUnits]);
  // Only calculate explanations when the result is empty. These checks are
  // read-only and use the same inventory and saved decisions as the results.
  const filterDiagnosis=useMemo(()=>{
    if(!ready||auditTab==='history'||(sectionMode?readUnits.length>0&&(readCount.verses>0||!readCount.totalVerses):filteredTotals.occurrences>0))return null;
    const diagnoseVerses=sectionMode&&readCount.totalVerses>0&&readCount.verses===0;
    const terms=sectionMode?readTerms:searchTerms,exact=sectionMode?readFilters.exact:matchWord;
    const allScope=new Set(units.filter(u=>!diagnoseVerses||verseUnit(u)).map(u=>u.ref));
    const initial=auditWordSearchRefs(words,terms,exact,allScope);
    const stages=[];
    const intersect=(scope,allowed)=>new Set([...scope].filter(ref=>allowed.has(ref)));
    const retain=predicate=>scope=>new Set(units.filter(u=>scope.has(u.ref)&&predicate(u)).map(u=>u.ref));
    if(sectionMode){
      if(readBook!=='all'||readChapter!=='all'||readFilters.testament!=='all'){
        const bookName=readBookInfo?.shortName||(readFilters.testament==='old'?'Old Testament':readFilters.testament==='new'?'New Testament':'All books');
        stages.push({label:'Book / chapter: '+bookName+(readChapter==='all'?'':' · '+(readChapter==='0'?'opening':'Chapter '+readChapter)),apply:scope=>intersect(scope,new Set(readInventory.map(u=>u.ref)))});
      }
      if(readFilters.reference.trim())stages.push({label:'Bible reference: '+readFilters.reference,apply:retain(u=>matchesAuditReference(u,readFilters.reference,BIBLE_BOOKS))});
      if(readFilters.section!=='all')stages.push({label:'Spoken section: '+optionLabel(AUDIT_SECTIONS,readFilters.section),apply:retain(u=>matchesAuditSection(u.ref,readFilters.section))});
    }else{
      if(reference.trim())stages.push({label:'Bible reference: '+reference,apply:retain(u=>matchesAuditReference(u,reference,BIBLE_BOOKS))});
      if(section!=='all'||sectionText.trim())stages.push({label:'Spoken section: '+optionLabel(AUDIT_SECTIONS,sectionText.trim()&&section==='all'?'notes':section),apply:retain(u=>matchesAuditSection(u.ref,sectionText.trim()&&section==='all'?'notes':section))});
      if(sectionText.trim())stages.push({label:'Section text: '+sectionText,apply:retain(u=>sectionTextMatches(u,sectionText))});
      if(terms.length>1&&multiMode==='phrase')stages.push({label:'Exact phrase: '+find,apply:retain(u=>matchesAuditPhrase(u,find.replace(/[,;]+/g," ")))});
    }
    const candidates=sectionMode?readRows:categoryProjection.filter(row=>matchesAuditWord(row,terms,exact));
    if(category!=='all')stages.push({label:'Word category: '+optionLabel(categoryOptions,category),apply:scope=>auditReviewRefs(candidates,scope,()=>true,terms,exact)});
    const start=!sectionMode&&effectiveSort==='az'&&!reviewReadingOrder&&!find.trim()&&!reference.trim()&&!sectionText.trim()?after.trim().toLowerCase():'';
    const statusRows=start?candidates.filter(w=>w.word.localeCompare(start)>=0):candidates;
    if(start)stages.push({label:'Start at word: '+start,apply:scope=>auditReviewRefs(statusRows,scope,()=>true,terms,exact)});
    for(const exclusion of excludedCategories){
      stages.push({label:'Exclude: '+optionLabel(categoryOptions,exclusion),apply:scope=>{
        const blocked=auditExcludedUnitRefs(words,[exclusion],filteredCategoryMatcher);
        return new Set([...scope].filter(ref=>!blocked.has(ref)));
      }});
    }
    const reviewStatus=sectionMode?readFilters.status:show;
    if(reviewStatus!=='all')stages.push({label:'Review status: '+(statusLabels[reviewStatus]||reviewStatus),apply:scope=>{
      if(sectionMode)return new Set(filterBookReviewUnits(units.filter(u=>scope.has(u.ref)),statusRows,marks,{status:reviewStatus,byUnit:bookProgress.byUnit,terms,exact}).map(u=>u.ref));
      const statusMatcher=createAuditReviewMatcher(marks,counts,show,reviewReadingOrder);
      return auditReviewRefs(statusRows,scope,(row,v)=>statusMatcher(wordIndex.get(row.word)||row,v),terms,exact);
    }});
    return diagnoseAuditFilters(initial,stages);
  },[ready,auditTab,sectionMode,readUnits.length,readCount,filteredTotals.occurrences,units,words,readTerms,searchTerms,readFilters,matchWord,readBook,readBookInfo,readChapter,readInventory,reference,section,sectionText,multiMode,find,category,readRows,categoryProjection,effectiveSort,reviewReadingOrder,after,excludedCategories,filteredCategoryMatcher,show,marks,bookProgress,counts,wordIndex]);
  const matchedUnitPositions=useMemo(()=>new Map(matchedUnits.map((u,i)=>[u.ref,i+1])),[matchedUnits]);
  const feedbackScope=JSON.stringify([auditTab,reference,section,sectionText,find,pickedRef,page,show,category,excludedCategories,exclusionExceptions,custom,after,sort,wordLayout,wordCursor.word,wordCursor.index,matchWord,multiMode,readBook,readChapter,readFilters,temporaryEpoch]);
  const heldPublications=useMemo(()=>Object.values(pushFeedback).filter(f=>f.scope===feedbackScope&&(f.phase==='pending'||f.phase==='success')),[pushFeedback,feedbackScope]);
  const heldSelectedUnit=heldPublications.find(f=>f.wasSelectedUnit&&(show!=='unmarked'||matchedUnits.some(u=>u.ref===f.unit?.ref)))?.unit;
  const revisitedUnit=revisit?.ref?scopeUnits.find(u=>u.ref===revisit.ref):null;
  const selectedUnit=!ready?null:sectionMode?readCurrent:revisitedUnit||heldSelectedUnit||(filteredRefs&&!singleWordBrowse&&!(wordLayout==='word'&&!readingOrder&&!pickedRef)?selectedAuditUnit(matchedUnits,pickedRef):null);
  const includeReviewedUnit=!!(revisitedUnit&&revisit.includeReviewed);
  const unitNavigationByRef=useMemo(()=>{
    const pending=new Set(matchedUnits.map(u=>u.ref)),navigation=new Map();
    let next;
    for(let i=scopeUnits.length-1;i>=0;i--){
      const unit=scopeUnits[i];
      navigation.set(unit.ref,{index:i,previous:scopeUnits[i-1],next});
      if(pending.has(unit.ref))next=unit;
    }
    return navigation;
  },[scopeUnits,matchedUnits]);
  const unitNeighbours=unit=>unitNavigationByRef.get(unit?.ref)||{index:-1};
  const coordinatedRefs=useMemo(()=>selectedUnit?new Set([selectedUnit.ref]):filteredRefs,[selectedUnit,filteredRefs]);
  const rows=useMemo(()=>{
    const matched=searchRows.filter(w=>{
      // A scoped row must have an eligible occurrence in that exact scope,
      // not merely an unresolved occurrence somewhere else in Scripture.
      if(coordinatedRefs)return w.refs.some(v=>coordinatedRefs.has(v.ref)&&categoryMatch(w,v)&&(includeReviewedUnit||matchesReview(w,v)));
      if(category==='names'||category==='candidates'||category==='ordinary')return w.refs.some(v=>matchesReview(w,v));
      if(readingOrder||show==='all')return true;
      const tally=counts.get(w.word);
      if(show==='later'||show==='attention')return w.refs.some(v=>matchesReview(w,v));
      if(show==='fix')return (tally?.fixes||0)>0;
      if(show==='passed')return tally?.passed===w.count;
      if(show==='partial')return (tally?.passed||0)+(tally?.fixes||0)>0&&(tally?.remaining??w.count)>0;
      return (tally?.remaining??w.count)>0;
    });
    return readingOrder||effectiveSort==='az'?matched:matched.sort((a,b)=>(effectiveSort==='count-desc'?b.count-a.count:a.count-b.count)||a.word.localeCompare(b.word));
  },[searchRows,coordinatedRefs,matchesReview,readingOrder,show,counts,effectiveSort,includeReviewedUnit,category,categoryMatch]);

  const browseRows=useMemo(()=>readingOrder||effectiveSort==='az'?searchRows:[...searchRows].sort((a,b)=>(effectiveSort==='count-desc'?b.count-a.count:a.count-b.count)||a.word.localeCompare(b.word)),[searchRows,readingOrder,effectiveSort]);
  const matchingBrowseRows=useMemo(()=>browseRows.filter(row=>row.refs.some(v=>(!navigationRefs||navigationRefs.has(v.ref))&&matchesReview(row,v))),[browseRows,navigationRefs,matchesReview]);
  const matchingWordPositions=useMemo(()=>new Map(matchingBrowseRows.map((row,index)=>[row.word,index+1])),[matchingBrowseRows]);
  const orderedPage=useMemo(()=>readingOrder?readingAuditPage(rows,orderedUnits,{refs:coordinatedRefs,marks,counts,show:includeReviewedUnit?'all':show,page,pageSize:PAGE_SIZE,keepUnitsTogether:true,reviewReadingOrder,matchOccurrence:categoryMatch}):null,[readingOrder,rows,orderedUnits,coordinatedRefs,marks,counts,show,page,includeReviewedUnit,reviewReadingOrder,categoryMatch]);
  const total=orderedPage?.total??rows.length;
  const pageCount=orderedPage?.pageCount??Math.max(1,Math.ceil(total/PAGE_SIZE));
  const current=orderedPage?.page??Math.min(page,pageCount-1);
  const wordByWord=wordLayout==='word'&&!readingOrder&&!selectedUnit;
  const wordPosition=wordByWord?resolveAuditWordPosition(rows,wordCursor,effectiveSort==='az'):0;
  const revisitedWord=revisit?.word?browseRows.find(w=>w.word===revisit.word):null;
  const currentWord=wordByWord?(revisitedWord||rows[wordPosition]):null;
  const visible=orderedPage?.visible??(wordByWord?(currentWord?[{row:currentWord,key:currentWord.word,index:null}]:[]):rows.slice(current*PAGE_SIZE,(current+1)*PAGE_SIZE).map(row=>({row,key:row.word,index:null})));
  if(!wordByWord&&!orderedPage&&revisitedWord&&!visible.some(c=>c.row.word===revisitedWord.word))visible.unshift({row:revisitedWord,key:revisitedWord.word,index:null});
  const scopedIndices=row=>row.refs.map((v,i)=>(!sharedRefs||sharedRefs.has(v.ref))&&categoryMatch(row,v)?i:-1).filter(i=>i>=0);

  const eligibleIndexCache=new Map();
  const filteredWordIndexCache=new Map();
  const filteredWordIndices=row=>{
    if(!filteredWordIndexCache.has(row.word))filteredWordIndexCache.set(row.word,searchRowSet.has(row.word)?row.refs.map((v,i)=>(!navigationRefs||navigationRefs.has(v.ref))&&matchesReview(row,v)?i:-1).filter(i=>i>=0):[]);
    return filteredWordIndexCache.get(row.word);
  };
  const wordPositionInFilter=(row,index)=>auditFilteredPosition(row.refs,index,scopedIndices(row),filteredWordIndices(row));
  const eligibleIndices=row=>{
    if(!eligibleIndexCache.has(row.word))eligibleIndexCache.set(row.word,row.refs.map((v,i)=>(!coordinatedRefs||coordinatedRefs.has(v.ref))&&categoryMatch(row,v)&&(includeReviewedUnit||matchesReview(row,v))?i:-1).filter(i=>i>=0));
    return eligibleIndexCache.get(row.word);
  };
  const resolveIndex=(row,forced)=>{
    if(forced!==null&&forced!==undefined)return forced;
    if(revisit?.word===row.word&&row.refs[revisit.index])return revisit.index;
    const eligible=eligibleIndices(row);
    const remembered=Math.min(refIndex[row.word]??(eligible[0]??0),row.refs.length-1);
    return eligible.includes(remembered)?remembered:eligible.find(i=>i>=remembered)??eligible[0]??remembered;
  };
  const readTargetWords=useMemo(()=>new Set(readRows.map(row=>row.word)),[readRows]);
  const scopeEditors=sectionMode&&readCurrent&&(category!=='all'||readTerms.length>0||['later','attention'].includes(readFilters.status));
  const readCards=scopeEditors?unitReviewCandidates(wordIndex,readCurrent).filter(c=>{
    if(!readTargetWords.has(c.row.word)||!categoryMatch(c.row,c.row.refs[c.index]))return false;
    const v=c.row.refs[c.index],result=verseMark(marks[c.row.word],v.ref,v.occurrence)?.result;
    if(readFilters.status==='attention')return !!verseMark(marks[c.row.word],v.ref,v.occurrence)?.later||(result!=='pass'&&result!=='fix');
    if(readFilters.status==='unmarked'||readFilters.status==='partial')return result!=='pass'&&result!=='fix';
    if(readFilters.status==='later')return !!verseMark(marks[c.row.word],v.ref,v.occurrence)?.later;
    if(readFilters.status==='fix')return result==='fix';
    return true;
  }):[];
  const baseCards=!ready?[]:sectionMode?readCards:visible.map(item=>({...item,index:resolveIndex(item.row,item.index)}));
  // The review-gated queue is occurrence-specific. Keep its active card
  // visible even when passing the previous verse changes the result filter.
  if(ready&&!selectedUnit&&player.queue?.active&&active?.auditWord){
    const row=words.find(w=>w.word===active.auditWord);
    const index=row?.refs.findIndex(v=>v.ref===active.ref&&v.occurrence===active.occurrence)??-1;
    if(index>=0){
      const card=baseCards.find(c=>c.row.word===row.word&&c.row.refs[c.index]?.ref===active.ref&&c.row.refs[c.index]?.occurrence===active.occurrence);
      if(!card){
        const ordinary=!readingOrder&&baseCards.find(c=>c.row.word===row.word);
        if(ordinary)ordinary.index=index;
        else baseCards.unshift({row,index,key:readingOrder?active.ref+'|'+row.word+'#'+active.occurrence:row.word});
      }
    }
  }
  const presentKeys=new Set(baseCards.map(c=>c.row.word+'|'+occurrenceKey(c.row.refs[c.index])));
  const groupByRef=!selectedUnit&&(hasUnitSearch||readingOrder);
  const scopeKey=(unit,key)=>groupByRef?'unit|'+unit.ref:key+'|'+unit.ref;
  const temporaryCards=(scope)=>{
    const out=[];
    for(const card of temporary[scope]||[]){
      if(presentKeys.has(card.key))continue;
      presentKeys.add(card.key);
      out.push({...card,key:'temporary|'+scope+'|'+card.key,extra:true,temporaryScope:scope,temporaryKey:card.key});
    }
    return out;
  };
  const rawRenderCards=selectedUnit?[...baseCards,...temporaryCards(scopeKey(selectedUnit,'shared'))]:baseCards.flatMap(card=>[card,...temporaryCards(scopeKey(card.row.refs[card.index],card.key))]);
  if(ready&&!selectedUnit&&player.state.row?.ref){
    for(const scope of Object.keys(temporary))if(scope.endsWith('|'+player.state.row.ref)&&!baseCards.some(c=>scope===scopeKey(c.row.refs[c.index],c.key)))rawRenderCards.push(...temporaryCards(scope));
  }
  const heldRenderCards=!ready?[]:sectionMode?rawRenderCards.filter(c=>c.row.refs[c.index]?.ref===readCurrent?.ref):retainPushCards(rawRenderCards,pushFeedback,feedbackScope);
  // One final gate for queued, added and publication-confirmation cards: under
  // Not reviewed none may show a reviewed occurrence, unless the reviewer went
  // back to that one with Previous.
  const pendingOnly=(sectionMode?readFilters.status:show)==='unmarked';
  const revisiting=c=>sectionMode?readRevisit:!!revisit&&((revisit.includeReviewed&&revisit.ref===c.row.refs[c.index]?.ref)||(revisit.word===c.row.word&&revisit.index===c.index));
  const allRenderCards=pendingOnly?heldRenderCards.filter(c=>isPendingOccurrence(marks,c.row,c.index)||revisiting(c)):heldRenderCards;
  // Keep the active gated recording or a freshly pushed confirmation visible
  // rather than displaying two different inventory words at once.
  const heldWordCard=wordByWord?(allRenderCards.find(c=>!c.extra&&player.queue?.active&&c.row.word===active?.auditWord)||allRenderCards.find(c=>!c.extra&&c.retainedPush)):null;
  const renderCards=heldWordCard?allRenderCards.filter(c=>c.row.word===heldWordCard.row.word||(c.extra&&c.temporaryScope===scopeKey(heldWordCard.row.refs[heldWordCard.index],heldWordCard.key))):allRenderCards;
  const reviewGroups=ready?groupReviewCards(renderCards,selectedUnit,groupByRef):[];
  // Derive from visible cards, not playback/selection. Stable ref signature
  // avoids re-planning all visible verses on every audio time update.
  const visibleApprovalRefs=reviewGroups.map(group=>group.unit.ref).join('|');
  const approvalUnitIndex=useMemo(()=>new Map(units.map(unit=>[unit.ref,unit])),[units]);
  // The primary approval must never resolve a later-review flag, even in
  // the Marked for later view. Resolving flags requires its own explicit action.
  const laterReviewView=sectionMode?['later','attention'].includes(readFilters.status):['later','attention'].includes(show);
  const approvalPlans=useMemo(()=>ready?planVisibleUnitApprovals(wordIndex,approvalUnitIndex,visibleApprovalRefs?visibleApprovalRefs.split('|'):[],marks):new Map(),[ready,wordIndex,approvalUnitIndex,visibleApprovalRefs,marks]);
  const flaggedApprovalPlans=useMemo(()=>ready&&laterReviewView?planVisibleUnitApprovals(wordIndex,approvalUnitIndex,visibleApprovalRefs?visibleApprovalRefs.split('|'):[],marks,'flagged-only'):new Map(),[ready,laterReviewView,wordIndex,approvalUnitIndex,visibleApprovalRefs,marks]);

  useEffect(()=>{
    if(!wordReplay.state)return;
    const [word,occurrence,revision]=wordReplay.state.key.split('|');
    const ref=occurrence?.split('#')[0];
    // Automatic review editors also use the saved word replay. Keep it only
    // while its verse/revision is visible, even if it is outside the filter.
    if(!wordIndex.has(word)||!reviewGroups.some(g=>g.unit.ref===ref)||revision!==(audioRevisions[ref]||''))wordReplay.stop();
  },[wordReplay.state,reviewGroups,wordIndex,audioRevisions,wordReplay.stop]);
  // Starting full-verse playback also stops an isolated-word replay.
  useEffect(()=>{
    const audio=player.audioRef.current;
    if(!audio)return;
    const stop=()=>wordReplay.stop();
    audio.addEventListener('play',stop);
    return ()=>audio.removeEventListener('play',stop);
  },[active?.ref,player.state.phase,player.state.trial,wordReplay.stop]);
  const existingReviewKeys=ref=>new Set(renderCards.filter(c=>c.row.refs[c.index]?.ref===ref).map(c=>c.row.word+'|'+occurrenceKey(c.row.refs[c.index])));
  const playingGroup=selectedUnit?reviewGroups[0]:reviewGroups.find(g=>g.unit.ref===active?.ref&&g.cards.some(c=>c.row.word===active.auditWord))||reviewGroups.find(g=>g.unit.ref===active?.ref);
  const playerReviewUnit=playingGroup?.unit;
  const browseReference=singleWordBrowse?(playingGroup?.unit||reviewGroups.find(g=>g.key===ipaFocus)?.unit||reviewGroups[0]?.unit):null;
  const playbackTakeFor=group=>{
    if(active?.ref!==group.unit.ref)return null;
    if(player.state.trial)return playingGroup?.key===group.key?{trial:true,url:player.state.trialUrl,timing:player.state.timing}:null;
    return {trial:false,url:player.state.recording?.url,recordingRef:player.state.recording?.ref,timing:player.state.timing};
  };
  const ipaEntries=reviewGroups.map(group=>({...auditIpaJob(group.unit,audioRevisions[group.unit.ref],playbackTakeFor(group)),groupKey:group.key}));
  const ipaJobsByGroup=new Map(ipaEntries.map(job=>[job.groupKey,job]));
  const ipaJobs=orderAuditIpaJobs(ipaEntries,active?.ref?playingGroup?.key:ipaFocus||reviewGroups[0]?.key);
  const ipaQueue=useAutomaticVerseIpa({jobs:ipaJobs,enabled:ready&&autoAudioIpa&&(auditTab==='review'||sectionMode),busy:detecting,setBusy:setDetecting});
  // Fetch the active saved take's verified override metadata even if
  // automatic acoustic analysis is disabled or its model is still loading.
  useEffect(()=>{
    if(!ready||(!sectionMode&&auditTab!=='review')||player.state.trial||!player.state.recording?.url||!active?.ref)return;
    const controller=new AbortController(),recording=player.state.recording,unit=active;
    loadSavedOverrideEvidence(unit,recording,controller.signal).then(evidence=>{
      if(!controller.signal.aborted)setActiveOverrideEvidence({ref:unit.ref,url:recording.url,evidence});
    }).catch(()=>{});
    return ()=>controller.abort();
  },[ready,auditTab,active?.ref,player.state.trial,player.state.recording?.url,audioRevisions[active?.ref]]);


  // A publication can clear the recording a gated queue is waiting on from
  // Not reviewed: move the queue on rather than ending it.
  useEffect(()=>{
    if(!active?.ref||playingGroup)return;
    if(ready&&pendingOnly&&player.queue?.active&&player.queue.awaitingReview)player.finishReview();
    else player.stop();
  },[active?.ref,playingGroup?.key,player.stop]);
  const playerReviewCandidates=useMemo(()=>unitReviewCandidates(wordIndex,playerReviewUnit),[wordIndex,playerReviewUnit?.ref,playerReviewUnit?.text]);
  const pendingEdits=(unit,preferred=null)=>combinedUnitEdits(unit,drafts,respells,draftModesByRef.get(unit.ref)||{},preferred);
  const pendingCorrections=(unit,preferred=null)=>pendingEdits(unit,preferred).corrections;
  const timingDirty=(unit,trial=regenerated[unit.ref])=>!!trial?.url&&timingDrafts[unit.ref]===trial.url;
  const setTimingDirty=(ref,url,dirty)=>setTimingDrafts(old=>{const next={...old};if(dirty)next[ref]=url;else if(next[ref]===url)delete next[ref];return next;});
  const chooseMode=(key,mode)=>setReadingModes(old=>({...old,[key]:mode}));
  const clearEntered=keys=>{setReadingModes(old=>Object.fromEntries(Object.entries(old).filter(([k])=>!keys.includes(k))));setDrafts(old=>Object.fromEntries(Object.entries(old).filter(([k])=>!keys.includes(k))));setRespells(old=>Object.fromEntries(Object.entries(old).filter(([k])=>!keys.includes(k))));};
  const dismissPush=key=>setPushFeedback(old=>{const next={...old};delete next[key];return next;});
  const addTemporary=(scope,card)=>setTemporary(old=>({...old,[scope]:[...(old[scope]||[]).filter(x=>x.key!==card.key),card]}));
  const removeTemporary=(scope,key)=>setTemporary(old=>({...old,[scope]:(old[scope]||[]).filter(x=>x.key!==key)}));
  const addReviewWord=(group,card)=>{
    if(!group||card.row.refs[card.index]?.ref!==group.unit.ref||existingReviewKeys(group.unit.ref).has(card.key))return;
    if((sectionMode?readFilters.status:show)==='unmarked'&&!isPendingOccurrence(marks,card.row,card.index)){
      setStatus(card.row.word+' is already reviewed here. Choose All words to reopen it.');
      return;
    }
    if(sectionMode){player.audioRef.current?.pause();setFlagged(old=>new Set([...old,group.unit.ref]));}
    addTemporary(group.key,card);
  };

  const matchingVerses=row=>matchingAuditVerses(row.refs,coordinatedRefs,v=>matchesReview(row,v));
  const navigateVerse = (row, index, backward=false,playOnNavigate=true,afterReview=false) => {
    wordReplay.stop();
    if (!row.refs[index]||(!backward&&show==='unmarked'&&!filteredWordIndices(row).includes(index))) return;
    requestFocus({ref:row.refs[index].ref,word:row.word,kind:'header'});
    if(changedVerse(row.refs[resolveIndex(row,null)]?.ref,row.refs[index].ref))closeTemporaryReview();
    setPushFeedback(old=>Object.fromEntries(Object.entries(old).filter(([,f])=>f.card?.row.word!==row.word)));
    setRefIndex(prev => ({ ...prev, [row.word]: index }));
    setRevisit(afterReview||eligibleIndices(row).includes(index)?null:{word:row.word,index});
    if(!playOnNavigate||backward&&player.queue?.active){player.stop();return;}
    if (active?.auditWord === row.word && !player.state.trial) {
      if(active.ref===row.refs[index].ref)return;
      if (player.queue?.active) {const queue=matchingVerses(row);player.playAll(queue,Math.max(0,queue.findIndex(v=>v.ref===row.refs[index].ref)));}
      else player.play(row.refs[index]);
    } else if (sectionMode||active?.auditWord === row.word) player.stop();
  };

  const mark = (row, verse, result, ipa = '', silent = false,advance=false) => {
    if(rejectPendingEdit(verse.ref))return false;
    const preserveFix=result==='pass'&&verseMark(marks[row.word],verse.ref,verse.occurrence)?.result==='fix';
    if(!preserveFix&&!record(row.word,'occurrence',{verse:{ref:verse.ref,book:verse.book,chapter:verse.chapter,verse:verse.verse,occurrence:verse.occurrence,occurrenceCount:verse.occurrenceCount},result,ipa}))return false;
    if(!silent)setStatus(preserveFix?'Reviewed '+occurrenceLabel(verse)+'; saved fix retained.':result === 'fix' ? 'Marked Fix for ' + occurrenceLabel(verse) : result === 'pass' ? 'Passed only ' + occurrenceLabel(verse) : 'Cleared ' + occurrenceLabel(verse));
    if(result==='pass'&&!silent){
      const nextMarks=preserveFix?marks:applyReviewEvent(marks,{word:row.word,action:'occurrence',verse,result,ipa});
      advanceAfterReview(verse,row,verse,false,advance,nextMarks);
    }
    return true;
  };

  const passWordInVerse=(row,verse)=>{
    if(rejectPendingEdit(verse.ref))return;
    if(pendingEdits(verse).rows.length||timingDirty(verse)||regenerated[verse.ref]){setStatus('Finish the combined edits before approving this recording.');return;}
    if(!record(row.word,'versePass',{verse:{ref:verse.ref,book:verse.book,chapter:verse.chapter,verse:verse.verse}}))return;
    setStatus('Passed all occurrences of '+row.word+' in '+displayRef(verse)+'; saved fixes retained.');
    advanceAfterReview(verse,row,verse,true,true,applyReviewEvent(marks,{word:row.word,action:'versePass',verse}));
  };
  const toggleReviewLater=(row,verse)=>{
    if(rejectPendingEdit(verse.ref))return;
    if(!ready||applying||regenActive)return;
    const later=!verseMark(marks[row.word],verse.ref,verse.occurrence)?.later;
    if(!record(row.word,'later',{verse:{ref:verse.ref,label:verse.label,book:verse.book,chapter:verse.chapter,verse:verse.verse,occurrence:verse.occurrence,occurrenceCount:verse.occurrenceCount},later}))return;
    setStatus(later?'Marked '+row.word+' in '+occurrenceLabel(verse)+' for later review. Use Show → Marked for later to return.':'Removed the later-review flag for '+row.word+' in '+occurrenceLabel(verse)+'.');
  };
  const toggleUnitLater=(unit,total)=>{
    if(rejectPendingEdit(unit.ref))return;
    if(!ready||applying||regenActive)return;
    const later=(bookProgress.laterByUnit.get(unit.ref)||0)<total;
    const events=planUnitLater(wordIndex,unit,marks,later);
    if(!events){setStatus('Inventory mismatch; no later-review flags saved.');return;}
    if(recordBatch(events))setStatus(later?'Marked the whole '+displayRef(unit)+' for later review. Saved audio retained.':'Removed all later-review flags in '+displayRef(unit)+'. Prior decisions retained.');
  };
  const reopenReview=(unit,candidateKey=null)=>{
    if(rejectPendingEdit(unit.ref))return;
    if(!ready||applying||regenActive)return;
    const plan=planUnitReopen(wordIndex,unit,marks,candidateKey);
    if(!plan){setStatus('Inventory mismatch; no reviews reopened.');return;}
    if(!plan.events.length)return;
    if(!candidateKey&&!window.confirm('Reopen '+plan.events.length+' reviewed word occurrences in '+displayRef(unit)+'? Saved audio and pronunciation changes are retained.'))return;
    if(recordBatch(plan.events))setStatus('Reopened '+plan.events.length+' word '+(plan.events.length===1?'occurrence':'occurrences')+' in '+displayRef(unit)+' for review. Saved audio retained.');
  };
  const approveAll = row => {
    if(hastRunning.current&&row.refs.some(v=>batchPendingRef.current.has(v.ref))){setStatus('Bible-wide approval is unavailable while matching recordings are awaiting batch regeneration.');return;}
    if(!record(row.word,'all',{}))return;
    setStatus('Passed all verses for ' + row.word + '; existing contextual Fix marks are retained.');
    if(sectionMode){player.stop();return;}
    const verse=row.refs[resolveIndex(row,null)];
    if(verse)advanceAfterReview(verse,row,verse,true,true,applyReviewEvent(marks,{word:row.word,action:'all'}));
  };

  const releaseTrialUrls=trials=>{
    for(const trial of trials){
      if(!trial?.url||player.state.trialUrl===trial.url)continue;
      URL.revokeObjectURL(trial.url);retainedTrialUrls.current.delete(trial.url);
    }
  };
  const clearRetainedTrials=ref=>{
    releaseTrialUrls(forgetTrialVariants(trialVariants.current,ref));
    regenCache.current.delete(ref);
    setRegenerated(old=>{const next={...old};delete next[ref];return next;});
  };
  const retainTrial=(ref,trial)=>{
    if(trial?.url)retainedTrialUrls.current.add(trial.url);
    if(!regenCache.current.has(ref)&&regenCache.current.size>=10){
      const evicted=regenCache.current.keys().next().value;
      setTimingDirty(evicted,regenCache.current.get(evicted)?.url,false);
      clearRetainedTrials(evicted);
    }
    releaseTrialUrls(rememberTrialVariant(trialVariants.current,ref,trial));
    regenCache.current.set(ref,trial);
    setRegenerated(old=>({...old,[ref]:trial}));
    return trial;
  };

  // A full-unit regeneration is a new listening trial, not a review decision.
  // The backend reuses the previous audit override map and signs the exact
  // audio and timings. The published take is never auto-approved here.
  const regenerateUnit=(unit,corrections=null)=>{
    if(unit&&rejectPendingEdit(unit.ref))return;
    if(!unit||applying||regenInFlight.current)return;
    if(corrections===null){const edits=pendingEdits(unit);if(edits.blocked){setStatus('Complete or discard every pending pronunciation edit before generating.');return;}corrections=edits.corrections;}
    if(timingDirty(unit)){setStatus('Save or discard the unsaved manual timestamps in Combined edits before replacing the trial.');return;}
    const ref=unit.ref,request=combinedRequest(corrections),requestKey=JSON.stringify(request),retained=retainedTrialVariant(trialVariants.current,ref,requestKey),cached=retained&&!!retained.independent===independentPreview?retained:null;
    // Stop/navigation only stops playback; it cannot cancel the Azure request.
    // Keep one request in flight until it settles, even if the player is closed.
    regenInFlight.current=ref;setRegenActive(ref);
    return player.playTrial(unit,async setStage=>{
      const update=(phase,message)=>setRegenFeedback(old=>({...old,[ref]:{phase,message}}));
      const validate=(response,previous)=>{
        const data=response.data??response;
        if(!data.audio||(corrections.length?data.corrections?.length!==corrections.length:data.regenerate!==true)||(!data.token&&!data.pendingToken))throw new Error(data.error||'No regenerated recording returned.');
        if(previous&&previous.audio!==data.audio)throw new Error('Timestamp service returned different audio.');
        const mismatch=!!data.token&&!buildWordClock(printedText(unit.text),data.timing);
        const retryToken=data.pendingToken||(mismatch?previous?.pendingToken:undefined);
        return {independent:independentPreview,url:previous?.url||trialUrl(data.audio),audio:data.audio,token:mismatch?undefined:data.token,pendingToken:retryToken,alignmentToken:data.alignmentToken||data.pendingToken||previous?.alignmentToken||previous?.pendingToken,parent:data.parent,timing:data.timing,timingError:mismatch?'The recognised words do not match the printed text reliably. '+(retryToken?'Audio retained. Try Align to printed text or Adjust timestamps manually below.':'Generate a new trial to obtain valid timestamps.'):data.timingError,request,requestKey,corrections:data.corrections||[]};
      };
      const save=trial=>retainTrial(ref,trial);
      try{
        let trial=await prepareAuditTrial({invoke:payload=>invokeTrial(payload),request:{ref,text:unit.text,...request},cached,validate,save,schedule:independentPreview?work=>work():manualSchedule,onStage:message=>{update('pending',message);setStage(message);}});
        if(!trial.token&&(trial.alignmentToken||trial.pendingToken)&&!/repeated phrase|latest saved changes|temporarily limiting|429/i.test(trial.timingError||'')){
          const message='Automatically aligning retained audio to printed text…';
          update('pending',message);setStage(message);
          try{
            const token=trial.alignmentToken||trial.pendingToken;
            const wav=await referenceWavForTrial(trial.audio);
            const response=await (trial.independent?work=>work():manualSchedule)(()=>invokeTrial({...trial.request,action:'align-reference',ref,text:unit.text,audio:trial.audio,token,parent:trial.parent,timing:trial.timing,wav},!!trial.independent));
            const data=response.data??response;
            if(data.error||data.audio!==trial.audio||data.parent!==trial.parent)throw Error(data.error||'Alignment returned a different trial.');
            const valid=!!data.token&&!!buildWordClock(printedText(unit.text),data.timing);
            trial=save({...trial,token:valid?data.token:undefined,pendingToken:valid?undefined:trial.pendingToken,alignmentToken:data.alignmentToken||token,timing:valid?data.timing:trial.timing,referenceSuggestions:data.referenceSuggestions||[],timingError:valid?'':data.timingError||'Automatic reference alignment needs manual review.'});
          }catch(error){
            trial=save({...trial,timingError:(error.response?.data?.error||error.message||'Automatic alignment failed')+' Audio retained; adjust timestamps manually or retry alignment.'});
          }
        }
        update(trial.token?'success':'error',trial.token?(corrections.length?'Combined take ready: '+corrections.length+' corrections. Listen before pushing.':'Regenerated take ready. Listen and compare before pushing.'):(trial.timingError||'Audio ready; retry timestamps before pushing.'));
        return trial;
      }catch(e){
        update('error',e.response?.data?.error||e.message||'Regeneration failed.');
        throw e;
      }finally{regenInFlight.current=null;setRegenActive('');}
    });
  };
  const autoGeneratedRefs=useRef(new Set());
  const autoUnit=selectedUnit;
  useEffect(()=>{
    if(!ready||!autoUnit?.ref||applying||regenActive||regenInFlight.current||player.queue?.active)return;
    const ref=autoUnit.ref;
    if(autoGeneratedRefs.current.has(ref)||regenCache.current.has(ref)||regenerated[ref]||batchLocked(ref))return;
    if(unitReviewProgress(autoUnit,marks).remaining===0)return;
    const edits=pendingEdits(autoUnit);
    if(edits.blocked||edits.corrections.length||timingDirty(autoUnit))return;
    autoGeneratedRefs.current.add(ref);
    regenerateUnit(autoUnit,[]);
  },[ready,autoUnit?.ref,applying,regenActive,marks,regenerated,player.queue?.active]);
  const replayTrial=(unit,trial=regenerated[unit.ref])=>{
    if(!trial?.url||regenInFlight.current||applying)return;
    if(timingDirty(unit)&&regenCache.current.get(unit.ref)?.url!==trial.url){
      setStatus('Save or discard the unsaved manual timestamps before switching trials.');return;
    }
    wordReplay.stop();
    // Select the exact retained trial for its own timing and preview. Drafts
    // do not change, so the existing exact-match publish gate still applies.
    if(regenCache.current.get(unit.ref)?.url!==trial.url){
      retainTrial(unit.ref,trial);
      setRegenFeedback(old=>({...old,[unit.ref]:{phase:trial.token?'success':'error',message:trial.token?'Retained trial ready. Compare before pushing.':trial.timingError||'Retained audio ready; check timestamps before pushing.'}}));
    }
    requestFocus({ref:unit.ref,kind:'play'});
    return player.playTrial(unit,async()=>trial);
  };
  const tryUnit=(unit,corrections)=>{
    if(unit&&rejectPendingEdit(unit.ref))return;
    if(!unit||applying||regenInFlight.current)return;
    return replayOrGenerateAuditTrial({
      cached:retainedTrialVariant(trialVariants.current,unit.ref,JSON.stringify(combinedRequest(corrections))),requestKey:JSON.stringify(combinedRequest(corrections)),
      replay:trial=>replayTrial(unit,trial),generate:()=>regenerateUnit(unit,corrections)
    });
  };
  const alignRetainedTrial=async (unit,method,manualWords,manualDuration)=>{
    if(rejectPendingEdit(unit.ref))return;
    const ref=unit.ref,trial=regenCache.current.get(ref);
    if(!trial?.audio||applying||regenInFlight.current||!matchesCombinedTrial(trial,pendingEdits(unit)))return;
    if(method==='reference'&&timingDirty(unit))return;
    const token=trial.alignmentToken||trial.pendingToken||trial.token;
    if(!token)return;
    const update=(phase,message)=>setRegenFeedback(old=>({...old,[ref]:{phase,message}}));
    setApplying('timing|'+ref);
    update('pending',method==='reference'?'Aligning retained audio to printed text…':'Validating your checked timestamps…');
    try{
      const fields=method==='reference'?{wav:await referenceWavForTrial(trial.audio)}:{manualWords,manualDuration,confirmed:true};
      const response=await (trial.independent?work=>work():manualSchedule)(()=>invokeTrial({...trial.request,action:'align-'+method,ref,text:unit.text,audio:trial.audio,token,parent:trial.parent,timing:trial.timing,...fields},!!trial.independent));
      const data=response.data??response;
      if(data.error)throw new Error(data.error);
      if(data.audio!==trial.audio||data.parent!==trial.parent)throw new Error('Alignment returned a different trial.');
      if(regenCache.current.get(ref)?.url!==trial.url)return;
      if(!data.token||!buildWordClock(printedText(unit.text),data.timing)){
        const retained={...trial,alignmentToken:data.alignmentToken||token,referenceSuggestions:data.referenceSuggestions||[],timingError:data.timingError||'Reference alignment needs manual review.'};
        retainTrial(ref,retained);update('error',retained.timingError);return;
      }
      const aligned={...trial,token:data.token,alignmentToken:data.alignmentToken||token,pendingToken:undefined,timing:data.timing,referenceSuggestions:undefined,timingError:''};
      retainTrial(ref,aligned);
      setTimingDirty(ref,trial.url,false);
      player.acceptTrialTiming(ref,trial.url,data.timing);
      update('success',method==='manual'?'Manually checked timestamps ready. Review the recording, then Push to reader.':'Reference-aligned timestamps ready. Listen and check the highlighting, then Push to reader.');
    }catch(error){update('error',error.response?.data?.error||error.message||'Alignment failed; the MP3 is retained.');}
    finally{setApplying('');}
  };
  const pushRegenerated=async (unit,rowKey,advanceBulk=false)=>{
    if(rejectPendingEdit(unit.ref))return;
    const ref=unit.ref,trial=regenerated[ref];
    if(!trial?.token||applying||regenInFlight.current||timingDirty(unit,trial)||!matchesCombinedTrial(trial,pendingEdits(unit)))return;
    const position=renderCards.findIndex(c=>c.key===rowKey),card=renderCards[position];
    const wasSelectedUnit=selectedUnit?.ref===ref;
    const update=(phase,message)=>{
      setRegenFeedback(old=>({...old,[ref]:{phase,message}}));
      if(card)setPushFeedback(old=>({...old,['combined|'+ref]:{scope:feedbackScope,position,card,unit,wasSelectedUnit,method:'combined',phase,message}}));
    };
    if(!trial.timing||!buildWordClock(printedText(unit.text),trial.timing)){update('error','Word timestamps could not be matched reliably. Align to printed text or adjust timestamps manually before pushing.');return;}
    setApplying('regenerate|'+ref);update('pending','Pushing regenerated recording and word timestamps…');
    try{
      const publishPayload={action:'apply',...trial.request,ref,text:unit.text,audio:trial.audio,timing:trial.timing,token:trial.token,parent:trial.parent};
      const response=trial.independent
        ?await invokeTrial(publishPayload,true)
        :await manualSchedule(()=>base44.functions.invoke('testPronunciation',publishPayload));
      const data=response.data??response;
      if(!data.url||data.ref!==ref)throw new Error(data.error||'Recording was not published.');
      rememberAuditRecording(ref,data.url);invalidateSavedAuditRecording(ref);setAudioRevisions(old=>({...old,[ref]:data.url}));
      player.acceptPublished(ref,trial.url,{url:data.url,ref:data.recordingRef||null},trial.timing);
      if(data.metadataAvailable===true)setPushedOverrideEvidence(old=>({...old,[ref]:{url:data.url,evidence:{overrides:data.overrides||{},metadataAvailable:true,voice:data.voice||null,createdAt:data.createdAt||null,timingVersion:data.timingVersion??null}}}));
      // A plain regeneration changes no review decisions. A combined take
      // records the precise normalized readings only after the audio is saved.
      const decisions=trial.corrections.map(c=>({word:c.word,action:'occurrence',payload:{verse:{ref,book:unit.book,chapter:unit.chapter,verse:unit.verse,occurrence:c.occurrence},result:'fix',ipa:c.reading}}));
      const marked=!decisions.length||recordBatch(decisions);
      if(sectionMode&&marked){setFlagged(old=>{const next=new Set(old);next.delete(ref);return next;});setHeard(old=>{const next=new Set(old);next.delete(ref);return next;});}
      setTimingDirty(ref,trial.url,false);
      clearEntered(trial.corrections.map(c=>c.word+'|'+ref+'#'+c.occurrence));
      clearRetainedTrials(ref);
      const message=trial.corrections.length?'Pushed to reader. '+trial.corrections.length+' corrections and checked timestamps saved together.'+(marked?'':' Audit marks could not be queued; retry sync.'):'Pushed to reader. Regenerated Dragon HD recording and checked word timestamps saved; prior overrides retained.';
      update('success',message);setStatus(message);
      if(advanceBulk&&marked&&bulkReading){
        const nextMarks=decisions.reduce((state,event)=>applyReviewEvent(state,{word:event.word,action:event.action,...event.payload}),marks);
        const next=bulkReadingPlan(wordIndex.get(bulkReading.word),nextMarks,bulkReading);
        if(next?.remaining.length)openBulkTarget(next,next.remaining[0]);
        else setStatus(message+' Bible-wide reading batch complete.');
      }
    }catch(e){
      if(e.response?.status===409){clearRetainedTrials(ref);}
      update('error',e.response?.data?.error||e.message||'Could not push regenerated recording. The trial is retained for retry.');
    }finally{setApplying('');}
  };
  const regenerateControls=(unit,rowKey,group)=>{
    if(batchLocked(unit.ref))return <p role="status" className="audit-trial-controls text-sm text-muted-foreground">Awaiting hast batch regeneration. You can listen to the saved verse; pronunciation and timing edits unlock after the new recording is pushed.</p>;
    const trial=regenerated[unit.ref],feedback=regenFeedback[unit.ref],edits=pendingEdits(unit),pending=edits.corrections;
    const matchesTrial=matchesCombinedTrial(trial,edits);
    const alternateTrial=!edits.blocked&&!matchesTrial?retainedTrialVariant(trialVariants.current,unit.ref,JSON.stringify(combinedRequest(pending))):null;
    const dirty=timingDirty(unit,trial),busy=!!applying||!!regenActive;
    const noun=unit.verse>0?'verse':'section';
    const readingLabel=entry=>entry.mode==='original'?'Original spelling':entry.mode==='ipa'?entry.item.ipa:entry.mode==='direct'?entry.item.directRespell:entry.item.respell;
    return <div className="audit-trial-controls">
      <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold text-sm">Combined {noun} edits</h4><span className="audit-count-chip">{edits.rows.length} pronunciation {edits.rows.length===1?'edit':'edits'}{dirty?' · unsaved timestamps':''}</span></div>
      {edits.rows.length>0?<div className="rounded-md border border-border divide-y divide-border bg-background/60">
        {edits.rows.map(entry=><div key={entry.key} className="flex flex-wrap items-center gap-2 p-2 text-xs">
          <span className="font-semibold">{entry.word} #{entry.occurrence}</span><span className="text-muted-foreground">{entry.mode==='ipa'?'IPA':entry.mode==='direct'?'Respell':entry.mode==='convert'?'Respell → IPA':'Original'}</span>
          <span className="break-all flex-1">{readingLabel(entry)||'Not entered'}</span>
          {!entry.valid&&<span className="text-destructive">Incomplete or invalid</span>}
          <button type="button" className={button} disabled={busy} onClick={()=>{const candidate=unitReviewCandidates(wordIndex,unit).find(c=>c.key===entry.key);if(candidate){addReviewWord(group,candidate);requestFocus({key:group.key,ref:unit.ref,word:entry.word,occurrence:entry.occurrence,kind:'word'});}}}>Edit</button>
          <button type="button" className={button} disabled={busy} onClick={()=>clearEntered([entry.key])}>Discard</button>
        </div>)}
      </div>:<p className="text-xs text-muted-foreground">No pronunciation edits. Regenerate only if you need a new recording.</p>}
      {edits.blocked&&<p role="alert" className="text-xs text-destructive">{edits.issues.length?'Complete or discard invalid edits before trying or pushing.':'A single trial supports up to 40 corrections.'}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={tryButton} disabled={!ready||busy||edits.blocked||dirty} onClick={()=>alternateTrial?replayTrial(unit,alternateTrial):regenerateUnit(unit)}><RefreshCw className="h-3.5 w-3.5"/>{alternateTrial?'Replay retained combined trial':trial?.pendingToken&&matchesTrial?'Retry automatic timestamps (Azure)':matchesTrial&&trial?.url?'Generate new combined trial':pending.length?'Try all '+pending.length+' '+(pending.length===1?'edit':'edits')+' together':'Regenerate '+noun}</button>
        {matchesTrial&&trial?.url&&<button type="button" className={playButton} disabled={busy} onClick={()=>replayTrial(unit,trial)}><Play className="h-3.5 w-3.5"/>Replay combined trial</button>}
      </div>
      {matchesTrial&&trial?.audio&&(trial.alignmentToken||trial.pendingToken||trial.token)&&<AuditTimingEditor key={trial.url+'|'+(trial.token||'pending')} unit={unit} trial={trial} busy={busy} dirty={dirty} onDirty={value=>setTimingDirty(unit.ref,trial.url,value)} onPause={()=>player.audioRef.current?.pause()} onReplay={()=>replayTrial(unit,trial)} onReference={()=>alignRetainedTrial(unit,'reference')} onSave={(words,duration)=>alignRetainedTrial(unit,'manual',words,duration)}/>}
      {trial&&!matchesTrial&&<p className="text-xs text-destructive">Pronunciation edits changed. Try all edits together before aligning or pushing.</p>}
      {trial&&!matchesTrial&&dirty&&<button type="button" className={button} disabled={busy} onClick={()=>setTimingDirty(unit.ref,trial.url,false)}>Discard old trial’s unsaved manual timestamps</button>}
      {matchesTrial&&trial&&<p className="text-xs text-muted-foreground">{trial.token?(trial.timing?.alignment_source==='manual_review'?'Manually checked timestamps':trial.timing?.alignment_source==='azure_reference'?'Reference-aligned timestamps':'Measured timestamps')+' ready · '+trial.corrections.length+' correction'+(trial.corrections.length===1?'':'s')+' in this take.':'Trial audio retained; timestamps still need checking.'}{dirty?' Save or discard your manual timestamp changes before pushing.':''}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={pushButton} title="Save all pronunciation edits, the exact combined audio and checked timestamps together" disabled={!ready||!trial?.token||busy||!matchesTrial||dirty} onClick={()=>pushRegenerated(unit,rowKey)}><Upload className="h-3.5 w-3.5"/>{applying==='regenerate|'+unit.ref?'Pushing…':'Push combined recording to reader'}</button>
        {bulkPlan?.remaining.some(g=>g.ref===unit.ref)&&<button type="button" className={pushButton} disabled={!ready||!trial?.token||busy||!matchesTrial||dirty||!bulkPlan.remaining.find(g=>g.ref===unit.ref)?.targets.every(v=>trial.corrections.some(c=>c.word===bulkReading.word&&c.occurrence===v.occurrence&&c.reading===(bulkReading.mode==='ipa'?bulkReading.value:'direct:'+bulkReading.value)))} onClick={()=>pushRegenerated(unit,rowKey,true)}><Upload className="h-3.5 w-3.5"/>Push &amp; open next batch recording</button>}
      </div>
      {trial&&<button type="button" className={button} disabled={busy} onClick={()=>{if(!window.confirm('Discard the unpushed trial and keep the saved reader recording?'))return;setTimingDirty(unit.ref,trial.url,false);clearRetainedTrials(unit.ref);if(active?.ref===unit.ref&&player.state.trial)player.stop();}}>Discard unpushed trial</button>}
      <ReaderPushNotice feedback={trial&&!matchesTrial&&feedback?.phase==='success'?null:feedback} onDismiss={()=>{setRegenFeedback(old=>{const next={...old};delete next[unit.ref];return next;});dismissPush("combined|"+unit.ref);}}/>
    </div>;
  };

  const copyFixes = async () => {
    const lines = fixLines(marks);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setStatus('Copied ' + lines.length + ' contextual Fix marks');
    } catch { setStatus('Clipboard copy failed'); }
  };

  const changeView = callback => { wordReplay.stop(); player.stop(); closeTemporaryReview(); setRevisit(null); setReviewTarget(null); setFocusRequest(null); callback(); };
  const startWordReview=()=>changeView(()=>{
    const start=printedWordRoot(startDraft.trim());
    setAfter(start);setFind('');setReference('');setSectionText('');setPickedRef('');setSort('az');
    setWordLayout('word');setWordCursor({word:start,index:0});setPage(0);
  });
  const changeWordLayout=layout=>changeView(()=>{
    setWordLayout(layout);
    if(layout==='word'){
      const row=rows[current*PAGE_SIZE];
      setSort(readingOrder?'az':sort);setPickedRef('');
      setWordCursor({word:row?.word||'',index:current*PAGE_SIZE});
    }else if(wordByWord)setPage(Math.floor(Math.min(wordPosition,Math.max(0,rows.length-1))/PAGE_SIZE));
  });
  const moveWord=(row,backward=false,nextIndex,postCursorIndex)=>{
    if(!row)return;
    const index=rows.findIndex(w=>w.word===row.word);
    const pending=eligibleIndices(row);
    const scope=scopedIndices(row);
    const target=nextIndex??auditWordTarget(row.refs,scope,pending,null,backward,refIndex[row.word]);
    const priorWords=new Set(browseRows.slice(0,browseRows.indexOf(row)).map(w=>w.word));
    const cursorIndex=postCursorIndex??(index>=0?index:rows.filter(w=>priorWords.has(w.word)).length);
    changeView(()=>{
      requestFocus({word:row.word,ref:target!=null?row.refs[target]?.ref:undefined,kind:'header'});
      setWordCursor({word:row.word,index:cursorIndex});setPage(Math.floor(cursorIndex/PAGE_SIZE));
      if(target!=null){
        setRefIndex(prev=>({...prev,[row.word]:target}));
        if(backward&&(index<0||!pending.includes(target)))setRevisit({word:row.word,index:target});
      }
    });
  };
  const renderWordNavigation=(row,unit,sharedMode=false,currentIndex)=>{
    const {index,previous,next}=auditScopedNeighbours(browseRows,matchingBrowseRows,row?.word,w=>w.word);
    const matchPosition=matchingWordPositions.get(row?.word);
    const navigate=(target,backward)=>{
      if(!target)return;
      if(row&&currentIndex!=null)setRefIndex(old=>({...old,[row.word]:currentIndex}));
      if(sharedMode){
        const targetIndex=auditWordTarget(target.refs,scopedIndices(target),filteredWordIndices(target),unit?.ref,backward,refIndex[target.word]);
        if(targetIndex!=null)navigateSharedOccurrence(target,targetIndex,unit,backward);
      }else moveWord(target,backward);
    };
    return <AuditNavigator label="Word" position={auditCounterText(index+1,browseRows.length)} previous={previous} next={next} disabled={!!applying||!!regenActive} onPrevious={()=>navigate(previous,true)} onNext={()=>navigate(next,false)} detail={'Position in original search scope · '+matchingBrowseRows.length.toLocaleString()+' matching review filter'+(matchPosition?'':' · revisiting reviewed word')}/>;
  };
  const moveSharedUnit=(unit,backward=false,playOnNavigate=true)=>{
    wordReplay.stop();
    if(!unit||(!backward&&show==='unmarked'&&!matchedUnits.some(u=>u.ref===unit.ref)))return;
    setReviewTarget(null);
    requestFocus({ref:unit.ref,kind:'header'});
    const wasPlaying=playOnNavigate&&!backward&&player.state.phase==='ready'&&!player.audioRef.current?.paused&&!player.state.trial;
    setPickedRef(unit.ref);setPage(0);closeTemporaryReview();
    setRevisit(backward||!filteredRefs?{ref:unit.ref,includeReviewed:backward}:null);
    if(wasPlaying)player.play(unit);else player.stop();
  };
  const navigateSharedOccurrence=(row,index,currentUnit,backward=false)=>{
    wordReplay.stop();
    const target=row.refs[index];if(!target||(!backward&&show==='unmarked'&&!filteredWordIndices(row).includes(index)))return;
    const included=filteredWordIndices(row).includes(index);
    if(target.ref!==currentUnit?.ref){
      moveSharedUnit(target,backward);
    }else if(!included&&!includeReviewedUnit){
      // Reopen this unit only if the particular previous occurrence is
      // hidden by the status filter. Never change the saved decision.
      setPickedRef(target.ref);setPage(0);setRevisit({ref:target.ref,includeReviewed:true});
    }
    setReviewTarget({ref:target.ref,word:row.word,index});
    setRefIndex(old=>({...old,[row.word]:index}));
    if(active?.ref===target.ref)player.retargetReviewOccurrence(target);
    requestFocus({ref:target.ref,word:row.word,occurrence:target.occurrence,kind:'header'});
  };
  const sectionPlay=(index=readIndex)=>{
    wordReplay.stop();
    if(!readUnits[index])return;
    closeTemporaryReview();setReadRevisit(false);setReadCursor(readUnits[index].ref);
    player.playAll(readUnits,index,true);
  };
  const sectionSelect=(index,autoplay=false)=>{
    wordReplay.stop();
    if(!readUnits[index])return;
    player.stop();closeTemporaryReview();setReadRevisit(false);setReadCursor(readUnits[index].ref);
    if(autoplay)sectionPlay(index);
  };
  const sectionOpenUnit=(unit,autoplay=false)=>{
    wordReplay.stop();
    if(!unit)return;
    player.stop();closeTemporaryReview();setReadRevisit(true);setReadCursor(unit.ref);
    if(autoplay)player.play(unit);
  };
  const sectionPrevious=()=>sectionOpenUnit(readPrevious,true);
  const resetSection=callback=>{wordReplay.stop();player.stop();closeTemporaryReview();setReadRevisit(false);setReadCursor('');setReviewTarget(null);setFocusRequest(null);callback();};
  const changeBookFilters=patch=>resetSection(()=>{
    setReadFilters(old=>({...old,...patch}));
    if(patch.testament&&patch.testament!=='all'&&readBookInfo?.testament!==patch.testament){setReadBook('all');setReadChapter('all');}
  });
  const advanceAfterReview=(unit,row,verse,wholeVerse,force=false,nextMarks=marks)=>{
    if(sectionMode)return;
    const published=heldPublications.find(f=>f.phase==='success'&&f.unit?.ref===unit.ref);
    if(!shouldAdvanceAuditReview({wholeVerse,explicit:force,published:!!published}))return;
    // Choose against the decisions just saved, not the stale pre-click list.
    // The live state update may remove the current row or the entire verse.
    const postMatch=createAuditReviewMatcher(nextMarks,new Map(),show,reviewReadingOrder);
    const anchor=row||published?.card?.row;
    const at=anchor?(verse?anchor.refs.findIndex(v=>v.ref===verse.ref&&v.occurrence===verse.occurrence):published?.card?.index??anchor.refs.findIndex(v=>v.ref===unit.ref)):-1;
    const eligible=anchor?scopedIndices(anchor).filter(i=>postMatch(anchor,anchor.refs[i])):[];
    const next=anchor&&at>=0?nextPublishedReviewIndex(anchor.refs,at,eligible,wholeVerse):undefined;
    const nextUnit=()=>{
      // Only status modes depending on the whole word can remove additional
      // references after this local approval; re-evaluate their scope.
      if(show!=='partial'&&show!=='passed')return unitNeighbours(unit).next;
      const eligibleRefs=auditReviewRefs(searchRows,rawUnitRefs,postMatch,searchTerms,matchWord);
      const i=scopeUnits.findIndex(v=>v.ref===unit.ref);
      return i<0?undefined:scopeUnits.slice(i+1).find(v=>eligibleRefs?.has(v.ref));
    };
    const arrive=(target,navigate)=>{
      navigate();
      if(reviewAutoNext&&target?.ref)player.play(target);
    };
    dismissPush('combined|'+unit.ref);
    if(!reviewAutoNext)player.stop();
    if(reviewAutoNext&&player.queue?.active&&active?.ref===unit.ref&&(wholeVerse||next==null||anchor?.refs[next]?.ref!==unit.ref)){
      requestFocus({active:true,kind:'header'});player.finishReview();return;
    }
    if((selectedUnit||readingOrder)&&wholeVerse){
      const target=nextUnit();
      if(target){arrive(target,()=>moveSharedUnit(target,false,false));return;}
      // Do not wrap to a previous unit when the current order is exhausted.
      player.stop();closeTemporaryReview();setRevisit(null);setPickedRef('all');return;
    }
    if(anchor&&next!=null){
      const target=anchor.refs[next];
      if(reviewAutoNext&&player.queue?.active&&active?.ref===target.ref){
        player.retargetReviewOccurrence(target);
        setRefIndex(prev=>({...prev,[anchor.word]:next}));
        requestFocus({ref:target.ref,word:anchor.word,occurrence:target.occurrence,kind:'word'});
        return;
      }
      if(selectedUnit||readingOrder){
        if(target.ref===unit.ref){
          setPickedRef(unit.ref);setRefIndex(prev=>({...prev,[anchor.word]:next}));setReviewTarget({ref:target.ref,word:anchor.word,index:next});
          requestFocus({ref:target.ref,word:anchor.word,occurrence:target.occurrence,kind:'word'});
          if(reviewAutoNext)player.play(target);
        }else arrive(target,()=>moveSharedUnit(target,false,false));
      }else arrive(target,()=>navigateVerse(anchor,next,false,false,true));
      return;
    }
    if(selectedUnit||readingOrder){
      const target=nextUnit();
      if(target){arrive(target,()=>moveSharedUnit(target,false,false));return;}
    }else if(anchor){
      const atWord=browseRows.findIndex(w=>w.word===anchor.word);
      const candidateIndex=candidate=>scopedIndices(candidate).find(i=>postMatch(candidate,candidate.refs[i]));
      let position=browseRows.slice(0,atWord+1).reduce((n,candidate)=>n+(candidateIndex(candidate)!=null?1:0),0);
      for(const candidate of browseRows.slice(atWord+1)){
        const index=candidateIndex(candidate);
        if(index!=null){arrive(candidate.refs[index],()=>moveWord(candidate,false,index,position));return;}
      }
    }
    player.stop();setRevisit(null);
  };
  // A verse pass is scoped to every canonical printed occurrence, rather
  // than the word that happened to bring the reviewer to this verse.
  const saveWholeUnitApproval=(unit,plan)=>{
    if(rejectPendingEdit(unit.ref))return null;
    if(pendingEdits(unit).rows.length||timingDirty(unit)||regenerated[unit.ref]){setStatus('Push or discard the retained trial before approving this recording.');return null;}
    if(!plan){setStatus('Inventory mismatch; no approval saved.');return null;}
    if(!canApproveAuditUnit({ready,applying,regenerating:regenActive,unit,plan,playback:player.state}))return null;
    if(!recordBatch(plan.events))return null;
    const nextMarks=plan.events.reduce((state,event)=>applyReviewEvent(state,{word:event.word,action:event.action,...event.payload}),marks);
    const after=unitReviewProgress(unit,nextMarks);
    const deferred=planUnitApproval(wordIndex,unit,nextMarks)?.flagged||0;
    const approvalNotice=displayRef(unit)+' · '+after.passed+' passed · '+after.fixes+' fixed · '+after.remaining+' pending'+(deferred?' ('+deferred+' marked for later)':'')+'. '+(after.remaining?(after.remaining===deferred?'All unflagged words reviewed; later flags retained.':'Recording still needs verification.'):'Whole recording reviewed.');
    setFlagged(old=>{const next=new Set(old);next.delete(unit.ref);return next;});
    setStatus(approvalNotice);
    return {nextMarks,approvalNotice};
  };
  const continueQueue=approve=>{
    if(!player.queue?.awaitingReview||!active?.auditWord||applying||approve&&(!ready||player.queue.unavailable))return;
    if(approve&&!saveWholeUnitApproval(active,planUnitApproval(wordIndex,active,marks,false)))return;
    dismissPush('combined|'+active.ref);
    requestFocus({active:true,kind:'header'});
    player.continueAfterReview();
  };
  const approveWholeUnit=(unit,plan,anchor,requirePlayback=true)=>{
    if(requirePlayback&&sectionMode&&(player.state.row?.ref!==unit.ref||player.state.phase!=='ready'||!player.state.recording||pendingCorrections(unit).length>0))return;
    const saved=saveWholeUnitApproval(unit,plan);
    if(!saved)return;
    const {nextMarks,approvalNotice}=saved;
    if(sectionMode){
      setStatus(approvalNotice);
      // Use the filtered sequence as it was before approving this recording.
      // Only the current unit's marks changed, so the next entry remains valid.
      const at=readScope.findIndex(u=>u.ref===unit.ref),following=new Set(readScope.slice(at+1).map(u=>u.ref));
      const index=readUnits.findIndex(u=>following.has(u.ref));
      if(index>=0)sectionSelect(index,readAutoNext);
      else{player.stop();setReadRevisit(false);setReadCursor('finished');}
      return;
    }
    setStatus(approvalNotice);
    advanceAfterReview(unit,anchor?.row,anchor?.row.refs[anchor.index],true,true,nextMarks);
  };
  const selectHistoryCategory = React.useCallback((row,scope,exclude=[],list,occurrence)=>filteredCategoryMatcher(row,scope,exclude,customList,occurrence),[customList,filteredCategoryMatcher]);
  const changeExclusions = value=>changeView(()=>{setExcludedCategories(value);setPickedRef('');setWordCursor({word:'',index:0});setPage(0);});
  const changeExclusionExceptions=value=>{
    const apply=()=>{setExclusionExceptions(validExclusionExceptions(value));setPickedRef('');setWordCursor({word:'',index:0});setPage(0);};
    if(sectionMode)resetSection(apply);else changeView(apply);
  };
  const exclusionPreview={words,matchCategory:previewCategory,exceptions:exclusionExceptions,onExceptionsChange:changeExclusionExceptions};
  const openSavedVerse=(word,ref,occurrence)=>changeView(()=>{
    const row=words.find(w=>w.word===word);
    const index=row?.refs.findIndex(v=>v.ref===ref&&v.occurrence===occurrence);
    if(index==null||index<0)return;
    setAfter('');setStartDraft('');setWordCursor({word:'',index:0});setFind('');setReference('');setSection('all');setSectionText('');setPickedRef('');setSort('auto');setExcludedCategories([]);setCategory('custom');setCustom(word);setShow('all');setPage(0);
    setRefIndex(prev=>({...prev,[word]:index}));setAuditTab('review');
  });

  // Copy a reading, not a review decision or an audio fragment. Every target
  // remains a separate listening trial with its existing verse overrides.
  const pasteReading=(row,targets,reading)=>{
    targets=targets.filter(v=>!hastRunning.current||!batchPendingRef.current.has(v.ref));
    if(!reading||reading.word!==row.word||!targets.length)return;
    const keys=targets.map(v=>row.word+'|'+occurrenceKey(v));
    setReadingModes(old=>({...old,...Object.fromEntries(keys.map(k=>[k,reading.mode]))}));
    if(reading.mode==='ipa')setDrafts(old=>({...old,...Object.fromEntries(keys.map(k=>[k,reading.value]))}));
    if(reading.mode==='direct'||reading.mode==='convert')setRespells(old=>({...old,...Object.fromEntries(keys.map(k=>[k,reading.value]))}));
    setStatus('Copied '+row.word+' to '+targets.length+' occurrence'+(targets.length===1?'':'s')+' as drafts. Try and approve each verse before publishing.');
  };
  const openBulkTarget=(plan,group)=>{
    if(group&&rejectPendingEdit(group.ref))return;
    const row=wordIndex.get(plan.reading.word);
    if(!row||!group?.targets.length)return;
    const conflicting=group.targets.filter(v=>{
      const k=row.word+'|'+occurrenceKey(v),mode=readingModes[k];
      return mode&&(mode!==plan.reading.mode||(mode==='ipa'?drafts[k]:respells[k])!==plan.reading.value);
    });
    if(conflicting.length&&!window.confirm('Replace '+conflicting.length+' existing draft(s) for '+row.word+' in this recording? Other words are retained.'))return;
    const first=group.targets[0];
    openSavedVerse(row.word,first.ref,first.occurrence);
    pasteReading(row,group.targets,plan.reading);
    setStatus('Batch: '+row.word+' · '+displayRef(first)+' · '+group.targets.length+' occurrence(s) ready to try together. Listen, check timestamps and push.');
  };
  const startBulkReading=(row,reading)=>{
    if(hastRunning.current){setStatus('Wait for the one-time background batch before starting another Bible-wide batch.');return;}
    if(!ready||applying||regenActive)return;
    const plan=bulkReadingPlan(row,marks,{...reading,word:row?.word});
    if(!plan){setStatus('Enter a valid IPA or direct respelling first.');return;}
    if(!window.confirm('Prepare '+plan.reading.word+' → '+plan.reading.value+' for every occurrence across the Bible? '+plan.total.toLocaleString()+' occurrences in '+plan.recordings.toLocaleString()+' recordings; '+plan.previouslyReviewed.toLocaleString()+' previously approved occurrences will be reopened, including '+plan.conflictingFixes.toLocaleString()+' different fixes. Existing audio and other words are retained until each new recording is listened to and pushed. Regeneration uses Azure.'))return;
    if(!recordBatch(plan.events))return;
    saveBulkReading(plan.reading);
    if(plan.remaining.length)openBulkTarget(plan,plan.remaining[0]);
    else setStatus('All occurrences already have this reading saved.');
  };
  const runAutomaticHast=async()=>{
    if(!ready||applying||regenActive||hastRunning.current)return;
    const plan=bulkReadingPlan(wordIndex.get('hast'),marks,HAST_ONCE);
    if(!plan?.remaining.length)return;
    if(!window.confirm('Run the one-time authorized hast /hæst/ correction automatically? '+plan.remaining.length.toLocaleString()+' recordings remain. Previously approved occurrences will be reopened, regenerated with Ryan Dragon HD, measured and published only with valid timings. Azure generation and timestamp usage apply. Unmappable verses will be listed for later; their existing recordings stay unchanged. No individual listening approval is required for this one-time batch.'))return;
    hastRunning.current=true;hastPause.current=false;updateBatchPending(new Set(plan.remaining.map(g=>g.ref)));setHastBackgroundActive(true);
    setHastRun({done:plan.done,total:plan.total,phase:'Preparing',ref:''});
    try{
      const me=await base44.auth.me();
      if(me?.role!=='admin'||!me.id)throw new Error('Admin sign-in required.');
      const work=async()=>{
        const store=hastTrialStore(me.id);
        const retained=await store.load();
        // A previous publication and audit save may have completed just
        // before the browser closed, leaving only the receipt in storage.
        if(retained?.published&&!plan.remaining.some(g=>g.ref===retained.ref))await store.clear();
        const completed=new Set(await store.loadCompleted()||[]);
        updateBatchPending(new Set(plan.remaining.filter(g=>!completed.has(g.ref)).map(g=>g.ref)));
        if(!recordBatch(plan.events.filter(event=>!completed.has(event.payload.verse.ref))))throw new Error('Could not reopen the prior decisions; no recording was changed.');
        saveBulkReading(HAST_ONCE);
        const result=await runHastOnce({plan,store,invoke:payload=>base44.functions.invoke('testPronunciation',payload),
          schedule:(work,payload,label)=>mediaQueue.run(()=>{setHastRun(old=>({...old,phase:label,ref:payload.ref}));return work();},{priority:'background',paused:()=>hastPause.current,
            canRun:()=>!regenInFlight.current,
            onWait:()=>setHastRun(old=>old?.phase==='Waiting for manual review or generation'?old:{...old,ref:payload.ref,phase:'Waiting for manual review or generation'})}),
          record:(decisions,published)=>{
            if(!recordBatch(decisions))return false;
            rememberAuditRecording(published.ref,published.url);invalidateSavedAuditRecording(published.ref);
            setAudioRevisions(old=>({...old,[published.ref]:published.url}));
            clearRetainedTrials(published.ref);
            const next=new Set(batchPendingRef.current);next.delete(published.ref);updateBatchPending(next);return true;
          },onProgress:progress=>{setHastRun(progress);if(progress.notes)setHastNotes(progress.notes);},shouldPause:()=>hastPause.current});
        setHastRun({done:result.done,total:plan.total,phase:result.paused?'Paused':result.notes.length?'Batch finished · some verses need review':'One-time batch complete',ref:''});
        setHastNotes(result.notes);
        
      };
      if(navigator.locks?.request)await navigator.locks.request('kjb-hast-once-'+me.id,{ifAvailable:true},async lock=>{if(!lock)throw new Error('The hast batch is already running in another tab.');await work();});
      else await work();
    }catch(error){setHastRun(old=>({...old,phase:'Stopped · '+(error.response?.data?.error||error.message||'Unknown error')}));}
    finally{hastRunning.current=false;setHastBackgroundActive(false);updateBatchPending(new Set());}
  };
  const renderWordEditor=({row,index,key:rowKey,extra,automatic,temporaryScope,temporaryKey},anchorKey,recordingEvidence,recordingPhase,acoustic,trialActive)=>{
    const verse=row.refs[index],draftKey=row.word+'|'+occurrenceKey(verse);
    const locked=batchLocked(verse.ref);
    const replayKey=draftKey+'|'+(audioRevisions[verse.ref]||'');
    const replayState=wordReplay.state?.key===replayKey?wordReplay.state:null;
    const decision=verseMark(marks[row.word],verse.ref,verse.occurrence),result=decision?.result;
    const recorded=recordedWordReading(row.word,verse.occurrence,recordingEvidence);
    const prior=savedVerseMark(marks[row.word],verse.ref,verse.occurrence);
    const override=auditOverrideIndicator(row.word,verse.occurrence,prior,recordingEvidence);
    const savedReading=override?.reading||prior?.ipa||'';
    const cursedAdjectiveRefs=new Set(['DEU:7:26','DEU:13:17','2KI:9:34','MAT:25:41','2PE:2:14']);
    const originalApproved=["wilt", "canst", "wouldst", "shouldest", "couldest", "mayest", "mightest", "shalt", "hast", "hath", "wast", "wert", "art", "dost", "doth", "doest", "doeth"].includes(row.word);
    const rebelReviewIpa={rebel:'rɪˈbɛl',rebels:'ˈrɛbəlz',rebellest:'rɪˈbɛlɪst'}[row.word];
    const increaseVerbRefs=new Set(['LEV:25:16','DEU:6:3','DEU:7:22','JDG:9:29','1CH:27:23','EZR:10:10','JOB:8:7','PSA:44:12','PSA:62:10','PSA:71:21','PSA:73:12','PSA:115:14','PRO:1:5','PRO:9:9','PRO:13:11','PRO:22:16','PRO:28:28','ECC:5:11','ECC:6:11','ISA:29:19','ISA:57:9','JER:23:3','EZK:5:16','EZK:36:11','EZK:36:29','EZK:36:37','DAN:11:39','HOS:4:10','ZEC:10:8','LUK:17:5','JHN:3:30','2CO:9:10','1TH:3:12','1TH:4:10','2TI:2:16']);
    const increaseReviewIpa=row.word==='increase'?(increaseVerbRefs.has(verse.ref)?'ɪnˈkriːs':'ˈɪŋkriːs'):'';
    const recordVerbRefs=new Set(['EXO:20:24','1CH:16:4','ISA:8:2']);
    const recordReviewIpa=row.word==='record'?(recordVerbRefs.has(verse.ref)?'rɪˈkɔːd':'ˈrɛkɔːd'):'';
    const belovedReviewIpa=belovedReviewTargets[draftKey];
    const reviewIpa=rebelReviewIpa||increaseReviewIpa||recordReviewIpa||belovedReviewIpa||(row.word==='bowing'?'ˈbaʊɪŋ':row.word==='bows'?'bəʊz':row.word==='boweth'?'ˈbaʊɪθ':row.word==='rainbow'?'ˈreɪnbəʊ':row.word==='bowmen'?'ˈbəʊmən':row.word==='shew'?'ʃəʊ':row.word==='shewed'?'ʃəʊd':row.word==='sheweth'?'ˈʃəʊɪθ':row.word==='shewbread'?'ˈʃəʊbrɛd':row.word==='shewing'?'ˈʃəʊɪŋ':row.word==='shewest'?'ˈʃəʊɪst':row.word==='shewedst'?'ʃəʊdst':row.word==='either'?'ˈiːðə':row.word==='neither'?'ˈniːðə':row.word==='saith'?'sɛθ':row.word==='tear'?'teə':row.word==='tears'?'tɪəz':row.word==='teareth'?'ˈteərəθ':row.word==='tare'?'teə':row.word==='tares'?'teəz':row.word==='torn'?'tɔːn':row.word==='sow'?(verse.ref==='2PE:2:22'?'saʊ':'səʊ'):row.word==='sown'?'səʊn':row.word==='soweth'?'ˈsəʊəθ':row.word==='sowed'?'səʊd':row.word==='sower'?'ˈsəʊə':row.word==='sowest'?'ˈsəʊɪst':row.word==='sowing'?'ˈsəʊɪŋ':row.word==='bowed'?'baʊd':row.word==='stiffnecked'?'ˌstɪfˈnekt':row.word==='ragged'?'ˈræɡɪd':row.word==='wretched'?'ˈretʃɪd':row.word==='wretchedness'?'ˈretʃɪdnɪs':row.word==='wicked'?'ˈwɪkɪd':row.word==='wickedly'?'ˈwɪkɪdli':row.word==='wickedness'?'ˈwɪkɪdnɪs':row.word==='naked'?'ˈneɪkɪd':row.word==='nakedness'?'ˈneɪkɪdnɪs':row.word==='crooked'?'ˈkrʊkɪd':row.word==='aged'?'ˈeɪdʒɪd':row.word==='winged'?'wɪŋd':row.word==='longwinged'?'ˌlɒŋˈwɪŋd':row.word==='cursed'?(cursedAdjectiveRefs.has(verse.ref)?'ˈkɜːsɪd':'kɜːst'):row.word==='trespassed'?'trɛspæst':row.word==='learned'?(['ISA:29:11','ISA:29:12','ISA:50:4','ACT:7:22'].includes(verse.ref)?'ˈlɜːnɪd':'lɜːnd'):row.word==='blessedness'?'ˈblɛsɪdnɪs':'');
    // Walker alone is the selected review authority for cursed; do not replace saved audio or decisions.
    const walkerCursed=row.word==='cursed';
    const rpEntry=walkerCursed?null:(groupedRp.words[row.word]||commonRp.words[row.word]);
    const rpTarget=commonRpTarget(rpEntry,occurrenceKey(verse));
    const rpDraft=commonRpDraft(rpEntry,occurrenceKey(verse),!!prior||!!override||originalApproved);
    const canonicalIpa=approvedIpaFor(row.word,printedText(verse.text).slice(0,verse.start),printedText(verse.text).slice(verse.end));
    const approvedTarget=canonicalIpa||(row.word==='neither'?'ˈniːðə':row.word==='either'?'ˈiːðə':row.word==='bowing'?'ˈbaʊɪŋ':row.word==='refuse'?(['1SA:15:9','LAM:3:45','AMO:8:6'].includes(verse.ref)?'ˈrɛfjuːs':'rɪˈfjuːz'):'');
    const heteronymChoices=Array.from(new Set([...(row.word==='refuse'?['rɪˈfjuːz','ˈrɛfjuːs']:[]),...Object.values(rpEntry?.targets||{}),approvedTarget,rpTarget].filter(v=>typeof v==='string'&&v&&validCopyIpa(v))));
    const savedIpa=savedReading.startsWith('direct:')||savedReading==='original:'?'':savedReading;
    const ipa=drafts[draftKey]??(savedIpa||approvedTarget||(rpEntry?.kind==='context_verified'?rpDraft:reviewIpa)||rpDraft);
    const respellValue=respells[draftKey]??(savedReading.startsWith('direct:')?savedReading.slice(7):'');
    const mode=readingModes[draftKey]??(savedReading.startsWith('direct:')?'direct':savedReading==='original:'||originalApproved?'original':ipa?'ipa':rpEntry?.kind==='retain_original'?'original':'direct');
    const inputValue=mode==='ipa'?ipa:respellValue;
    const entered=!!readingModes[draftKey];
    const invalidIpa=mode==='ipa'&&!!inputValue.trim()&&!validCopyIpa(inputValue);
    const canTry=mode==='original'||!!inputValue.trim()&&!invalidIpa;
    const preferred={word:row.word,occurrence:verse.occurrence,...(mode==='original'?{original:true}:mode==='ipa'?{ipa:inputValue.trim()}:mode==='convert'?{respell:inputValue.trim()}:{directRespell:inputValue})};
    const wordTrialPlan=canTry?pendingEdits(verse,preferred):null;
    const trialCorrections=wordTrialPlan?.corrections||[];
    const replayable=canTry&&!wordTrialPlan?.blocked&&retainedTrialVariant(trialVariants.current,verse.ref,JSON.stringify(combinedRequest(trialCorrections)));
    const retainedRespell=latestTrialForReading(trialVariants.current,verse.ref,row.word,verse.occurrence,'respell');
    const retainedOriginal=latestTrialForReading(trialVariants.current,verse.ref,row.word,verse.occurrence,'original');
    const tryLabel=(replayable?'Replay ':'Try ')+(mode==='original'?'original':mode==='ipa'||mode==='convert'?'IPA':'respell')+(replayable?' trial':'');
    const setMode=next=>{
      if(rejectPendingEdit(verse.ref))return;
      chooseMode(draftKey,next);
      if(next==='ipa'&&ipa)setDrafts(old=>({...old,[draftKey]:ipa}));
      if((next==='direct'||next==='convert')&&respellValue)setRespells(old=>({...old,[draftKey]:respellValue}));
    };
    const setValue=value=>{
      if(rejectPendingEdit(verse.ref))return;
      chooseMode(draftKey,mode);
      if(mode==='ipa')setDrafts(old=>({...old,[draftKey]:value}));
      else setRespells(old=>({...old,[draftKey]:value}));
    };
    const tally=counts.get(row.word)||{passed:0,fixes:0,remaining:row.count};
    const name=printedText(verse.text).slice(verse.start,verse.end);
    const estimated=!trialActive?acoustic?.rows?.find(r=>r.offset===verse.start&&r.endOffset===verse.end)?.ipa:null;
    const candidate=entered&&canTry?{mode,value:inputValue,source:'Entered draft'}:
      recorded.kind==='IPA'&&validCopyIpa(recorded.value)?{mode:'ipa',value:cleanCopyIpa(recorded.value),source:'Saved override'}:
      recorded.kind==='Respell'?{mode:'direct',value:recorded.value,source:'Saved override'}:
      validCopyIpa(estimated)?{mode:'ipa',value:cleanCopyIpa(estimated),source:'Estimated IPA — verify by listening'}:
      savedReading.startsWith('direct:')?{mode:'direct',value:savedReading.slice(7),source:'Saved audit decision — verify against audio'}:
      validCopyIpa(savedReading)?{mode:'ipa',value:cleanCopyIpa(savedReading),source:'Saved audit decision — verify against audio'}:null;
    const copied=copiedReading?.word===row.word?copiedReading:null;
    const unreviewedTargets=copied?row.refs.filter(v=>occurrenceKey(v)!==copied.sourceKey&&!['pass','fix'].includes(verseMark(marks[row.word],v.ref,v.occurrence)?.result)&&!batchLocked(v.ref)&&!readingModes[row.word+'|'+occurrenceKey(v)]):[];
    return <div key={rowKey} data-review-occurrence={row.word+'#'+verse.occurrence} className={'audit-word-editor'+(rowKey===anchorKey?' audit-word-editor-current':'')} aria-label={row.word+' pronunciation review'} onFocusCapture={()=>{if(!extra&&(selectedUnit||readingOrder))setReviewTarget(old=>old?.ref===verse.ref&&old.word===row.word&&old.index===index?old:{ref:verse.ref,word:row.word,index});}} onPointerDownCapture={()=>{if(!extra&&(selectedUnit||readingOrder))setReviewTarget(old=>old?.ref===verse.ref&&old.word===row.word&&old.index===index?old:{ref:verse.ref,word:row.word,index});}}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex flex-wrap items-baseline gap-1.5 min-w-0">
          <span className="text-base font-semibold text-foreground">{name}</span>
          {show==='all'&&rowKey!==anchorKey&&tally.remaining===0&&<span className={tally.passed===row.count?'audit-decision audit-decision-pass':'audit-decision audit-decision-fix'}>{tally.passed===row.count?'All passed':'All reviewed'}</span>}
          {result==='pass'||result==='fix'?<><span className={"audit-decision "+(result==='pass'?'audit-decision-pass':'audit-decision-fix')}>{result==='pass'?'Passed':'Fix saved'}</span><button type="button" className={button+' audit-undo-review'} disabled={locked||!ready||!!applying||!!regenActive} onClick={()=>reopenReview(verse,row.word+'|'+occurrenceKey(verse))} title="Reopen this occurrence; keep saved audio">Undo review</button></>:null}
          {decision?.later&&<span className="audit-decision audit-decision-later">Marked for later</span>}
          {originalApproved&&<span className="audit-decision audit-decision-pass" title="Original Ryan pronunciation approved; existing recording unchanged">Original pronunciation approved</span>}
          {reviewIpa&&!rpTarget&&<span className="text-xs font-semibold" title="Existing review target; existing recording unchanged">Review IPA /{reviewIpa}/{walkerCursed?' (Walker)':rebelReviewIpa?' (Walker, Sheridan, Union)':increaseReviewIpa?' (Approved dictionary review)':recordReviewIpa?' (Walker, Sheridan, Union; approved contextual reading)':belovedReviewIpa?(verse.ref==='ROM:9:25'?' (Walker; approved context, listening pending)':' (Walker; contextual review, listening pending)'):''}</span>}
          {(walkerCursed||rebelReviewIpa||increaseReviewIpa||recordReviewIpa||belovedReviewIpa)&&<button type="button" className={button} disabled={locked||!ready||!!applying||!!regenActive} onClick={()=>{if(rejectPendingEdit(verse.ref))return;chooseMode(draftKey,'ipa');setDrafts(old=>({...old,[draftKey]:reviewIpa}));}}>{walkerCursed?'Use Walker IPA':'Use review IPA'}</button>}
          {rpEntry&&<span className="text-xs font-semibold text-muted-foreground" title="Dictionary reference, not an audio analysis or listening approval">{commonRpLabel(rpEntry)}{rpTarget?' /'+rpTarget+'/':''}</span>}
          {rpTarget&&savedReading&&savedReading!==rpTarget&&<span className="audit-decision audit-decision-fix" title="The RP reference differs from the saved reading. Check the actual recording before approving.">RP differs from saved reading: {savedReading}</span>}
          {rpTarget&&savedReading===rpTarget&&<span className="text-xs font-semibold" title="Saved reading matches the RP reference; listening approval is separate">Saved reading matches RP</span>}
          {approvedTarget&&<span className="audit-decision audit-decision-fix" title="Approved pronunciation for this occurrence; reader recording below shows actual saved audio">IPA approved /{approvedTarget}/</span>}
          {verse.occurrenceCount>1&&<span className="text-xs text-muted-foreground">#{verse.occurrence}/{verse.occurrenceCount}</span>}
          {override&&<span className={'audit-override-tag audit-override-'+override.provenance} title={override.description}>{override.kind+(override.provenance==='recorded'?' saved':' audit')}</span>}
          {extra&&!automatic&&<span className="text-xs text-muted-foreground">Added</span>}
          {(rowKey!==anchorKey)&&<span className="text-xs text-muted-foreground tabular-nums">Bible-wide: {index+1}/{row.count} {row.count===1?'occurrence':'occurrences'} · {tally.passed.toLocaleString()} passed · {tally.fixes.toLocaleString()} fixed · {tally.remaining.toLocaleString()} left</span>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" className={button+' audit-mark-later'} disabled={locked||!ready||!!applying||!!regenActive} aria-pressed={!!decision?.later} onClick={()=>toggleReviewLater(row,verse)}>{decision?.later?'Remove later flag':'Mark for later review'}</button>
          {extra&&!automatic&&<button type="button" title="Close word editor; draft stays in Combined edits" aria-label={'Remove '+name+' from review'} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted" onClick={()=>removeTemporary(temporaryScope,temporaryKey)}><X className="h-4 w-4"/></button>}
        </div>
      </div>
      {rpEntry&&<details className="text-xs text-muted-foreground">
        <summary>Common British pronunciation reference</summary>
        <p>{rpEntry.note||rpEntry.accent||'Context-dependent pronunciation: review the meaning before choosing a reading.'}</p>
        {rpEntry.variants?.length>1&&<p>Recorded alternatives: {rpEntry.variants.map(v=>'/'+v+'/').join(', ')}</p>}
        {rpEntry.root&&<p>Derived from {rpEntry.root}{rpEntry.rootIpa?' /'+rpEntry.rootIpa+'/':''}.</p>}
        {rpEntry.protectedApproval&&<p>Previous word-level approval retained. Saved occurrence decisions and recordings are unchanged.</p>}
        {rpEntry.source&&<a href={rpEntry.source} target="_blank" rel="noreferrer" className="underline">Dictionary reference</a>}
        {rpTarget&&<button type="button" className={button+' ml-2'} disabled={locked||!ready||!!applying||!!regenActive} onClick={()=>{if(rejectPendingEdit(verse.ref))return;chooseMode(draftKey,'ipa');setDrafts(old=>({...old,[draftKey]:rpTarget}));}}>Use reference in IPA draft</button>}
      </details>}
      {heteronymChoices.length>1&&<label className="flex flex-wrap items-center gap-2 text-xs font-semibold">Heteronym reading
        <select className="border rounded px-2 py-1" value={heteronymChoices.includes(ipa)?ipa:''} disabled={locked||!ready||!!applying||!!regenActive} onChange={e=>{const value=e.target.value;if(!value||rejectPendingEdit(verse.ref))return;chooseMode(draftKey,'ipa');setDrafts(old=>({...old,[draftKey]:value}));}}>
          <option value="">Choose pronunciation</option>
          {heteronymChoices.map(value=><option key={value} value={value}>{row.word==='refuse'?(value==='rɪˈfjuːz'?'Verb — reject: ':value==='ˈrɛfjuːs'?'Noun — rubbish: ':''):''}/{value}/</option>)}
        </select>
      </label>}
      <div className="audit-recorded-reading" aria-label={'Saved reader pronunciation of '+name}>
        <span className="text-xs font-semibold">Reader recording</span>
        <span className={'audit-recorded-method audit-recorded-'+recorded.kind.toLowerCase()}>{recorded.kind==='Unknown'&&recordingPhase==='loading'?'Checking…':recorded.kind}</span>
        <span className="text-xs break-all">{recorded.kind==='Unknown'&&recordingPhase==='loading'?'Looking up saved pronunciation':recorded.value}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={'Replay original recording for '+name}>
        <span className="text-xs font-semibold">Replay original:</span>
        <button type="button" className={playButton} disabled={!ready||!!applying||!!regenActive||replayState?.loading} onClick={()=>wordReplay.replay(verse,replayKey)}><Play className="w-3.5 h-3.5"/>{replayState?.loading?'Loading word…':'Word only'}</button>
        <button type="button" className={playButton} disabled={!ready||!!applying||!!regenActive} onClick={()=>{wordReplay.stop();if(player.queue?.active&&active?.ref===verse.ref)player.replayCurrent();else player.play(verse,{original:true});}}><Play className="w-3.5 h-3.5"/>Whole verse</button>
      </div>
      {replayState?.error&&<p className="text-xs text-destructive" role="alert">{replayState.error}</p>}
      {replayState?.url&&<audio ref={wordReplay.audioRef} key={replayState.url} controls autoPlay src={replayState.url} aria-label={'Original audio of '+name} onPlay={()=>player.audioRef.current?.pause()} className="w-full max-w-sm"/>}
      {locked&&<p className="text-xs text-muted-foreground" role="status">Awaiting batch regeneration — editing locked.</p>}
      <fieldset disabled={locked} className="min-w-0 space-y-2 border-0 p-0">
      <div className="flex flex-wrap items-center gap-1.5">
        <div role="group" aria-label={'Pronunciation method for '+name} className="audit-methods">
          {[[ 'direct','Respell'],['ipa','IPA']].map(([value,label])=><button key={value} type="button" aria-pressed={mode===value} onClick={()=>setMode(value)} className={'audit-method '+(mode===value?'audit-method-selected':'')}>{label}</button>)}
        </div>
        {mode!=='original'?<input aria-label={(mode==='ipa'?'IPA':'Respell')+' for '+name+' in '+displayRef(verse)} placeholder={mode==='ipa'?'Enter IPA':mode==='convert'?'Respell → IPA':'Enter respelling'} value={inputValue} onChange={e=>setValue(e.target.value)} className="audit-reading-input"/>:<span className="flex-1 text-xs text-muted-foreground">Use printed spelling</span>}
        <button type="button" className={tryButton} disabled={!canTry||wordTrialPlan?.blocked||!ready||!!applying||!!regenActive} title={wordTrialPlan?.blocked?'Complete or discard the other pending edits first':replayable?"Replay the exact existing trial without another Azure request":canTry?"Try this reading together with all corrections entered for the same verse":"Enter a reading first"} onClick={()=>{
          setMode(mode);
          tryUnit(verse,trialCorrections);
        }}>{tryLabel}{trialCorrections.length>1?' · '+trialCorrections.length+' edits':''}</button>
        {retainedRespell&&retainedRespell.trial.url!==replayable?.url&&<button type="button" className={playButton} disabled={!ready||!!applying||!!regenActive} title={'Replay retained respelling: '+(retainedRespell.correction.directRespell??retainedRespell.correction.respell)+' — no new generation; current edits unchanged'} onClick={()=>replayTrial(verse,retainedRespell.trial)}><Play className="w-3.5 h-3.5"/>Replay respell trial</button>}
        {retainedOriginal&&retainedOriginal.trial.url!==replayable?.url&&<button type="button" className={playButton} disabled={!ready||!!applying||!!regenActive} title="Replay the previously generated original-spelling trial without regenerating" onClick={()=>replayTrial(verse,retainedOriginal.trial)}><Play className="w-3.5 h-3.5"/>Replay original trial</button>}
        <button type="button" className={passButton} title="Approve the saved pronunciation of this occurrence without regenerating audio"  aria-label={'Pass '+name+' occurrence '+verse.occurrence} disabled={!ready||!!applying||entered} onClick={()=>mark(row,verse,'pass','',false,rowKey===anchorKey)}><Check className="w-3.5 h-3.5"/>Pass saved</button>
        {row.count>1&&['ipa','direct'].includes(mode)&&<button type="button" className={pushButton} disabled={hastBackgroundActive||!ready||!canTry||!!applying||!!regenActive} title="Prepare all occurrences including previously approved ones; review each full recording before publishing" onClick={()=>startBulkReading(row,{mode,value:inputValue})}>Apply Bible-wide ({row.count.toLocaleString()})</button>}
        {entered&&<button type="button" title="Discard this draft, keep saved pronunciation" className="text-xs text-muted-foreground underline px-1" onClick={()=>clearEntered([draftKey])}>Undo edit</button>}
      </div>
      {invalidIpa&&<p className="text-xs text-destructive" role="alert">This IPA contains unsupported symbols. Edit it before trying or copying it.</p>}
      {row.count>1&&<div className="flex flex-wrap items-center gap-1.5 text-xs">
        <button type="button" className={button} disabled={!!applying||!!regenActive} title={candidate?candidate.source:'Enter a valid reading, or copy the actual word audio'} onClick={()=>{
          if(!candidate||invalidIpa){
            if(estimated&&!entered){chooseMode(draftKey,'ipa');setDrafts(old=>({...old,[draftKey]:estimated}));}
            setStatus('No reusable valid IPA or respelling. Edit the IPA field, or use Copy word audio to capture the actual pronunciation.');
            return;
          }
          setCopiedReading({...candidate,word:row.word,sourceKey:occurrenceKey(verse),reference:displayRef(verse)});
          setStatus('Copied '+row.word+' from '+displayRef(verse)+'. Navigate to another occurrence and paste the pronunciation.');
        }}><Copy className="w-3.5 h-3.5"/>Copy pronunciation</button>
        {!candidate&&!copied&&<span className="text-muted-foreground">No reusable IPA yet. Enter a reading or copy the word audio instead.</span>}
        {copied&&<>
          <span className="text-muted-foreground">{copied.reference} · {copied.source}: {copied.mode==='original'?'original spelling':copied.value}</span>
          <button type="button" className={button} disabled={copied.sourceKey===occurrenceKey(verse)||!!applying||!!regenActive} onClick={()=>pasteReading(row,[verse],copied)}>Paste to this occurrence</button>
          <button type="button" className={button} disabled={!unreviewedTargets.length||!!applying||!!regenActive} onClick={()=>{
            if(window.confirm('Copy this reading to '+unreviewedTargets.length+' unreviewed occurrences of '+row.word+' as drafts? Existing approvals and drafts will be retained.'))pasteReading(row,unreviewedTargets,copied);
          }}>Paste to all unreviewed ({unreviewedTargets.length})</button>
          <button type="button" className="text-muted-foreground underline" onClick={()=>setCopiedReading(null)}>Clear copy</button>
        </>}
      </div>}
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={button} disabled={!!applying||!!regenActive} onClick={()=>{player.stop();setClipSelection({source:verse,target:null});}}><AudioLines className="w-3.5 h-3.5"/>Copy word audio</button>
        {clipSelection?.source?.auditWord===row.word&&occurrenceKey(clipSelection.source)!==occurrenceKey(verse)&&<button type="button" className={button} disabled={!!applying||!!regenActive} onClick={()=>{player.stop();setClipSelection(old=>({...old,target:verse}));}}>Paste word audio here</button>}
      </div>
      <details className="audit-word-options">
        <summary>More word options</summary>
        <div className="mt-2 space-y-2">
          <p>{row.count.toLocaleString()} {row.count===1?'occurrence':'occurrences'} in {row.verseCount.toLocaleString()} {row.verseCount===1?'recording':'recordings'}{verseStatus(row,marks[row.word],verse.ref)?' · '+verseStatus(row,marks[row.word],verse.ref):''}</p>
          <div className="flex flex-wrap items-center gap-1.5 text-foreground">
            <button type="button" className={passButton} disabled={!ready} onClick={()=>passWordInVerse(row,verse)}>Pass this word in verse</button>
            {!extra&&<button type="button" className={passButton} disabled={!ready||hastBackgroundActive&&row.refs.some(v=>batchLocked(v.ref))} title="Pass this word throughout the Bible, including occurrences outside the current filters" onClick={()=>approveAll(row)}>Pass all verses (Bible-wide)</button>}

            <button type="button" className={mode==='original'?primaryButton:button} aria-pressed={mode==='original'} onClick={()=>setMode('original')}>Original spelling</button>
            <button type="button" className={mode==='convert'?primaryButton:button} aria-pressed={mode==='convert'} onClick={()=>setMode('convert')}>Convert respell to IPA</button>
          </div>

        </div>
      </details>
      </fieldset>
    </div>;
  };

  const renderPlayerNavigation=(anchor,unit,sharedMode,unitNav,matchedUnitPosition)=>{
    if(!anchor||anchor.extra)return null;
    const {row,index}=anchor;
    const eligible=filteredWordIndices(row),scope=scopedIndices(row);
    const position=wordPositionInFilter(row,index),stable=auditScopedPosition(row.refs,index,scope);
    const neighbours=auditOccurrenceNeighbours(row.refs,scope,eligible,index);
    const queueLocked=player.queue?.active&&active?.auditWord===row.word;
    const disabled=!!applying||!!regenActive;
    const navigate=(target,backward)=>{
      if(target==null)return;
      if(sharedMode)navigateSharedOccurrence(row,target,unit,backward);
      else navigateVerse(row,target,backward);
    };
    const detail='Original occurrence position for '+row.word+' · '+position.occurrences.toLocaleString()+' matching review filter'+(position.outsideFilter?' · revisiting reviewed occurrence':'');
    const versePosition=sharedMode&&unitNav.index>=0?auditCounterText(unitNav.index+1,scopeUnits.length):auditCounterText(stable.verse,stable.verses);
    return <div className="audit-header-navigation" role="group" aria-label="Word, verse and occurrence navigation">
      {renderWordNavigation(row,unit,sharedMode,index)}
      <AuditNavigator label={unit.verse>0?'Verse':'Section'} position={versePosition}
        previous={sharedMode&&unitNav.index>=0?unitNav.previous:neighbours.previousVerse}
        next={sharedMode&&unitNav.index>=0?unitNav.next:neighbours.nextVerse}
        disabled={disabled} nextLocked={!!queueLocked}
        onPrevious={()=>sharedMode&&unitNav.index>=0?moveSharedUnit(unitNav.previous,true):navigate(neighbours.previousVerse,true)}
        onNext={()=>sharedMode&&unitNav.index>=0?moveSharedUnit(unitNav.next):navigate(neighbours.nextVerse,false)}
        detail={sharedMode?'Original search scope · '+matchedUnits.length.toLocaleString()+' matching review filter':position.verses.toLocaleString()+' recordings matching review filter'}/>
      <AuditNavigator label="Occurrence" position={auditCounterText(stable.occurrence,stable.occurrences)}
        previous={neighbours.previousOccurrence} next={neighbours.nextOccurrence}
        disabled={disabled} nextLocked={!!queueLocked}
        onPrevious={()=>navigate(neighbours.previousOccurrence,true)} onNext={()=>navigate(neighbours.nextOccurrence,false)} detail={detail}/>
    </div>;
  };

  const renderReviewGroup=(group,shared=false)=>{
    const {unit,cards,key}=group,anchor=selectAuditNavigationAnchor(cards,reviewTarget);
    const existingKeys=existingReviewKeys(unit.ref);
    const isPlaying=playingGroup?.key===key&&active?.ref===unit.ref;
    const gate=isPlaying&&player.queue?.awaitingReview&&!sectionMode;
    const queueWord=gate?active.auditWord:null;
    const unitProgress=unitReviewProgress(unit,marks);
    const localWord=anchor?unitProgress.byWord.get(anchor.row.word):null;
    const currentOccurrence=anchor?anchor.row.refs[anchor.index]:null;
    const localDecision=currentOccurrence?unitProgress.decisions.get(anchor.row.word+'#'+currentOccurrence.occurrence):null;
    const unitName=unit.verse>0?'Verse':'Section';
    const unitDone=unitProgress.total-unitProgress.remaining;
    const pendingVerification=verificationRefs.has(unit.ref);
    const unitLabel=pendingVerification?'Verification pending':unitProgress.total&&unitDone===unitProgress.total
      ?unitName+(unitProgress.fixes?' reviewed':' approved')
      :unitDone?unitName+' '+unitDone+'/'+unitProgress.total+' reviewed':unitName+' not reviewed';
    const unitStatusClass=!pendingVerification&&unitDone===unitProgress.total&&unitProgress.total?'audit-count-pass':'audit-count-left';
    const localLabel=localWord&&(!localWord.remaining
      ?localWord.fixes?(localWord.passed?'Reviewed here':'Fixed here'):'Passed here'
      :localWord.total===1?'Not reviewed here':(localWord.total-localWord.remaining)+'/'+localWord.total+' reviewed here');
    const localStatusClass=localWord&&!localWord.remaining?(localWord.fixes?'audit-count-fix':'audit-count-pass'):'audit-count-left';
    const currentApproval=approvalPlans.get(unit.ref);
    const flaggedApproval=flaggedApprovalPlans.get(unit.ref);
    const approvalDisabled=batchLocked(unit.ref)||!!regenerated[unit.ref]||pendingEdits(unit).rows.length>0||timingDirty(unit)||sectionMode&&(player.state.row?.ref!==unit.ref||player.state.phase!=='ready'||!player.state.recording||pendingCorrections(unit).length>0)||!canApproveAuditUnit({ready,applying,regenerating:regenActive,unit,plan:currentApproval,playback:player.state});
    const approvalBlockReason=!currentApproval?'Unable to match the full verse inventory.':batchLocked(unit.ref)?'Waiting for batch regeneration.':regenerated[unit.ref]||pendingEdits(unit).rows.length||timingDirty(unit)?'Push or discard pending pronunciation or timing edits first.':applying||regenActive?'Wait for the current manual operation.':sectionMode&&(player.state.row?.ref!==unit.ref||player.state.phase!=='ready'||!player.state.recording)?'Play the saved recording first.':isPlaying&&(player.state.trial||player.state.phase==='loading')?'Wait for the saved recording, not an unpushed trial.':'';
    const tally=anchor?(counts.get(anchor.row.word)||{passed:0,fixes:0,remaining:anchor.row.count}):null;
    const ipaJob=ipaJobsByGroup.get(key);
    const queueUnits=anchor&&!anchor.extra&&!selectedUnit?matchingVerses(anchor.row):[];
    const unitNav=scopeUnits.length?unitNeighbours(unit):{index:-1};
    const unitNavigation=!wordByWord&&!singleWordBrowse&&(hasUnitSearch||readingOrder||!!selectedUnit)&&unitNav.index>=0&&scopeUnits.length>1;
    const matchedUnitPosition=matchedUnitPositions.get(unit.ref);
    const anchorPosition=anchor?wordPositionInFilter(anchor.row,anchor.index):null;
    // The navigation cursor is also used to select ordinary matching units.
    // Only label a deliberate revisit when the actual target is excluded.
    const outsideFilter=!sectionMode&&(!!(anchor&&!anchor.extra&&anchorPosition?.outsideFilter)||isAuditOutsideFilter(revisit,unit.ref,anchor?.row.word,anchorPosition,navigationRefs));
    const navigation=sectionMode?null:renderPlayerNavigation(anchor,unit,!!(selectedUnit||readingOrder||unitNavigation),unitNav,matchedUnitPosition);
    const summary=anchor&&<div className="audit-summary" aria-label={anchor.row.word+' review progress'}>
      {ready&&localWord&&<span className={'audit-count-chip '+localStatusClass} title={anchor.row.word+': '+localWord.passed+' passed, '+localWord.fixes+' fixed, '+localWord.remaining+' not reviewed in this '+unitName.toLowerCase()}>{localLabel}</span>}
      {ready&&localWord?.total>1&&<span className={'audit-count-chip '+(localDecision==='pass'?'audit-count-pass':localDecision==='fix'?'audit-count-fix':'audit-count-left')} title="Saved decision for the selected individual occurrence">{'#'+currentOccurrence.occurrence+' '+(localDecision==='pass'?'passed':localDecision==='fix'?'fixed':'not reviewed')}</span>}
      {anchor.extra&&<span className="audit-count-chip audit-count-occurrence">Outside filter</span>}
      <span className="audit-progress-scope" title="These passed, fixed and remaining counts cover this word throughout the Bible, not only the filtered results">Bible-wide ({anchor.row.count.toLocaleString()} total):</span>
      <span className="audit-count-chip audit-count-pass">{tally.passed.toLocaleString()} passed</span>
      <span className="audit-count-chip audit-count-fix">{tally.fixes.toLocaleString()} fixed</span>
      <span className="audit-count-chip audit-count-left">{tally.remaining.toLocaleString()} left</span>
      {(show==='all'||revisit)&&tally.remaining===0&&<span className={tally.passed===anchor.row.count?'audit-decision audit-decision-pass':'audit-decision audit-decision-fix'}>{tally.passed===anchor.row.count?'All passed':'All reviewed'}</span>}
    </div>;
    const referenceOptions=!sectionMode&&(singleWordBrowse||wordByWord)&&anchor?matchingVerses(anchor.row):[];
    if(anchor&&referenceOptions.length&&!referenceOptions.some(v=>v.ref===unit.ref))referenceOptions.unshift(anchor.row.refs[anchor.index]);
    const referenceSelector=referenceOptions.length>1?<span className="audit-reference-picker">
      <span aria-hidden="true">{displayRef(unit)}</span><ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true"/>
      <select className="audit-reference-select" aria-label="Jump to matching verse or section" title={'Current reference: '+displayRef(unit)+' — jump to another match'} value={unit.ref} onChange={e=>{
        const index=anchor.row.refs.indexOf(referenceOptions.find(v=>v.ref===e.target.value));
        if(index>=0)navigateVerse(anchor.row,index);
      }}>{referenceOptions.map(v=><option key={v.ref} value={v.ref}>{displayRef(v)}</option>)}</select>
    </span>:null;
    const queueLabel='Play all '+queueUnits.length+' '+(queueUnits.every(v=>v.verse>0)?'verses':'recordings');
    const headerControls=<>
      {batchLocked(unit.ref)&&<span className="audit-count-chip audit-count-left">Awaiting batch regeneration</span>}
      {ready&&unitProgress.total>0&&<span className={'audit-count-chip audit-unit-review-status '+unitStatusClass} title={unitProgress.passed+' passed, '+unitProgress.fixes+' fixed, '+unitProgress.remaining+' not reviewed out of '+unitProgress.total+' printed word occurrences in this '+unitName.toLowerCase()}>{!pendingVerification&&unitDone===unitProgress.total&&<Check className="h-3 w-3" aria-hidden="true"/>}{unitLabel}{!pendingVerification&&unitProgress.fixes>0&&unitDone===unitProgress.total?' · '+unitProgress.fixes+' fixed':''}</span>}
      {ready&&unitProgress.total>0&&<div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums" aria-label="Whole recording review counts"><span className="font-medium">{unitName}:</span><span className="audit-count-chip audit-count-pass">{unitProgress.passed.toLocaleString()} passed</span><span className="audit-count-chip audit-count-fix">{unitProgress.fixes.toLocaleString()} fixed</span><span className="audit-count-chip audit-count-left">{unitProgress.remaining.toLocaleString()} pending</span></div>}
      {anchor&&<span className="audit-summary-word" title="Current review word; its occurrence and Bible-wide totals are word-specific">{anchor.row.word}</span>}
      {sectionMode?<div className="audit-section-navigation" aria-label="Reading-order recording navigation">{recordingNavigation}</div>:navigation}
      {summary}
      {outsideFilter&&<span className="audit-count-chip audit-count-left" title="This item is outside the active review filter. Your saved decisions are retained; next continues through the filtered matches.">Outside filter</span>}
    </>;
    const savedTrial=regenerated[unit.ref];
    const reviewActions=<div className="audit-header-actions" role="group" aria-label="Playback and review actions">
      <button type="button" onClick={()=>{requestFocus({key,ref:unit.ref,kind:'play'});if(isPlaying&&player.state.trial)player.replayCurrent();else player.play(unit,{original:!!savedTrial});}} className={playButton} title={savedTrial?'Play the existing saved recording, not the trial':'Play only this '+(unit.verse>0?'verse':'section')+' (no automatic continuation)'}><Play className="h-3.5 w-3.5"/>{savedTrial?'Play saved recording':'Play '+(unit.verse>0?'verse':'section')}</button>
      {savedTrial?.url&&matchesCombinedTrial(savedTrial,pendingEdits(unit))&&<button type="button" className={playButton} disabled={!!regenActive||!!applying} title="Replay the existing trial from the beginning without generating audio or timestamps again" onClick={()=>replayTrial(unit,savedTrial)}><Play className="h-3.5 w-3.5"/>Replay trial</button>}
      {canPlayAllAuditVerses(queueUnits)&&<button type="button" className={playButton+' audit-action-play-all'} title={queueLabel+'; pause for review after each'} aria-label={queueLabel} onClick={()=>{requestFocus({ref:queueUnits[0]?.ref,word:anchor?.row.word,kind:'play'});player.playAll(queueUnits);}}><Play className="h-3.5 w-3.5"/>Play all {queueUnits.length}</button>}
      {ready&&unitProgress.total>0&&<button type="button" className={button+' audit-mark-later'} disabled={batchLocked(unit.ref)||!!applying||!!regenActive} aria-pressed={bookProgress.laterByUnit.get(unit.ref)===unitProgress.total} onClick={()=>toggleUnitLater(unit,unitProgress.total)}>{bookProgress.laterByUnit.get(unit.ref)===unitProgress.total?'Remove '+unitName.toLowerCase()+' later flags':'Review '+unitName.toLowerCase()+' later'}</button>}
      {!gate&&currentApproval&&<button type="button" title="Pass all eligible words in this recording; preserve existing fixes and later-review flags" className={passButton} disabled={batchLocked(unit.ref)||!ready||!!applying||!!regenActive||!!regenerated[unit.ref]||pendingEdits(unit).rows.length>0||timingDirty(unit)||isPlaying&&player.state.trial||!currentApproval.remaining} onClick={()=>approveWholeUnit(unit,currentApproval,anchor,false)}><Check className="w-4 h-4"/>{currentApproval.flagged?'Pass unflagged words':('Pass '+(unit.verse>0?'verse':'section'))}</button>}
      {currentApproval?.flagged>0&&<span className="text-xs text-muted-foreground">{currentApproval.flagged} marked for later — not completed until verified.</span>}
      {ready&&!currentApproval&&<button type="button" disabled className={approveButton} title="Unable to match the full verse inventory"><Check className="w-4 h-4"/>Approve all</button>}
      {ready&&approvalDisabled&&approvalBlockReason&&<span className="text-xs text-muted-foreground">{approvalBlockReason}</span>}
      {currentApproval&&<button type="button" onClick={()=>approveWholeUnit(unit,currentApproval,anchor)} disabled={approvalDisabled||(!sectionMode&&!currentApproval.remaining)} className={approveButton} title={approvalBlockReason||(currentApproval.flagged?'Approve all unflagged words; marked words remain pending':'Approve the remaining words in this recording')} aria-label={currentApproval.flagged?'Approve all except flagged words':currentApproval.total===1?'Approve word':'Approve all words'}><Check className="w-4 h-4"/>{currentApproval.remaining?(currentApproval.flagged?'Approve all except flagged ('+currentApproval.remaining+')':currentApproval.total===1?'Approve word':'Approve all ('+currentApproval.remaining+')')+(sectionMode?' & next':''):currentApproval.flagged?(sectionMode?'Leave flagged · next':'Unflagged words reviewed'):(sectionMode?'Reviewed · next':'All reviewed')}</button>}
      {flaggedApproval?.remaining>0&&<button type="button" className={button+' audit-mark-later'} disabled={approvalDisabled} title="Explicitly approve only the marked-for-later occurrences; preserve other pending words" onClick={()=>approveWholeUnit(unit,flaggedApproval,anchor)}><Check className="w-4 h-4"/>Approve flagged words ({flaggedApproval.remaining})</button>}
          {gate&&<>
            <button type="button" disabled={batchLocked(unit.ref)||!ready||!!applying||!!player.queue.unavailable||!!regenActive||!!regenerated[unit.ref]||pendingEdits(unit).rows.length>0||timingDirty(unit)} className={passButton} onClick={()=>continueQueue(true)}>{currentApproval?.flagged?'Pass unflagged words':'Pass this verse'} &amp; {player.queue.index+1===player.queue.total?'finish':'continue'}</button>
            <button type="button" disabled={!!applying} className={button} onClick={()=>continueQueue(false)}>Continue without approval</button>
          </>}
    </div>;
    return <VerseWordReviewGroup key={key} unit={unit} cards={cards} shared={shared}
      headerControls={headerControls} reviewActions={reviewActions} referenceSelector={referenceSelector} onPrepareRecording={player.prepare}
      recordingReviewStatus={auditRecordingReviewStatus({show:sectionMode?'all':show,ready,word:anchor?.row.word,occurrence:currentOccurrence?.occurrence,occurrenceCount:currentOccurrence?.occurrenceCount,decision:localDecision})}
      focusRequest={focusRequest&&(focusRequest.active?isPlaying:focusRequest.key?focusRequest.key===key:(!focusRequest.ref||focusRequest.ref===unit.ref)&&(!focusRequest.word||cards.some(c=>c.row.word===focusRequest.word)))?focusRequest:null}
      onFocusHandled={id=>setFocusRequest(current=>current?.id===id?null:current)}
      activePlayer={isPlaying?<RecordedVersePlayer player={player} inline selectedRow={unit} reviewSelection={{
        ref:unit.ref,candidates:playerReviewCandidates,existingKeys,onAdd:card=>addReviewWord(group,card)
      }}>
        {gate&&<p className="audit-queue-review-status" role="status">{player.queue.unavailable?'Recording unavailable. Continue without approval.':'Review '+queueWord+' in this verse before continuing.'}</p>}
      </RecordedVersePlayer>:null}
      wordIndex={wordIndex} marks={marks} existingKeys={existingKeys} draftModes={readingModes}
      showReviewDecisions={ready&&(sectionMode?['all','completed','later'].includes(readFilters.status):['all','later'].includes(show))} reviewReady={ready}
      onToggleLater={card=>toggleReviewLater(card.row,card.row.refs[card.index])}
      reopenDisabled={batchLocked(unit.ref)||!!applying||!!regenActive} onReopen={candidateKey=>reopenReview(unit,candidateKey)}
      onAdd={card=>addReviewWord(group,card)}
      busy={detecting} setBusy={setDetecting} revision={audioRevisions[unit.ref]} epoch={temporaryEpoch} scope={key}
      acoustic={ipaQueue.resultFor(ipaJob)}
      overrideEvidence={pushedOverrideEvidence[unit.ref]&&pushedOverrideEvidence[unit.ref].url===audioRevisions[unit.ref]?pushedOverrideEvidence[unit.ref]?.evidence:isPlaying&&!player.state.trial&&activeOverrideEvidence?.ref===unit.ref&&activeOverrideEvidence?.url===player.state.recording?.url&&(!audioRevisions[unit.ref]||audioRevisions[unit.ref]===activeOverrideEvidence.url)?activeOverrideEvidence.evidence:null}
      trialActive={isPlaying&&player.state.trial===true}
      trialCorrections={isPlaying&&player.state.trial&&regenerated[unit.ref]?.url===player.state.trialUrl?regenerated[unit.ref]?.corrections:undefined}
      autoInspect={autoAudioIpa} onFocus={()=>setIpaFocus(key)} onRetryIpa={()=>ipaQueue.retry(ipaJob?.key)}
      regeneration={regenerateControls(unit,anchor?.key,group)} renderEditor={(card,evidence,phase,acoustic,trialActive)=>renderWordEditor(card,anchor?.key,evidence,phase,acoustic,trialActive)}/>;
  };

  const sectionNavigation=<div className="audit-section-navigation" aria-label="Book and chapter navigation">
          <AuditNavigator label="Book" position={auditCounterText(currentBookPosition+1,bookChoices.length)} previous={currentBookPosition>0?bookChoices[currentBookPosition-1]:null} next={currentBookPosition>=0?bookChoices[currentBookPosition+1]:bookChoices[0]} disabled={!!applying||!!regenActive}
            onPrevious={()=>resetSection(()=>{setReadBook(bookChoices[currentBookPosition-1].abbr);setReadChapter('all');})}
            onNext={()=>resetSection(()=>{setReadBook((currentBookPosition>=0?bookChoices[currentBookPosition+1]:bookChoices[0]).abbr);setReadChapter('all');})} detail={selectedBook?.shortName||'Select a book'}/>
          <AuditNavigator label="Chapter" position={auditCounterText(chapterNumber>0?chapterNumber:0,selectedBook?.chapters||0)} previous={selectedBook&&chapterNumber>1?chapterNumber-1:null} next={selectedBook&&chapterNumber<selectedBook.chapters?(chapterNumber||0)+1:null} disabled={!!applying||!!regenActive}
            onPrevious={()=>resetSection(()=>{setReadBook(selectedBook.abbr);setReadChapter(String(chapterNumber-1));})}
            onNext={()=>resetSection(()=>{setReadBook(selectedBook.abbr);setReadChapter(String((chapterNumber||0)+1));})} detail="Move between chapters, including completed ones"/>
        </div>;
  const clearBlockingFilters=()=>sectionMode?resetSection(()=>{
    setReadFilters(old=>({...old,status:'all',section:'all',reference:'',exact:false}));
    setCategory('all');setExcludedCategories([]);
  }):changeView(()=>{
    setShow('all');setCategory('all');setExcludedCategories([]);setReference('');setSection('all');setSectionText('');
    setAfter('');setStartDraft('');setMatchWord(false);setMultiMode('auto');setPickedRef('');setWordCursor({word:'',index:0});setPage(0);
  });
  const recordingNavigation=<AuditNavigator label="Recording" position={auditCounterText(readScopeIndex+1,readScope.length)}
    previous={readPrevious} next={readNext} disabled={!!applying||!!regenActive}
    onPrevious={sectionPrevious} onNext={()=>sectionSelect(readUnits.findIndex(u=>u.ref===readNext?.ref),true)}
    detail={readUnits.length.toLocaleString()+' matching review filter · previous includes reviewed recordings'}/>;
  const overview=<>
      <header className="audit-heading">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">Word audit</h2>
          <p className="mt-1 text-sm text-muted-foreground">Review saved audio, test pronunciation changes and approve recordings for the reader.</p>
        </div>
        <div className="audit-tabs" aria-label="Word audit views">
          {[['review','Review',Headphones],['readthrough','Chapter / book',Play],['history','History & progress',History]].map(([value,label,Icon])=><button type="button" key={value} aria-pressed={auditTab===value} onClick={()=>{if(value===auditTab)return;changeView(()=>{setAuditTab(value);setHeard(new Set());setFlagged(new Set());setReadCursor('');setReadRevisit(false);});}} className={'audit-tab '+(auditTab===value?'audit-tab-selected':'')}><Icon className="h-4 w-4"/>{label}</button>)}
        </div>
      </header>
      <WordAuditProgress words={words} marks={marks} ready={ready}><AuditBookProgress progress={bookProgress} ready={ready} book={sectionMode?readBookInfo:null} chapter={readChapter} embedded/></WordAuditProgress>
      {ready&&bulkPlan&&<div className="audit-progress-card space-y-2">
        <h3 className="text-sm font-semibold">Bible-wide pronunciation batch</h3>
        {bulkPlan?<><p className="text-sm font-medium">{bulkReading.word} → {bulkReading.mode==='ipa'?'/'+bulkReading.value+'/':bulkReading.value}</p>
          <p className="text-xs tabular-nums">{bulkPlan.done.toLocaleString()} / {bulkPlan.total.toLocaleString()} occurrences fixed · {bulkPlan.remaining.length.toLocaleString()} recordings remaining</p>
          <progress className="audit-ipa-progress" max={Math.max(1,bulkPlan.total)} value={bulkPlan.done} aria-label="Bible-wide pronunciation batch progress"/>
          <div className="flex flex-wrap gap-2">{bulkPlan.remaining.length>0&&<button type="button" className={primaryButton} disabled={hastBackgroundActive||!!applying||!!regenActive} onClick={()=>openBulkTarget(bulkPlan,bulkPlan.remaining[0])}>Open next pending recording</button>}
          <button type="button" className={button} disabled={!!applying||!!regenActive} onClick={()=>saveBulkReading(null)}>Close batch view</button></div>
          <p className="text-xs text-muted-foreground">Every occurrence is included, even outside filters. The same word in one recording is tried together; each recording needs listening and checked timestamps before publishing.</p></>:<p className="text-xs text-muted-foreground">Enter IPA or a respelling in any word editor and choose Apply Bible-wide. Previous approvals can be reopened without replacing saved audio until the new take is pushed.</p>}
      </div>}
      <GroupedRpBatchControl disabled={!ready||!!applying||!!regenActive||hastBackgroundActive} onReview={async()=>{try{setRpQueueError('');const page=await base44.entities.GroupedRpBatchResult.filter({key:'grouped-rp-20270101-v1',status:'review'},{limit:500});const rows=Array.isArray(page)?page:page.items||[];resetSection(()=>{setRpReviewRefs(new Set(rows.map(r=>r.ref)));setAuditTab('readthrough');setReadBook('all');setReadChapter('all');setReadFilters({...DEFAULT_BOOK_FILTERS,status:'all'});setCategory('all');setExcludedCategories([]);});}catch(e){setRpQueueError(e.message);}}}/>
      {rpQueueError&&<p role="alert">{rpQueueError}</p>}
      {rpReviewRefs&&<div className="flex gap-2 items-center"><b>RP — Listening review: {units.filter(u=>rpReviewRefs.has(u.ref)&&unitReviewProgress(u,marks).remaining===0).length} / {rpReviewRefs.size} approved · {rpReviewRefs.size-units.filter(u=>rpReviewRefs.has(u.ref)&&unitReviewProgress(u,marks).remaining===0).length} pending</b><span className="text-xs text-muted-foreground">Audio replacement status is tracked separately above.</span><button className={button} onClick={()=>resetSection(()=>setRpReviewRefs(null))}>Exit RP review</button></div>}
      <details className="audit-progress-card space-y-2">
        <summary className="font-semibold">Common RP backtrack · {commonRp.totalWords.toLocaleString()} words</summary>
        <p className="text-xs tabular-nums">{commonRp.totalOccurrences.toLocaleString()} occurrences · {commonRp.summary.direct_rp} direct RP/standard UK · {commonRp.summary.existing_uk_reference+commonRp.summary.common_reference} British/common references · {commonRp.summary.derived} derived forms · {commonRp.summary.context_verified} context checked · {commonRp.summary.context} context pending · {commonRp.summary.retain_original} retain original · {commonRp.summary.absent} not in text</p>
        <p className="text-xs text-muted-foreground">Common British Received Pronunciation, not historical-only variants. References are not listening approvals; saved decisions, audio and timestamps are unchanged.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!ready||!!applying||!!regenActive} className={button} onClick={()=>changeView(()=>{setAuditTab('review');setCategory('custom');setCustom([...Object.entries(groupedRp.words).filter(([,e])=>e.count>0).map(([w])=>w),'ragged'].join(' '));setShow('all');setFind('');setReference('');setSection('all');setSectionText('');setExcludedCategories([]);setAfter('');setStartDraft('');setPickedRef('');setWordCursor({word:'',index:0});setPage(0);})}>Grouped RP review</button>
          {[['All scanned words',e=>e.count>0],['IPA references',e=>!!e.ipa||!!e.targets],['Context review',e=>e.kind==='context'],['Retain British original',e=>e.kind==='retain_original']].map(([label,predicate])=><button key={label} type="button" disabled={!ready||!!applying||!!regenActive} className={button} onClick={()=>changeView(()=>{setAuditTab('review');setCategory('custom');setCustom(Object.entries(commonRp.words).filter(([,e])=>predicate(e)).map(([w])=>w).join(' '));setShow('all');setFind('');setReference('');setSection('all');setSectionText('');setExcludedCategories([]);setAfter('');setStartDraft('');setPickedRef('');setWordCursor({word:'',index:0});setPage(0);})}>{label}</button>)}
        </div>
      </details>
      <button type="button" className={button+' audit-mark-later'} disabled={!ready||!!applying||!!regenActive} onClick={()=>changeView(()=>{setAuditTab('review');setShow('later');setCategory('all');setExcludedCategories([]);setFind('');setReference('');setSection('all');setSectionText('');setPickedRef('');setAfter('');setWordCursor({word:'',index:0});setPage(0);})}>Marked for later ({laterCount.toLocaleString()})</button>
      <div className="audit-sync"><span role="status">{syncStatus}</span><button type="button" className={button} onClick={retry}><RefreshCw className="w-3.5 h-3.5"/>Retry sync</button></div>
  </>;
  return (
    <section className="audit-workspace">
      <div className="audit-filter-card"><label className="audit-check"><input type="checkbox" checked={independentPreview} disabled={!!applying||!!regenActive} onChange={e=>setIndependentPreview(e.target.checked)}/> Independent GitHub worker (experimental preview)</label>{independentPreview&&<p className="text-xs">GitHub checks queued requests every five minutes; runner delays are possible. Push to reader uses the independent worker for verified recordings.</p>}{independentRequestId&&<p role="status" className="text-xs break-all">GitHub request ID: {independentRequestId}</p>}</div>
      {auditTab==='history'?<>{overview}
        <WordAuditHistory words={words} marks={marks} ready={ready} categoryOptions={categoryOptions.filter(([key])=>key!=='custom'||custom.trim())} selectCategory={selectHistoryCategory} excludedCategories={excludedCategories} excludedUnitRefs={excludedUnitRefs} onExclusionsChange={changeExclusions} exclusionPreview={exclusionPreview} onOpen={openSavedVerse}/>
      </>:<div className="audit-split">
        <aside className="audit-sidebar" aria-label="Audit progress and filters">
          {overview}
          {sectionMode?<>
      <div className="audit-filter-card space-y-3">
        <h3 className="font-semibold">Review in reading order</h3>
        <AuditBookFilters books={BIBLE_BOOKS} book={readBook} chapter={readChapter} filters={readFilters} category={category} custom={custom} categoryOptions={categoryOptions} excludedCategories={excludedCategories} exclusionPreview={exclusionPreview} busy={!!applying||!!regenActive}
          onChange={changeBookFilters} onBook={value=>resetSection(()=>{setReadBook(value);setReadChapter('all');})} onChapter={value=>resetSection(()=>setReadChapter(value))}
          onCategory={value=>resetSection(()=>setCategory(value))} onCustom={value=>resetSection(()=>setCustom(value))} onExclusions={value=>resetSection(()=>setExcludedCategories(value))}
          onReset={()=>resetSection(()=>{setReadFilters(DEFAULT_BOOK_FILTERS);setCategory('all');setCustom('');setExcludedCategories([]);setExclusionExceptions({});})}/>
        {ready&&<p className="text-xs tabular-nums text-muted-foreground"><b>{readCount.verses.toLocaleString()} / {readCount.totalVerses.toLocaleString()} Bible verses match</b> · {readCount.announcements.toLocaleString()} chapter announcements match.</p>}
        {ready&&filterDiagnosis&&<AuditFilterExplanation diagnosis={filterDiagnosis} busy={!!applying||!!regenActive} onClear={clearBlockingFilters} versesOnly={readCount.totalVerses>0&&readCount.verses===0} label="Relax filters · keep word search and selected book"/>}
        {sectionNavigation}
        <p className="text-xs text-muted-foreground">Playback waits for your approval or a manual Next after each recording.</p>
        <label className="audit-check"><input type="checkbox" checked={readAutoNext} onChange={e=>setReadAutoNext(e.target.checked)}/> Automatically play the next recording when I approve</label>
        <label className="audit-check"><input type="checkbox" checked={autoAudioIpa} onChange={e=>setAutoAudioIpa(e.target.checked)}/> Auto-analyse current recording</label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={playButton} disabled={!readUnits.length||!!applying||!!regenActive} onClick={()=>sectionPlay(0)}>Play from beginning</button>
          <button type="button" className={playButton} disabled={!readCurrent||!!applying||!!regenActive} onClick={()=>readIndex<0?player.play(readCurrent):sectionPlay()}>Play from current</button>
          <button type="button" className={button} disabled={!readPrevious||!!applying||!!regenActive} onClick={sectionPrevious}>Previous</button>
          <button type="button" className={button} disabled={!readNext||!!applying||!!regenActive} onClick={()=>sectionSelect(readUnits.findIndex(u=>u.ref===readNext.ref),true)}>Next (without approval)</button>
        </div>
        <label className="audit-field">Current recording {ready?' ('+auditCounterText(readScopeIndex+1,readScope.length)+')':' (loading…)'}<select className="audit-input" value={readCurrent?.ref||''} disabled={(!readDropdownUnits.length&&!readCurrent)||!!applying||!!regenActive} onChange={e=>{const i=readUnits.findIndex(u=>u.ref===e.target.value);if(i>=0)sectionSelect(i);}}>{!readCurrent&&<option value="">No current recording</option>}{readCurrent&&readIndex<0&&<option value={readCurrent.ref}>{displayRef(readCurrent)} · revisiting</option>}{readDropdownUnits.map(u=><option key={u.ref} value={u.ref}>{displayRef(u)}{heard.has(u.ref)?' · listened':''}{flagged.has(u.ref)?' · needs review':''}{auditRecordingComplete(bookProgress.byUnit.get(u.ref))?' · reviewed':bookProgress.byUnit.get(u.ref)?.verificationPending?' · verification pending':''}</option>)}</select></label>
        {readRevisit&&readCurrent&&readIndex<0&&<p className="text-xs text-muted-foreground">Revisiting a recording outside the current review filter. Next continues with matching recordings.</p>}
        {!ready?<p role="status" className="text-xs text-muted-foreground">Loading saved decisions…</p>:!readCurrent&&<div role="status" className="space-y-2">
          {readOverall.complete?<p className="text-sm font-semibold">Review complete — every recording in this selection is fully reviewed.</p>:readOverall.pending>0?<p className="text-sm font-semibold">{readUnits.length?'Reached the end of matching recordings.':'No recordings match these filters.'} Review is not finished: {readOverall.pending.toLocaleString()} recordings still need review, including {readOverall.pendingVerses.toLocaleString()} Bible verses.</p>:<p className="text-sm">No recordings are available in this selection.</p>}
          {readOverall.pending>0&&<button type="button" className={button} disabled={!!applying||!!regenActive} onClick={()=>resetSection(()=>{setReadFilters(old=>({...DEFAULT_BOOK_FILTERS,testament:old.testament}));setCategory('all');setCustom('');setExcludedCategories([]);})}>Review all remaining recordings</button>}
        </div>}
        {ready&&<div className="space-y-1">
          <p className="text-sm font-semibold">Overall review progress</p>
          <p className="text-xs tabular-nums">{readOverall.done.toLocaleString()} / {readOverall.total.toLocaleString()} recordings fully reviewed · {readOverall.pending.toLocaleString()} remaining</p>
          <progress className="audit-ipa-progress" max={Math.max(1,readOverall.total)} value={readOverall.done} aria-label="Overall review progress for selected book or chapter"/>
          <p className="text-xs text-muted-foreground">{readOverall.pendingVerses.toLocaleString()} verses still need review · {readOverall.later.toLocaleString()} recordings marked for later · {readOverall.excluded.toLocaleString()} pending recordings hidden by exclusions. Later and excluded counts may overlap. Filters do not change completion; every word occurrence must be reviewed and any pending verification resolved.</p>
        </div>}
        {ready&&<p className="text-xs text-muted-foreground">{readUnits.length.toLocaleString()} matching recordings · {readHeard} listened to completion · {readFlagged} flagged during this session in the current filter. Listening alone does not approve a recording.</p>}
        {readUnits.length>1000&&<p className="text-xs text-muted-foreground">The recording selector lists the current chapter; Previous and Next traverse the full filtered scope.</p>}
        <button type="button" className={approveButton} disabled={!ready||!!applying||!!regenActive||!readHeard||!!player.state.trial||player.state.phase==='loading'} onClick={()=>{
          const protectedRefs=new Set([...verificationRefs]);
          const plan=planListenedApproval(wordIndex,readUnits,heard,protectedRefs,marks);
          if(!plan){setStatus('Inventory mismatch; no approval saved.');return;}
          const {events,remaining,recordings}=plan;
          if(!events.length){setStatus('No new eligible occurrences to approve. Recordings with pending verification or later flags are not marked complete.');return;}
          if(!window.confirm('Approve '+remaining.toLocaleString()+' unreviewed word occurrences in '+recordings+' listened recordings? Unheard, flagged and unpushed recordings are excluded; existing fixes are retained.'))return;
          if(recordBatch(events)){
            player.stop();
            const updated=events.reduce((state,event)=>applyReviewEvent(state,{word:event.word,action:event.action,...event.payload}),marks);
            const affected=new Set(events.map(event=>event.payload.verse.ref));
            const completed=readUnits.filter(unit=>affected.has(unit.ref)&&unitReviewProgress(unit,updated).remaining===0);
            setStatus('Approved '+remaining.toLocaleString()+' occurrences. '+completed.filter(verseUnit).length+' verses newly completed; '+(affected.size-completed.length)+' recordings still need verification. Existing fixes retained.');
          }
        }}><Check className="h-4 w-4"/>Approve all listened recordings</button>
      </div>
          </>:<>
      <div className="audit-filter-card">
        <div className="audit-filter-header"><h3><Search className="h-4 w-4"/> Find words or verses</h3><div className="flex flex-wrap gap-2">        <button onClick={()=>changeView(()=>{setAfter('');setStartDraft('');setWordCursor({word:'',index:0});setFind('');setReference('');setSection('all');setSectionText('');setMatchWord(true);setMultiMode('auto');setCategory('all');setExcludedCategories([]);setShow('unmarked');setSort('auto');setPickedRef('');setPage(0);})} className={button}>Clear filters</button>
<button onClick={copyFixes} className={button}><Copy className="h-3.5 w-3.5"/>Copy Fix list</button></div></div>
        <div className="audit-search-grid">
        <label className="audit-field">Word or phrase
          <input value={find} onChange={e => changeView(()=>{ setFind(e.target.value);setWordCursor({word:'',index:0});setPickedRef('');setPage(0); })}
            placeholder="e.g. preserveth or Paul, Titus" type="search" className="audit-input" />
        </label>
        <label className="audit-field">Bible reference
          <input value={reference} onChange={e=>{player.stop();closeTemporaryReview();setRevisit(null);setReviewTarget(null);setReference(e.target.value);setWordCursor({word:'',index:0});setPickedRef('');setSort('auto');setRefIndex({});setPage(0);}} placeholder="e.g. Philemon 1:1" className="audit-input" />
        </label>
        </div>
        <div className="audit-word-start">
          <label className="audit-field" htmlFor="audit-start-word">Start at word (A–Z)</label>
          <div className="audit-start-input">
            <input id="audit-start-word" value={startDraft} onChange={e=>setStartDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();startWordReview();}}} placeholder="e.g. city" className="audit-input"/>
            <button type="button" className={primaryButton} onClick={startWordReview} title="Start alphabetical word review, keeping category and review status filters">Start</button>
          </div>
          <label className="audit-field audit-word-layout">Browse layout
            <select value={wordByWord?'word':'list'} onChange={e=>changeWordLayout(e.target.value)} className="audit-input">
              <option value="list">List words / verses</option><option value="word">One word at a time</option>
            </select>
          </label>
        </div>
        <div className="audit-inline-filters">
        <label className="audit-check">
          <input type="checkbox" checked={matchWord} onChange={e=>changeView(()=>{setMatchWord(e.target.checked);setWordCursor({word:'',index:0});setPickedRef('');setPage(0);})} /> Whole word
        </label>
        {searchTerms.length>1&&<label className="audit-field">Multiple-word matching
          <select value={multiMode==='phrase'?'phrase':'auto'} onChange={e=>changeView(()=>{setMultiMode(e.target.value);setWordCursor({word:'',index:0});setPickedRef('');setPage(0);})} className="audit-input">
            <option value="auto">All words in the same verse / section</option>
            <option value="phrase">Exact phrase</option>
          </select>
        </label>}
        </div>
        <div className="audit-filter-grid">
        <label className="audit-field">Show
          <select value={show} onChange={e => changeView(() => { setShow(e.target.value);setWordCursor({word:'',index:0}); setPage(0); })}
            className="audit-input">
            <option value="attention">Needs attention</option><option value="unmarked">Not fully reviewed</option>
            <option value="fix">Marked Fix</option>
            <option value="later">Marked for later</option>
            <option value="passed">Fully passed</option>
            <option value="partial">Partly reviewed</option>
            <option value="all">All words</option>
          </select>
        </label>
        <label className="audit-field">Category
          <select value={category} onChange={e => changeView(() => {setCategory(e.target.value);setAfter('');setStartDraft('');setWordCursor({word:'',index:0});setPage(0);})}
            className="audit-input">
            {categoryOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <AuditCategoryExclusions value={excludedCategories} onChange={changeExclusions} {...exclusionPreview}/>
        </div>
        <details className="audit-advanced" open={section!=='all'||!!sectionText||sort!=='auto'||undefined}>
          <summary><SlidersHorizontal className="h-4 w-4"/> More filters</summary>
          <div className="audit-filter-grid">
        <label className="audit-field">Spoken section
          <select value={section} onChange={e=>changeView(()=>{setSection(e.target.value);setWordCursor({word:'',index:0});setPickedRef('');setSort('auto');setRefIndex({});setPage(0);})} className="audit-input">
            {AUDIT_SECTIONS.map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="audit-field">Search section text
          <input value={sectionText} onChange={e=>changeView(()=>{setSectionText(e.target.value);setWordCursor({word:'',index:0});setPickedRef('');setSort('auto');setRefIndex({});setPage(0);})} placeholder="e.g. Chapter One" className="audit-input" />
        </label>
        <label className="audit-field">Sort
          <select value={searchTerms.length>1&&['az','count-desc','count-asc'].includes(sort)?'auto':sort} onChange={e => changeView(() => { setSort(e.target.value);setPickedRef('');setWordCursor({word:'',index:0}); setPage(0); })}
            className="audit-input">
            <option value="auto">Automatic (reading order for matching units)</option>
            <option value="reading">Reading order (every occurrence)</option>
            <option value="longest">Longest verse / section first</option>
            <option value="az" disabled={searchTerms.length>1}>A to Z</option>
            <option value="count-desc" disabled={searchTerms.length>1}>Most occurrences first</option>
            <option value="count-asc" disabled={searchTerms.length>1}>Fewest occurrences first</option>
          </select>
        </label>
          </div>
        </details>
      </div>
      {ready&&find.trim() && <p role="status" className="text-xs text-muted-foreground">{matchWord ? 'Exact word' : 'Partial word'} search for “{find.trim()}”: {filteredTotals.occurrences.toLocaleString()} matching {filteredTotals.occurrences===1?'occurrence':'occurrences'} across {filteredTotals.recordings.toLocaleString()} {filteredTotals.recordings===1?'verse or section':'verses or sections'} within the selected filters.{show==='unmarked'&&' Next skips passed or fixed occurrences. Previous deliberately reopens earlier items; counters retain their original positions.'}{searchTerms.length>1&&' Every searched word must have an eligible occurrence in the same verse or section.'}</p>}
      {ready&&filterDiagnosis&&<AuditFilterExplanation diagnosis={filterDiagnosis} busy={!!applying||!!regenActive} onClear={clearBlockingFilters} label="Relax filters · keep word search"/>}
      {ready&&termCounts.length>0&&<div className="audit-search-term-counts" aria-label="Matching occurrences for all searched words together">
        {termCounts.map(({term,count})=><span key={term} className={'audit-count-chip '+(count?'audit-count-occurrence':'audit-count-none')}><b>{term}</b> · {count?count.toLocaleString()+' '+(count===1?'occurrence':'occurrences'):'None'}</span>)}
      </div>}
      {category === 'custom' && <label className="audit-field audit-filter-card">Names or words (one per line, or separated by commas)
        <textarea value={custom} onChange={e=>changeView(()=>{setCustom(e.target.value);setWordCursor({word:'',index:0});setPickedRef('');setPage(0);})} rows={4} className="audit-input" />
      </label>}
      <div className="audit-ipa-queue">
        <label className="audit-check"><input type="checkbox" checked={reviewAutoNext} onChange={e=>setReviewAutoNext(e.target.checked)}/> Automatically play the next recording when I approve</label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="audit-check font-medium"><input type="checkbox" checked={autoAudioIpa} onChange={e=>setAutoAudioIpa(e.target.checked)}/><AudioLines className="h-4 w-4"/> Auto-analyse displayed verses</label>
          {ready&&autoAudioIpa&&ipaQueue.counts.total>0&&<span className="text-xs tabular-nums text-muted-foreground" role="status">{ipaQueue.counts.checked}/{ipaQueue.counts.total} checked · {ipaQueue.counts.detected} detected{ipaQueue.counts.unavailable?' · '+ipaQueue.counts.unavailable+' unavailable':''}</span>}
        </div>
        {ready&&autoAudioIpa&&ipaQueue.counts.total>0&&<progress className="audit-ipa-progress" max={ipaQueue.counts.total} value={ipaQueue.counts.checked} aria-label="Audio IPA analysis progress"/>}
        <p className="text-xs text-muted-foreground">Local audio analysis · first use downloads approximately 355 MB. No new audio is generated.</p>
        {ipaQueue.blocker&&autoAudioIpa&&<div className="flex flex-wrap items-center gap-2 text-xs text-destructive"><span>{ipaQueue.blocker}</span><button type="button" className={button} onClick={()=>ipaQueue.retry()}>Retry audio IPA queue</button></div>}
      </div>
      {ready&&filteredRefs&&matchedUnits.length>0&&<div className="audit-results-toolbar">
        <label className="audit-field flex-1">Matching verse or spoken section ({matchedUnits.length.toLocaleString()})
          <select value={singleWordBrowse?'browse':selectedUnit?.ref??'all'} onChange={e=>{player.stop();setRevisit(null);setReviewTarget(null);setPickedRef(e.target.value==='browse'?'':e.target.value);setWordCursor({word:'',index:0});if(e.target.value==='browse')setSort('auto');setPage(0);setRefIndex({});closeTemporaryReview();}} className="audit-input">
            {searchTerms.length===1&&referenceRefs===null&&<option value="browse">{browseReference?displayRef(browseReference)+' — browse word':'Browse word (previous / next)'}</option>}<option value="all">List all matching units</option>{selectedUnit&&!matchedUnits.some(u=>u.ref===selectedUnit.ref)&&<option value={selectedUnit.ref}>{displayRef(selectedUnit)} — reviewing</option>}{matchedUnits.map(u=><option key={u.ref} value={u.ref}>{displayRef(u)}</option>)}
          </select>
        </label>
      </div>}
          </>}
        </aside>
        <section className="audit-review-pane" aria-label="Word review area" aria-busy={!ready}>
          {ready&&<WordAudioClipPanel selection={clipSelection} onClose={()=>setClipSelection(null)}/>}
          {!ready?<div className="audit-filter-card" role="status"><p className="font-semibold">{words.length?'Loading saved review decisions…':status||'Loading Scripture inventory…'}</p><p className="text-sm text-muted-foreground">{words.length?syncStatus+' The review results will appear only after filters are ready.':'Preparing the word and occurrence inventory.'}</p>{words.length>0&&<button type="button" className={button} onClick={retry}>Retry sync</button>}</div>:sectionMode?<>
      <div className="audit-filter-card"><h3 className="font-semibold">Reading navigation</h3>{sectionNavigation}{!readCurrent&&recordingNavigation}</div>
      {status&&<p role="status" className="audit-notice">{status}</p>}
      {readCurrent&&reviewGroups.map(group=>renderReviewGroup(group,true))}
      {chapterAnchor&&<details className="audit-filter-card"><summary className="cursor-pointer font-medium">Chapter text · {chapterAnchor.book} {chapterAnchor.chapter||'opening'}</summary>
        <div className="space-y-2 mt-3">{chapterTextUnits.map(u=>{
          const p=bookProgress.byUnit.get(u.ref),done=p?p.total-p.remaining:0,later=bookProgress.laterByUnit?.get(u.ref)||0;
          const label=!ready?'Loading review':p?.verificationPending?'Verification pending':!done?'Not reviewed':done===p.total?(p.fixes?'Reviewed · '+p.fixes+' fixed':'Passed'):'Partly reviewed';
          const style=p?.verificationPending||!done?'audit-count-left':done===p?.total?(p.fixes?'audit-count-fix':'audit-count-pass'):'audit-count-occurrence';
          return <button type="button" key={u.ref} className={'block w-full text-left rounded-lg border p-2 '+(u.ref===readCurrent?.ref?'border-primary bg-primary/5':'border-border')} disabled={!!applying||!!regenActive} onClick={()=>sectionOpenUnit(u)}>
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground">{displayRef(u)} {heard.has(u.ref)?' · listened':''}</span><span className={'audit-count-chip '+style}>{label}{ready&&p?' · '+done+'/'+p.total:''}{later?' · '+later+' later':''}</span></div>
            <p className="audit-verse-text">{auditNotePilcrow(u)?'¶ ':''}{auditDisplayText(u.text)}</p>
          </button>;
        })}</div>
      </details>}
      {player.state.phase==='error'&&!player.state.trial&&<p role="alert">Recording unavailable. Use Next without approval, or retry playing the current recording.</p>}
          </>:<>
      {status && <p role="status" className="audit-notice">{status}</p>}
      <div className="audit-results-heading"><div><h3 className="text-base font-semibold">Review results</h3><p className="text-xs text-muted-foreground" aria-label="Complete filtered results">All filtered results: {filteredTotals.words.toLocaleString()} distinct {filteredTotals.words===1?'word':'words'} · {filteredTotals.occurrences.toLocaleString()} matching {filteredTotals.occurrences===1?'occurrence':'occurrences'} · {filteredTotals.recordings.toLocaleString()} {filteredTotals.recordings===1?'verse or section':'verses or sections'}</p>{selectedUnit&&<p className="text-xs text-muted-foreground">{includeReviewedUnit?'Revisiting:':'Selected '+(selectedUnit.verse>0?'verse':'section')+':'} {total.toLocaleString()} {readingOrder?(total===1?'occurrence':'occurrences'):(total===1?'distinct word':'distinct words')} shown in this unit</p>}</div><div className="audit-legend"><span><b>[ IPA ]</b> estimated from audio</span><span className="text-amber-700 dark:text-amber-300"><b>?</b> listen to confirm</span><span><b>/ IPA /</b> reference / saved</span><span><b>—</b> unavailable</span><span className="audit-override-tag audit-override-recorded">Custom saved</span></div></div>
      {selectedUnit&&reviewGroups.map(group=>renderReviewGroup(group,true))}
      {readingOrder&&<p className="text-xs text-muted-foreground">{sort==='longest'?'Longest first · printed word count, ties in Bible order.':'Reading order · every matching printed occurrence, including repeated words.'} Review filters apply to individual occurrences.</p>}
      {revisitedUnit&&navigationRefs!==null&&!navigationRefs.has(revisitedUnit.ref)&&<button type="button" className={button} onClick={()=>changeView(()=>{setPickedRef('all');setPage(0);})}>Back to filtered results</button>}

      <div className="space-y-3">
        {!selectedUnit&&reviewGroups.map(group=>renderReviewGroup(group))}
        {!selectedUnit&&!renderCards.length && words.length > 0 && <><p className="p-6 text-center text-sm text-muted-foreground">{wordByWord&&rows.length?'Reached the end of matching words.':'No matching words under the current filters.'}</p>{wordByWord?renderWordNavigation(null):singleWordBrowse&&browseRows.length===1?<button className={button+' audit-action-nav'} onClick={()=>{const row=browseRows[0],index=scopedIndices(row).at(-1);if(index!=null)navigateVerse(row,index,true);}}><ChevronLeft className="h-4 w-4"/>Previous occurrence</button>:scopeUnits.length>0?<button className={button+' audit-action-nav'} onClick={()=>moveSharedUnit(scopeUnits.at(-1),true)}><ChevronLeft className="h-4 w-4"/>Previous verse</button>:null}</>}
      </div>

      {!wordByWord&&<div className="audit-pagination">
        <button onClick={() => changeView(() => setPage(current - 1))} disabled={current === 0} className={button}>Previous</button>
        <span>Page {current + 1} of {pageCount} · {total.toLocaleString()} {readingOrder?(total===1?'occurrence':'occurrences'):(total===1?'distinct word':'distinct words')}{selectedUnit?' in selected unit':''}</span>
        <button onClick={() => changeView(() => setPage(current + 1))} disabled={current >= pageCount - 1} className={button}>Next</button>
      </div>}
          </>}
        </section>
      </div>}
    </section>
  );
}


