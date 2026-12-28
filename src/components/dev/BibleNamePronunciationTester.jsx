import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { getBibleData } from '@/lib/bibleCache';
import { BIBLE_BOOKS } from '@/lib/bibleData';
import { fetchChapterSync, resolveSubscript, resolveColophon, resolveEndMarker } from '@/lib/bibleApi';
import { loadOverrides } from '@/lib/bibleTextOverrides';
import { AUDIT_SECTIONS, matchesAuditReference, collectAuditUnits, readingAuditPage, matchesAuditSection, sectionTextMatches, orderedAuditMatches, matchesAuditPhrase, auditWordSearchTerms, matchesAuditWord, auditWordSearchRefs } from '@/lib/tts/verseIpaReview';
import { buildWordList, displayRef, occurrenceLabel, occurrenceKey, printedText, verseMark, verseStatus, reviewCounts, fixLines, planUnitApproval, unitReviewCandidates } from '@/lib/tts/wordAudit';
import { auditNoteUnits } from '@/lib/tts/auditNoteUnits';
import useRecordedVersePlayer from '@/hooks/useRecordedVersePlayer';
import useWordAuditReview from '@/hooks/useWordAuditReview';
import { rememberAuditRecording } from '@/lib/tts/offlineAudio';
import { buildWordClock } from '@/lib/tts/wordClock';
import categories from '@/lib/tts/auditCategories.json';
import { auditCategoryOptions as categoryOptions, createAuditCategoryMatcher, normalCategoryKey, validExcludedCategories } from '@/lib/tts/auditCategoryFilters';
import AuditCategoryExclusions from '@/components/dev/AuditCategoryExclusions';
import RecordedVersePlayer from '@/components/dev/RecordedVersePlayer';
import ReaderPushNotice from '@/components/dev/ReaderPushNotice';
import {combinedReviewCorrections,combinedRequest,changedVerse,groupReviewCards} from '@/lib/tts/auditCombinedReview';
import {retainPushCards,pushMethod} from '@/lib/tts/auditPushFeedback';
import VerseWordReviewGroup from '@/components/dev/VerseWordReviewGroup';
import WordIpaDetection from '@/components/dev/WordIpaDetection';
import WordAuditHistory, {WordAuditProgress} from '@/components/dev/WordAuditHistory';

const PAGE_SIZE = 20;
// A blob: URL, because iOS Safari and WKWebView often refuse to play data: audio.
const trialUrl = base64 => URL.createObjectURL(new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type: 'audio/mpeg' }));
const VIEW='kjb-word-audit-view-v2';
const dropOldStart=saved=>(saved&&saved.after==='abundantly'?{...saved,after:''}:saved)||{};
const readView=()=>{try{const saved=JSON.parse(localStorage.getItem(VIEW));return saved?dropOldStart(saved):{...dropOldStart(JSON.parse(localStorage.getItem('kjb-word-audit-view-v1')||'{}')),legacyPosition:true};}catch{return {};}};
const button = 'rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';
const matchesCategory = createAuditCategoryMatcher(categories);

export default function BibleNamePronunciationTester() {
  const [words, setWords] = useState([]);
  const {marks,ready,record,recordBatch,syncStatus,retry}=useWordAuditReview(words);
  const [auditTab,setAuditTab]=useState(()=>readView().auditTab==='history'?'history':'review');
  const [after, setAfter] = useState(()=>readView().legacyPosition&&readView().after==='abundantly'?'':(readView().after??''));
  const [show, setShow] = useState(()=>readView().show??'unmarked');
  const [category, setCategory] = useState(()=>readView().category??'all');
  const [excludedCategories, setExcludedCategories] = useState(()=>validExcludedCategories(readView().excludedCategories));
  const [custom, setCustom] = useState(()=>readView().custom??'');
  const [find, setFind] = useState('');
  const [reference,setReference]=useState('');
  const [section,setSection]=useState('all');
  const [sectionText,setSectionText]=useState('');
  const [matchWord, setMatchWord] = useState(true);
  const [multiMode,setMultiMode]=useState('auto');
  const [sort, setSort] = useState(()=>readView().sortMode===2?readView().sort??'auto':'auto');
  const [pickedRef,setPickedRef]=useState('');
  const [temporary,setTemporary]=useState({});
  const [temporaryEpoch,setTemporaryEpoch]=useState(0);
  const previousPlayedRef=useRef(null);
  const [trials, setTrials] = useState({});
  const [applying, setApplying] = useState('');
  const [pushFeedback,setPushFeedback]=useState({});
  const [regenerated,setRegenerated]=useState({});
  const [regenFeedback,setRegenFeedback]=useState({});
  const regenCache=useRef(new Map());
  const [detecting, setDetecting] = useState('');
  const [audioRevisions,setAudioRevisions]=useState({});
  const [page, setPage] = useState(()=>readView().legacyPosition&&readView().after==='abundantly'?0:(readView().page??0));
  const [refIndex, setRefIndex] = useState(()=>readView().readingOrderVersion===1?readView().refIndex??{}:{});
  const [drafts, setDrafts] = useState({});
  const [respells, setRespells] = useState({});
  const [readingModes,setReadingModes]=useState({});
  const [status, setStatus] = useState('Loading the PCE text…');
  const player = useRecordedVersePlayer('app');
  const cache = useRef(new Map());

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
    try { localStorage.setItem(VIEW, JSON.stringify({after,show,category,excludedCategories,custom,page,refIndex,auditTab,sort,sortMode:2,readingOrderVersion:1})); } catch {}
  }, [after,show,category,excludedCategories,custom,page,refIndex,auditTab,sort,words.length]);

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
  const categoryWords=useMemo(()=>words.filter(w=>matchesCategory(w,category,excludedCategories,customList)),[words,category,excludedCategories,customList]);
  const units=useMemo(()=>collectAuditUnits(words,BIBLE_BOOKS),[words]);
  const referenceRefs=useMemo(()=>{
    if(!reference.trim()&&!sectionText.trim()&&section==='all')return null;
    const refs=new Set();
    for(const v of units)if(matchesAuditSection(v.ref,sectionText.trim()&&section==='all'?'notes':section)&&matchesAuditReference(v,reference,BIBLE_BOOKS)&&sectionTextMatches(v,sectionText))refs.add(v.ref);
    return refs;
  },[units,reference,section,sectionText]);
  const sharedRefs = useMemo(()=>{
    const sameUnit=auditWordSearchRefs(categoryWords,searchTerms,matchWord,referenceRefs);
    if(searchTerms.length<2)return sameUnit;
    if(multiMode==='any'||(multiMode==='auto'&&(/[,;]/.test(find)||!matchWord)))return sameUnit;
    const phrase=new Set(units.filter(u=>sameUnit.has(u.ref)&&matchesAuditPhrase(u,find.replace(/[,;]+/g," "))).map(u=>u.ref));
    return multiMode==='phrase'||phrase.size?phrase:sameUnit;
  },[categoryWords,searchTerms,matchWord,referenceRefs,multiMode,find,units]);
  const readingOrder=sort==='reading'||(sort==='auto'&&sharedRefs!==null);
  const effectiveSort=sort==='auto'?'az':sort;
  const matchedUnits=useMemo(()=>orderedAuditMatches(units,sharedRefs),[units,sharedRefs]);
  const selectedUnit=sharedRefs&&pickedRef!=='all'?(matchedUnits.find(u=>u.ref===pickedRef)||matchedUnits[0]):null;
  const selectedUnitIndex=selectedUnit?matchedUnits.indexOf(selectedUnit):-1;
  const approvalTarget=selectedUnit||player.state.row;
  const approvalPlan=useMemo(()=>planUnitApproval(words,approvalTarget,marks),[words,approvalTarget,marks]);
  const coordinatedRefs=useMemo(()=>selectedUnit?new Set([selectedUnit.ref]):sharedRefs,[selectedUnit,sharedRefs]);
  const rows = useMemo(() => {
    const start = effectiveSort === 'az'&&!readingOrder ? after.trim().toLowerCase() : '';
    const term = find.trim().toLowerCase().replace(/[\u2019\u2018\u02bc]/g,"'").replace(/æ/g,'ae');
    const matched = categoryWords.filter(w => {
      // Search respects category and review status; only start position is bypassed.
      if (term && (!searchTerms.length||!matchesAuditWord(w,searchTerms,matchWord))) return false;
      if(coordinatedRefs && !w.refs.some(v=>coordinatedRefs.has(v.ref)))return false;
      if (!term && !referenceRefs && start && w.word.localeCompare(start) < 0) return false;
      if (readingOrder||show === 'all') return true;
      const tally = counts.get(w.word);
      if (show === 'fix') return (tally?.fixes || 0) > 0;
      if (show === 'passed') return tally?.passed === w.count;
      if (show === 'partial') return (tally?.passed || 0) + (tally?.fixes || 0) > 0 && (tally?.remaining ?? w.count) > 0;
      return (tally?.remaining ?? w.count) > 0;
    });
    // A–Z is the order the inventory is built in; the count orders rank the
    // heaviest (or lightest) words first, with ties kept alphabetical.
    return readingOrder||effectiveSort === 'az' ? matched : matched.sort((a,b)=> (effectiveSort === 'count-desc' ? b.count - a.count : a.count - b.count) || a.word.localeCompare(b.word));
  }, [categoryWords, after, show, counts, find, sort, matchWord, searchTerms, coordinatedRefs, referenceRefs, readingOrder, effectiveSort]);

  const orderedPage=useMemo(()=>readingOrder?readingAuditPage(rows,units,{refs:coordinatedRefs,marks,counts,show,page,pageSize:PAGE_SIZE}):null,[readingOrder,rows,units,coordinatedRefs,marks,counts,show,page]);
  const total=orderedPage?.total??rows.length;
  const pageCount=orderedPage?.pageCount??Math.max(1,Math.ceil(total/PAGE_SIZE));
  const current=orderedPage?.page??Math.min(page,pageCount-1);
  const visible=orderedPage?.visible??rows.slice(current*PAGE_SIZE,(current+1)*PAGE_SIZE).map(row=>({row,key:row.word,index:null}));

  const resolveIndex=(row,forced)=>{
    if(forced!==null&&forced!==undefined)return forced;
    const eligible=coordinatedRefs?row.refs.map((v,i)=>coordinatedRefs.has(v.ref)?i:-1).filter(i=>i>=0):null;
    const remembered=Math.min(refIndex[row.word]??(eligible?.[0]??0),row.refs.length-1);
    return eligible&&!eligible.includes(remembered)?eligible[0]:remembered;
  };
  const baseCards=visible.map(item=>({...item,index:resolveIndex(item.row,item.index)}));
  const presentKeys=new Set(baseCards.map(c=>c.row.word+'|'+occurrenceKey(c.row.refs[c.index])));
  const scopeKey=(unit,key)=>key+'|'+unit.ref;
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
  if(!selectedUnit&&player.state.row?.ref){
    for(const scope of Object.keys(temporary))if(scope.endsWith('|'+player.state.row.ref)&&!baseCards.some(c=>scope===scopeKey(c.row.refs[c.index],c.key)))rawRenderCards.push(...temporaryCards(scope));
  }
  const feedbackScope=JSON.stringify([auditTab,reference,section,sectionText,find,selectedUnit?.ref,pickedRef,page,show,category,excludedCategories,custom,after,sort,matchWord,multiMode,temporaryEpoch]);
  const renderCards=retainPushCards(rawRenderCards,pushFeedback,feedbackScope);
  const reviewGroups=groupReviewCards(renderCards,selectedUnit);
  const wordIndex=useMemo(()=>new Map(words.map(w=>[w.word,w])),[words]);
  const existingReviewKeys=ref=>new Set(renderCards.filter(c=>c.row.refs[c.index]?.ref===ref).map(c=>c.row.word+'|'+occurrenceKey(c.row.refs[c.index])));
  const playingGroup=selectedUnit?reviewGroups[0]:reviewGroups.find(g=>g.unit.ref===active?.ref&&g.cards.some(c=>c.row.word===active.auditWord))||reviewGroups.find(g=>g.unit.ref===active?.ref);
  const playerReviewUnit=playingGroup?.unit;
  const playerReviewCandidates=useMemo(()=>unitReviewCandidates(wordIndex,playerReviewUnit),[wordIndex,playerReviewUnit?.ref,playerReviewUnit?.text]);
  const pendingCorrections=(unit,preferred=null)=>combinedReviewCorrections(renderCards,unit.ref,drafts,respells,readingModes,preferred);
  const chooseMode=(key,mode)=>setReadingModes(old=>({...old,[key]:mode}));
  const clearEntered=keys=>{setReadingModes(old=>Object.fromEntries(Object.entries(old).filter(([k])=>!keys.includes(k))));setDrafts(old=>Object.fromEntries(Object.entries(old).filter(([k])=>!keys.includes(k))));setRespells(old=>Object.fromEntries(Object.entries(old).filter(([k])=>!keys.includes(k))));};
  const dismissPush=key=>setPushFeedback(old=>{const next={...old};delete next[key];return next;});
  const addTemporary=(scope,card)=>setTemporary(old=>({...old,[scope]:[...(old[scope]||[]).filter(x=>x.key!==card.key),card]}));
  const clearTemporary=scope=>setTemporary(old=>{const next={...old};delete next[scope];return next;});
  const removeTemporary=(scope,key)=>setTemporary(old=>({...old,[scope]:(old[scope]||[]).filter(x=>x.key!==key)}));
  const addReviewWord=(group,card)=>{
    if(!group||card.row.refs[card.index]?.ref!==group.unit.ref||existingReviewKeys(group.unit.ref).has(card.key))return;
    addTemporary(group.key,card);
  };

  const uniqueVerses=row=>row.refs.filter(v=>v.occurrence===1);
  const matchingVerses=row=>uniqueVerses(row).filter(v=>!coordinatedRefs||coordinatedRefs.has(v.ref));
  const navigateVerse = (row, index) => {
    if (!row.refs[index]) return;
    if(changedVerse(row.refs[resolveIndex(row,null)]?.ref,row.refs[index].ref))closeTemporaryReview();
    setPushFeedback(old=>Object.fromEntries(Object.entries(old).filter(([,f])=>f.card?.row.word!==row.word)));
    setRefIndex(prev => ({ ...prev, [row.word]: index }));
    if (active?.auditWord === row.word && !player.state.trial) {
      if(active.ref===row.refs[index].ref)return;
      if (player.queue?.active) {const queue=matchingVerses(row);player.playAll(queue,Math.max(0,queue.findIndex(v=>v.ref===row.refs[index].ref)));}
      else player.play(row.refs[index]);
    } else if (active?.auditWord === row.word) player.stop();
  };

  const mark = (row, verse, result, ipa = '', silent = false) => {
    if(!record(row.word,'occurrence',{verse:{ref:verse.ref,book:verse.book,chapter:verse.chapter,verse:verse.verse,occurrence:verse.occurrence,occurrenceCount:verse.occurrenceCount},result,ipa}))return false;
    if(!silent)setStatus(result === 'fix' ? 'Marked Fix for ' + occurrenceLabel(verse) : result === 'pass' ? 'Passed only ' + occurrenceLabel(verse) : 'Cleared ' + occurrenceLabel(verse));
    return true;
  };

  const approveVerse=(row,verse)=>{if(record(row.word,'versePass',{verse:{ref:verse.ref,book:verse.book,chapter:verse.chapter,verse:verse.verse}}))setStatus('Passed all occurrences of '+row.word+' in '+displayRef(verse)+'; saved fixes retained.');};
  const approveAll = row => {
    if(!record(row.word,'all',{}))return;
    setStatus('Passed all verses for ' + row.word + '; existing contextual Fix marks are retained.');
    if (active?.auditWord === row.word) player.stop();
  };

  const tryIpa = (row, verse, ipa) => {
    if (!ipa||applying) return;
    const draftKey=row.word+'|'+occurrenceKey(verse);
    dismissPush(draftKey);
    chooseMode(draftKey,ipa==='original:'?'original':'ipa');
    if(ipa!=='original:')setDrafts(old=>({...old,[draftKey]:ipa}));
    const preferred={word:row.word,occurrence:verse.occurrence,...(ipa==='original:'?{original:true}:{ipa})};
    const combined=pendingCorrections(verse,preferred);
    if(combined.length>1)return regenerateUnit(verse,combined);
    return player.playTrial(verse, async () => {
      let key = occurrenceKey(verse) + '|' + row.word + '|' + ipa;
      const cached=cache.current.get(key);
      // Try again requests a new recording; Replay trial is the cached playback.
      const response = await base44.functions.invoke('testPronunciation', { ref: verse.ref, text: verse.text, word: row.word, occurrence:verse.occurrence, ...(ipa==='original:'?{original:true}:{ipa}), ...(cached?.pendingToken?{action:'measure',audio:cached.audio,token:cached.pendingToken,parent:cached.parent}:{}) });
      const data = response.data ?? response;
      if (!data.audio) throw new Error(data.error || 'No audio returned');
      if (!data.token&&!data.pendingToken) throw new Error('IPA trial has no approval or pending timing token. Please retry.');
      if(ipa==='original:'&&!data.original)throw new Error('Original spelling trial was not accepted.');
      if(data.ipa && data.ipa!==ipa){key=occurrenceKey(verse)+'|'+row.word+'|'+data.ipa;setDrafts(p=>({...p,[row.word+'|'+occurrenceKey(verse)]:data.ipa}));}
      const url = cached?.pendingToken?cached.url:trialUrl(data.audio);
      const trial = {url, audio:data.audio, token:data.token, pendingToken:data.pendingToken, timingError:data.timingError, parent:data.parent, timing:data.timing};
      const evicted = !cache.current.has(key)&&cache.current.size >= 20 ? cache.current.keys().next().value : null;
      if (evicted) cache.current.delete(evicted);
      cache.current.set(key, trial);
      setTrials(prev => { const next = {...prev,[key]:trial}; if (evicted) delete next[evicted]; return next; });
      return trial;
    });
  };

  // Direct respelling is the default; optional conversion returns the IPA used.
  const tryRespell = (row, verse, respell, direct=true) => {
    if (!respell||applying) return;
    const draftKey = row.word + '|' + occurrenceKey(verse);
    dismissPush(draftKey);
    chooseMode(draftKey,direct?'direct':'convert');
    const preferred={word:row.word,occurrence:verse.occurrence,...(direct?{directRespell:respell}:{respell})};
    const combined=pendingCorrections(verse,preferred);
    if(combined.length>1)return regenerateUnit(verse,combined);
    return player.playTrial(verse, async () => {
      const previousKey=occurrenceKey(verse)+'|'+row.word+'|direct:'+respell;
      const cached=direct?cache.current.get(previousKey):null;
      const response = await base44.functions.invoke('testPronunciation', { ref: verse.ref, text: verse.text, word: row.word, occurrence: verse.occurrence, ...(direct ? {directRespell:respell} : {respell}), ...(cached?.pendingToken?{action:'measure',audio:cached.audio,token:cached.pendingToken,parent:cached.parent}:{}) });
      const data = response.data ?? response;
      if (!data.audio) throw new Error(data.error || 'No audio returned');
      if (direct ? data.directRespell!==respell : !data.ipa) throw new Error(data.error || 'The respelling produced no reading');
      if (!data.token&&!data.pendingToken) throw new Error('Respell trial has no approval or pending timing token. Please retry.');
      const key = occurrenceKey(verse) + '|' + row.word + '|' + (direct ? 'direct:'+data.directRespell : data.ipa);
      const trial = {url:cached?.pendingToken?cached.url:trialUrl(data.audio), audio:data.audio, token:data.token, pendingToken:data.pendingToken, timingError:data.timingError, parent:data.parent, timing:data.timing};
      cache.current.set(key, trial);
      setTrials(prev => ({...prev, [key]: trial}));
      if(!direct){setDrafts(p => ({...p, [draftKey]: data.ipa}));chooseMode(draftKey,'ipa');}
      return trial;
    });
  };

  const applyFix = async (row, verse, ipa, rowKey) => {
    const key = occurrenceKey(verse) + '|' + row.word + '|' + ipa;
    const trial = trials[key];
    if (!trial?.token || applying) return;
    const draftKey=row.word+'|'+occurrenceKey(verse);
    const position=renderCards.findIndex(c=>c.key===rowKey);
    const card=renderCards[position];
    const context={scope:feedbackScope,card,position,method:pushMethod(ipa)};
    const update=(phase,message)=>setPushFeedback(old=>({...old,[draftKey]:{...context,phase,message}}));
    if (!trial.timing || !buildWordClock(printedText(verse.text),trial.timing)) {
      update('error','Word timestamps could not be matched reliably. Retry the pronunciation before pushing.');
      return;
    }
    setApplying(key);
    update('pending','Pushing recording and word timestamps to reader…');
    try {
      const response = await base44.functions.invoke('testPronunciation', {action:'apply', ref:verse.ref, text:verse.text, word:row.word, occurrence:verse.occurrence, ...(ipa==='original:'?{original:true}:ipa.startsWith('direct:')?{directRespell:ipa.slice(7)}:{ipa}),
        audio:trial.audio, timing:trial.timing, token:trial.token, parent:trial.parent});
      const data = response.data ?? response;
      if (!data.url || data.ref !== verse.ref) throw new Error(data.error || 'Recording was not published');
      rememberAuditRecording(verse.ref,data.url);
      setAudioRevisions(prev=>({...prev,[verse.ref]:data.url}));
      const marked=mark(row,verse,'fix',ipa,true);
      clearEntered([draftKey]);
      update('success',marked?'Pushed to reader. Recording and measured word timestamps saved.':'Pushed to reader with measured timestamps. The local audit mark could not be saved; retry audit sync.');
      regenCache.current.delete(verse.ref);
      setRegenerated(prev=>{const next={...prev};delete next[verse.ref];return next;});
      for (const k of cache.current.keys()) if (k.startsWith(verse.ref+'#')) cache.current.delete(k);
      setTrials(prev => Object.fromEntries(Object.entries(prev).filter(([k])=>!k.startsWith(verse.ref+'#'))));
    } catch (e) {
      update('error',e.response?.data?.error || e.message || 'Could not push the recording. Try again.');
      cache.current.delete(key);
      setTrials(prev => {const next={...prev};delete next[key];return next;});
    } finally { setApplying(''); }
  };

  // A full-unit regeneration is a new listening trial, not a review decision.
  // The backend reuses the previous audit override map and signs the exact
  // audio and timings. The published take is never auto-approved here.
  const regenerateUnit=(unit,corrections=pendingCorrections(unit))=>{
    if(!unit||applying||(player.state.phase==='loading'&&player.state.trial))return;
    const ref=unit.ref,request=combinedRequest(corrections),requestKey=JSON.stringify(request),prior=regenCache.current.get(ref),cached=prior?.requestKey===requestKey?prior:null;
    setRegenFeedback(old=>({...old,[ref]:{phase:'pending',message:cached?.pendingToken?'Measuring word timestamps…':corrections.length?'Generating one take with '+corrections.length+' entered corrections…':'Regenerating with Ryan Dragon HD…'}}));
    return player.playTrial(unit,async()=>{
      try{
        const response=await base44.functions.invoke('testPronunciation',{ref,text:unit.text,...request,...(cached?.pendingToken?{action:'measure',audio:cached.audio,token:cached.pendingToken,parent:cached.parent}:{})});
        const data=response.data??response;
        if(!data.audio||(corrections.length?data.corrections?.length!==corrections.length:data.regenerate!==true)||(!data.token&&!data.pendingToken))throw new Error(data.error||'No regenerated recording returned.');
        const trial={url:cached?.pendingToken?cached.url:trialUrl(data.audio),audio:data.audio,token:data.token,pendingToken:data.pendingToken,parent:data.parent,timing:data.timing,timingError:data.timingError,request,requestKey,corrections:data.corrections||[]};
        if(!regenCache.current.has(ref)&&regenCache.current.size>=10){const evicted=regenCache.current.keys().next().value;regenCache.current.delete(evicted);setRegenerated(old=>{const next={...old};delete next[evicted];return next;});}
        regenCache.current.set(ref,trial);
        setRegenerated(old=>({...old,[ref]:trial}));
        setRegenFeedback(old=>({...old,[ref]:{phase:trial.pendingToken?'error':'success',message:trial.pendingToken?'Audio ready; retry timestamps before pushing.':(corrections.length?'Combined take ready: '+corrections.length+' corrections. Listen before pushing.':'Regenerated take ready. Listen and compare before pushing.')}}));
        return trial;
      }catch(e){
        setRegenFeedback(old=>({...old,[ref]:{phase:'error',message:e.response?.data?.error||e.message||'Regeneration failed.'}}));
        throw e;
      }
    });
  };
  const pushRegenerated=async (unit,rowKey)=>{
    const ref=unit.ref,trial=regenerated[ref];
    if(!trial?.token||applying||trial.requestKey!==JSON.stringify(combinedRequest(pendingCorrections(unit))))return;
    const position=renderCards.findIndex(c=>c.key===rowKey),card=renderCards[position];
    const update=(phase,message)=>{
      setRegenFeedback(old=>({...old,[ref]:{phase,message}}));
      if(card)setPushFeedback(old=>({...old,['combined|'+ref]:{scope:feedbackScope,position,card,method:'combined',phase,message}}));
    };
    if(!trial.timing||!buildWordClock(printedText(unit.text),trial.timing)){update('error','Word timestamps could not be matched reliably. Regenerate before pushing.');return;}
    setApplying('regenerate|'+ref);update('pending','Pushing regenerated recording and word timestamps…');
    try{
      const response=await base44.functions.invoke('testPronunciation',{action:'apply',...trial.request,ref,text:unit.text,audio:trial.audio,timing:trial.timing,token:trial.token,parent:trial.parent});
      const data=response.data??response;
      if(!data.url||data.ref!==ref)throw new Error(data.error||'Recording was not published.');
      rememberAuditRecording(ref,data.url);setAudioRevisions(old=>({...old,[ref]:data.url}));
      // A plain regeneration changes no review decisions. A combined take
      // records the precise normalized readings only after the audio is saved.
      const decisions=trial.corrections.map(c=>({word:c.word,action:'occurrence',payload:{verse:{ref,book:unit.book,chapter:unit.chapter,verse:unit.verse,occurrence:c.occurrence},result:'fix',ipa:c.reading}}));
      const marked=!decisions.length||recordBatch(decisions);
      clearEntered(trial.corrections.map(c=>c.word+'|'+ref+'#'+c.occurrence));
      for(const k of cache.current.keys())if(k.startsWith(ref+'#'))cache.current.delete(k);
      setTrials(old=>Object.fromEntries(Object.entries(old).filter(([k])=>!k.startsWith(ref+'#'))));
      regenCache.current.delete(ref);setRegenerated(old=>{const next={...old};delete next[ref];return next;});
      update('success',trial.corrections.length?'Pushed to reader. '+trial.corrections.length+' corrections and measured timestamps saved together.'+(marked?'':' Audit marks could not be queued; retry sync.'):'Pushed to reader. Regenerated Dragon HD recording and measured word timestamps saved; prior overrides retained.');
    }catch(e){
      regenCache.current.delete(ref);setRegenerated(old=>{const next={...old};delete next[ref];return next;});
      update('error',e.response?.data?.error||e.message||'Could not push regenerated recording.');
    }finally{setApplying('');}
  };
  const regenerateControls=(unit,rowKey)=>{
    const trial=regenerated[unit.ref],feedback=regenFeedback[unit.ref],pending=pendingCorrections(unit);
    const matchesTrial=trial?.requestKey===JSON.stringify(combinedRequest(pending));
    const noun=unit.verse>0?'verse':'section';
    return <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={!ready||!!applying||(player.state.phase==='loading'&&player.state.trial)} onClick={()=>regenerateUnit(unit)}>{trial?.pendingToken&&matchesTrial?'Retry regenerated timestamps':pending.length?'Regenerate '+noun+' with '+pending.length+' correction'+(pending.length===1?'':'s'):'Regenerate '+noun}</button>
        {trial&&<><button type="button" className={button} onClick={()=>player.playTrial(unit,async()=>trial)}>Replay regenerated take</button>
          <button type="button" className={button} disabled={!ready||!trial.token||!!applying||!matchesTrial} onClick={()=>pushRegenerated(unit,rowKey)}>{applying==='regenerate|'+unit.ref?'Pushing…':trial.corrections.length?'Push '+trial.corrections.length+' tested corrections to reader':'Push regenerated '+noun+' to reader'}</button></>}
      </div>
      {trial?.corrections.length>0&&<p className="text-xs text-muted-foreground">Tested together: {trial.corrections.map(c=>c.word+' #'+c.occurrence+' ('+(c.reading.startsWith('direct:')?c.reading.slice(7):c.reading==='original:'?'original spelling':c.reading)+')').join(' · ')}</p>}
      {trial&&!matchesTrial&&<p className="text-xs text-muted-foreground">Entered readings changed. Regenerate again before pushing.</p>}
      <ReaderPushNotice feedback={feedback} onDismiss={()=>{setRegenFeedback(old=>{const next={...old};delete next[unit.ref];return next;});dismissPush("combined|"+unit.ref);}}/>
    </div>;
  };

  const copyFixes = async () => {
    const lines = fixLines(marks);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setStatus('Copied ' + lines.length + ' contextual Fix marks');
    } catch { setStatus('Clipboard copy failed'); }
  };

  const changeView = callback => { player.stop(); closeTemporaryReview(); callback(); };
  const moveSharedUnit=index=>{
    const unit=matchedUnits[index];
    if(!unit)return;
    const wasPlaying=player.state.phase==='ready'&&!player.audioRef.current?.paused&&!player.state.trial;
    setPickedRef(unit.ref);setPage(0);setRefIndex({});closeTemporaryReview();
    if(wasPlaying)player.play(unit);else player.stop();
  };
  const approveWholeUnit=(advance=false)=>{
    if(!ready||!approvalTarget||!approvalPlan||applying||player.state.trial||player.state.phase==='loading')return;
    if(!recordBatch(approvalPlan.events))return;
    setStatus('Approved all '+approvalPlan.total+' word occurrences in '+displayRef(approvalTarget)+'; existing fixes retained.');
    if(advance&&selectedUnit&&selectedUnitIndex+1<matchedUnits.length)moveSharedUnit(selectedUnitIndex+1);
  };
  const approvalDisabled=!ready||!approvalPlan||!!applying||player.state.trial||player.state.phase==='loading';
  const selectHistoryCategory = React.useCallback((row,scope)=>matchesCategory(row,scope,excludedCategories,customList),[excludedCategories,customList]);
  const changeExclusions = value=>changeView(()=>{setExcludedCategories(value);setPage(0);});
  const openSavedVerse=(word,ref,occurrence)=>changeView(()=>{
    const row=words.find(w=>w.word===word);
    const index=row?.refs.findIndex(v=>v.ref===ref&&v.occurrence===occurrence);
    if(index==null||index<0)return;
    setAfter('');setFind('');setReference('');setSection('all');setSectionText('');setPickedRef('');setSort('auto');setExcludedCategories([]);setCategory('custom');setCustom(word);setShow('all');setPage(0);
    setRefIndex(prev=>({...prev,[word]:index}));setAuditTab('review');
  });

  const renderWordEditor=({row,index:orderedIndex,key:rowKey,extra,temporaryScope,temporaryKey}) => {
          const eligible=!readingOrder&&coordinatedRefs?row.refs.map((v,i)=>coordinatedRefs.has(v.ref)?i:-1).filter(i=>i>=0):null;
          const initialIndex = eligible?.[0] ?? 0;
          const remembered = Math.min(refIndex[row.word] ?? initialIndex, row.refs.length - 1);
          const index = orderedIndex??(eligible&&!eligible.includes(remembered)?initialIndex:remembered);
          const scope=eligible||null;
          const nextOccurrence=scope?scope[scope.indexOf(index)+1]:index+1<row.count?index+1:undefined;
          const prevOccurrence=scope?scope[scope.indexOf(index)-1]:index>0?index-1:undefined;
          const nextVerse=readingOrder?-1:row.refs.findIndex((v,i)=>i>index&&v.occurrence===1&&(!coordinatedRefs||coordinatedRefs.has(v.ref)));
          const prevVerse=readingOrder?-1:row.refs.findLastIndex((v,i)=>i<index&&v.occurrence===1&&v.ref!==row.refs[index].ref&&(!coordinatedRefs||coordinatedRefs.has(v.ref)));
          const verse = row.refs[index];
          const result = verseMark(marks[row.word], verse.ref,verse.occurrence)?.result;
          const draftKey = row.word + '|' + occurrenceKey(verse);
          const combinedPending=pendingCorrections(verse).length>1;
          const feedback=pushFeedback[draftKey]?.scope===feedbackScope?pushFeedback[draftKey]:null;
          const feedbackFor=method=>feedback?.method===method?feedback:null;
          const notice=method=><ReaderPushNotice feedback={feedbackFor(method)} onDismiss={()=>dismissPush(draftKey)}/>;
          const savedReading = verseMark(marks[row.word], verse.ref,verse.occurrence)?.ipa || '';
          const ipa = drafts[draftKey] ?? (savedReading.startsWith('direct:')||savedReading==='original:'?'':savedReading);
          const originalKey=occurrenceKey(verse)+'|'+row.word+'|original:';
          const respellValue=respells[draftKey] ?? (savedReading.startsWith('direct:')?savedReading.slice(7):'');
          const directKey=occurrenceKey(verse)+'|'+row.word+'|direct:'+respellValue;
          const trialKey = occurrenceKey(verse) + '|' + row.word + '|' + ipa.trim();
          const tally = counts.get(row.word) || { passed: 0, fixes: 0, remaining: row.count };
          const verseState = verseStatus(row, marks[row.word], verse.ref);
          const isActive = active?.auditWord === row.word && active.ref === verse.ref && (!readingOrder||active.occurrence===verse.occurrence);
          return (
            <div key={rowKey} className="min-w-0 space-y-2 rounded-lg border border-border bg-background p-3" aria-label={row.word+" pronunciation review"}>
              {extra&&<div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground">Temporary review · this occurrence only</span><button className={button} onClick={()=>removeTemporary(temporaryScope,temporaryKey)}>Remove</button></div>}
              <p className="text-sm font-semibold text-foreground">
                {readingOrder||selectedUnit||extra?printedText(verse.text).slice(verse.start,verse.end):row.word} <span className="font-normal text-muted-foreground">· {row.count.toLocaleString()} occurrences in {row.verseCount.toLocaleString()} verses · {tally.passed} passed · {tally.fixes} fix</span>
                {tally.remaining === 0
                  ? <span className="ml-2 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">Pass</span>
                  : <span className="font-normal text-muted-foreground"> · {tally.remaining} remaining</span>}
              </p>
              <p className="text-xs font-medium text-foreground" aria-live="polite">
                Verse {verse.verseIndex}/{row.verseCount} · {displayRef(verse)} · occurrence {verse.occurrence}/{verse.occurrenceCount}{(readingOrder||verse.occurrenceCount > 1) && (result === 'pass' ? ' ✓' : result === 'fix' ? ' (fix)' : '')} · overall {index+1}/{row.count}{verseState && ' · ' + verseState}{isActive && player.state.phase === 'loading' ? ' · Loading…' : ''}
              </p>
              <div className="flex flex-wrap gap-2">
                {!selectedUnit&&!extra&&<button onClick={() => player.playAll(matchingVerses(row))} className={button}>Play {sharedRefs?'matching':'all'} verses ({sharedRefs?matchingVerses(row).length:row.verseCount})</button>}
                {!readingOrder&&!selectedUnit&&!extra&&<><button disabled={prevOccurrence==null} onClick={() => navigateVerse(row, prevOccurrence)} className={button}>Previous occurrence</button>
                <button disabled={nextOccurrence==null} onClick={() => navigateVerse(row, nextOccurrence)} className={button}>Next occurrence</button>
                <button disabled={prevVerse<0} onClick={()=>navigateVerse(row,prevVerse)} className={button}>Previous verse</button>
                <button disabled={nextVerse<0} onClick={()=>navigateVerse(row,nextVerse)} className={button}>Next verse</button></>}
                <button onClick={() => mark(row, verse, 'pass')} disabled={!ready} className={button}>Pass occurrence</button>
                <button onClick={() => approveVerse(row,verse)} disabled={!ready} className={button}>Pass this verse</button>
                {!extra&&<button onClick={() => approveAll(row)} disabled={!ready} className={button}>Pass all verses</button>}
                <div className="flex flex-col gap-1">
                  <button onClick={() => applyFix(row, verse, ipa.trim(),rowKey)} disabled={!ready || !trials[trialKey]?.token || !!applying || combinedPending} className={button}>{applying === trialKey ? 'Pushing…' : feedbackFor('ipa')?.phase==='success'?'Pushed to reader ✓':'Apply fix to reader'}</button>
                  {notice('ipa')}
                </div>
                {result && result !== 'unmarked' && <button onClick={() => mark(row, verse, 'unmarked')} disabled={!ready} className={button}>Clear occurrence mark</button>}
              </div>
              <div className="flex flex-wrap gap-2">
                <input aria-label={'IPA to try for ' + row.word + ' in ' + displayRef(verse)} placeholder="IPA to try" value={ipa}
                  onChange={e => {setDrafts(p => ({ ...p, [draftKey]: e.target.value }));chooseMode(draftKey,'ipa');}}
                  className="w-full max-w-[24rem] min-w-0 rounded-lg border border-border bg-background px-2 py-1 text-sm" />
                <button onClick={() => tryIpa(row, verse, ipa.trim())} disabled={!ipa.trim() || (player.state.phase === 'loading' && player.state.trial)} className={button}>{trials[trialKey]?.pendingToken?'Retry IPA timestamps':'Try IPA'}</button>
                <button onClick={()=>tryIpa(row,verse,'original:')} disabled={player.state.phase==='loading'&&player.state.trial} className={button}>{trials[originalKey]?.pendingToken?'Retry original timestamps':'Try original spelling (no IPA)'}</button>
                {trials[originalKey]&&<button onClick={()=>player.playTrial(verse,async()=>trials[originalKey])} className={button}>Replay original spelling trial</button>}
                {(trials[originalKey]||feedbackFor('original'))&&<div className="flex flex-col gap-1"><button onClick={()=>applyFix(row,verse,'original:',rowKey)} disabled={!ready||!trials[originalKey]?.token||!!applying||combinedPending} className={button}>{applying===originalKey?'Pushing…':feedbackFor('original')?.phase==='success'?'Pushed to reader ✓':'Apply original spelling'}</button>{notice('original')}</div>}
                {trials[trialKey] && <button type="button" onClick={()=>player.playTrial(verse, async()=>trials[trialKey])} className={button}>Replay trial</button>}
                {trials[trialKey] && <span className="self-center text-xs text-muted-foreground">{trials[trialKey]?.pendingToken?'Audio ready; timestamps pending. Retry IPA timestamps before applying.':'Trial ready. Replay trial uses the shared recording player. “Play verse” plays the saved recording.'}</span>}
              </div>
              <div className="flex flex-wrap gap-2">
                <input aria-label={'Respell to try for ' + row.word + ' in ' + displayRef(verse)} placeholder="Respell to try, e.g. mel-KIZ-uh-dek"
                  value={respellValue}
                  onChange={e => {setRespells(p => ({ ...p, [draftKey]: e.target.value }));chooseMode(draftKey,'direct');}}
                  className="w-full max-w-[24rem] min-w-0 rounded-lg border border-border bg-background px-2 py-1 text-sm" />
                <button onClick={() => tryRespell(row, verse, respellValue)}
                  disabled={!respellValue.trim() || (player.state.phase === 'loading' && player.state.trial)} className={button}>{trials[directKey]?.pendingToken?'Retry respell timestamps':'Try respell'}</button>
                <button onClick={() => tryRespell(row, verse, respellValue, false)}
                  disabled={!respellValue.trim() || (player.state.phase === 'loading' && player.state.trial)} className={button}>Convert to IPA and try</button>
                {trials[directKey] && <button type="button" onClick={()=>player.playTrial(verse,async()=>trials[directKey])} className={button}>Replay respell</button>}
                {(trials[directKey]||feedbackFor('respell'))&&<div className="flex flex-col gap-1"><button type="button" onClick={()=>applyFix(row,verse,'direct:'+respellValue,rowKey)} disabled={!ready||!trials[directKey]?.token||!!applying||combinedPending} className={button}>{applying===directKey?'Pushing…':feedbackFor('respell')?.phase==='success'?'Pushed to reader ✓':'Apply respell to reader'}</button>{notice('respell')}</div>}
                {trials[directKey]?.pendingToken&&<span className="self-center text-xs text-muted-foreground">Audio ready. Retry respell timestamps before applying.</span>}
                <span className="self-center text-xs text-muted-foreground">Try respell sends the spelling exactly as entered. All trials measure word timestamps for the highlight preview.</span>
              </div>
              {isActive && player.state.trial && player.state.phase === 'loading' && <p role="status" className="text-sm">Preparing trial…</p>}
              {isActive && player.state.trial && player.state.message && <p role="alert" className="text-sm font-medium text-destructive">{player.state.message}</p>}
              {<WordIpaDetection key={draftKey} word={row.word} verse={verse} busy={detecting} setBusy={setDetecting} revision={audioRevisions[verse.ref]} onUseIpa={value=>{setDrafts(p=>({...p,[draftKey]:value}));chooseMode(draftKey,'ipa');}} />}
            </div>
          );
  };


  const renderReviewGroup=(group,shared=false)=>{
    const {unit,cards,key}=group;
    const anchor=cards.find(c=>!c.extra)||cards[0];
    const existingKeys=existingReviewKeys(unit.ref);
    return <VerseWordReviewGroup key={key} unit={unit} cards={cards} shared={shared}
      playback={!shared&&<div className="flex flex-wrap gap-2">
        <button type="button" onClick={()=>player.play(unit)} className={button}>Play / replay original recording</button>
      </div>}
      wordIndex={wordIndex} marks={marks} existingKeys={existingKeys} picked={temporary[key]||[]}
      onAdd={card=>addReviewWord(group,card)} onClear={()=>clearTemporary(key)}
      busy={detecting} setBusy={setDetecting} revision={audioRevisions[unit.ref]} epoch={temporaryEpoch} scope={key}
      regeneration={regenerateControls(unit,anchor?.key)}
      renderEditor={renderWordEditor}/>;
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-serif text-xl font-bold text-foreground">Word Audit</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Listen to the app’s existing verse recordings. Only pronunciation trials synthesise audio with Azure Ryan Dragon HD and measure timestamps. Apply fix to reader publishes that exact tested recording.
          Review every individual occurrence or pass a verse or all occurrences; contextual fixes remain separate.
          The list also covers the spoken units that are not verses: testament title pages, book names, chapter announcements, superscriptions, stanza names, colophons and closing lines.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" aria-label="Word audit views">
        {[['review','Review words & verse IPA'],['history','Audit history & progress']].map(([value,label])=><button type="button" key={value} aria-pressed={auditTab===value} onClick={()=>changeView(()=>setAuditTab(value))} className={button+(auditTab===value?' bg-primary text-primary-foreground font-semibold':' bg-background')}>{label}</button>)}
      </div>
      <WordAuditProgress words={words} marks={marks} ready={ready}/>
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><span role="status">{syncStatus}</span><button type="button" className={button} onClick={retry}>Retry sync</button></div>
      {auditTab==='history' ? <WordAuditHistory words={words} marks={marks} ready={ready} categoryOptions={categoryOptions.filter(([key])=>key!=='custom'||custom.trim())} selectCategory={selectHistoryCategory} excludedCategories={excludedCategories} onExclusionsChange={changeExclusions} onOpen={openSavedVerse}/> : <>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs">Search word or phrase
          <input value={find} onChange={e => changeView(()=>{ setFind(e.target.value);setPickedRef('');setPage(0); })}
            placeholder="e.g. preserveth or Paul, Timothy" type="search" className="block rounded-lg border border-border bg-background px-2 py-1 text-sm" />
        </label>
        <label className="flex items-center gap-2 text-xs py-2">
          <input type="checkbox" checked={matchWord} onChange={e=>changeView(()=>{setMatchWord(e.target.checked);setPickedRef('');setPage(0);})} /> Match word
        </label>
        {searchTerms.length>1&&<label className="text-xs">Multiple-word matching
          <select value={multiMode} onChange={e=>changeView(()=>{setMultiMode(e.target.value);setPickedRef('');setPage(0);})} className="block rounded-lg border border-border bg-background px-2 py-1 text-sm">
            <option value="auto">Automatic (phrase or comma-separated words)</option>
            <option value="phrase">Exact phrase</option>
            <option value="any">Words in the same unit (any order)</option>
          </select>
        </label>}
        <label className="text-xs">Find Bible reference
          <input value={reference} onChange={e=>{player.stop();closeTemporaryReview();setReference(e.target.value);setPickedRef('');setSort('auto');setRefIndex({});setPage(0);}} placeholder="e.g. Philemon 1:1" className="block rounded-lg border border-border bg-background px-2 py-1 text-sm" />
        </label>
        <label className="text-xs">Spoken section
          <select value={section} onChange={e=>changeView(()=>{setSection(e.target.value);setPickedRef('');setSort('auto');setRefIndex({});setPage(0);})} className="block rounded-lg border border-border bg-background px-2 py-1 text-sm">
            {AUDIT_SECTIONS.map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="text-xs">Search section text
          <input value={sectionText} onChange={e=>changeView(()=>{setSectionText(e.target.value);setPickedRef('');setSort('auto');setRefIndex({});setPage(0);})} placeholder="e.g. Chapter One" className="block rounded-lg border border-border bg-background px-2 py-1 text-sm" />
        </label>
        <label className="text-xs">Show
          <select value={show} onChange={e => changeView(() => { setShow(e.target.value); setPage(0); })}
            className="block rounded-lg border border-border bg-background px-2 py-1 text-sm">
            <option value="unmarked">Not fully reviewed</option>
            <option value="fix">Marked Fix</option>
            <option value="passed">Fully passed</option>
            <option value="partial">Partly reviewed</option>
            <option value="all">All words</option>
          </select>
        </label>
        <label className="text-xs">Category
          <select value={category} onChange={e => changeView(() => {setCategory(e.target.value);setAfter('');setPage(0);})}
            className="block rounded-lg border border-border bg-background px-2 py-1 text-sm">
            {categoryOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <AuditCategoryExclusions value={excludedCategories} onChange={changeExclusions}/>
        <label className="text-xs">Sort
          <select value={sort} onChange={e => changeView(() => { setSort(e.target.value); setPage(0); })}
            className="block rounded-lg border border-border bg-background px-2 py-1 text-sm">
            <option value="auto">Automatic (reading order for matching units)</option>
            <option value="reading">Reading order (every occurrence)</option>
            <option value="az">A to Z</option>
            <option value="count-desc">Most occurrences first</option>
            <option value="count-asc">Fewest occurrences first</option>
          </select>
        </label>
        <label className="text-xs">Browse from (A–Z, not a search)
          <input placeholder="e.g. P" value={after} disabled={!!find.trim()||!!reference.trim()||!!sectionText.trim()||section!=='all'} onChange={e => changeView(() => { setAfter(e.target.value); setPage(0); })}
            className="block rounded-lg border border-border bg-background px-2 py-1 text-sm disabled:opacity-50" />
        </label>
        <button onClick={()=>changeView(()=>{setAfter('');setFind('');setReference('');setSection('all');setSectionText('');setMatchWord(true);setMultiMode('auto');setCategory('all');setExcludedCategories([]);setShow('unmarked');setSort('auto');setPickedRef('');setPage(0);})} className={button}>Start from A / clear filters</button>
        <button onClick={copyFixes} className={button}>Copy Fix list</button>
      </div>
      {find.trim() && <p role="status" className="text-xs text-muted-foreground">{matchWord ? 'Exact word' : 'Partial word'} search for “{find.trim()}”: {total.toLocaleString()} match{total === 1 ? '' : 'es'} within the selected categories, exclusions and review status.{!total&&' No matching results under these filters. Try Show → All words, Category → All words, or clear the reference/section and exclusions.'}</p>}
      {category === 'custom' && <label className="block text-xs">Names or words (one per line, or separated by commas)
        <textarea value={custom} onChange={e=>changeView(()=>{setCustom(e.target.value);setPickedRef('');setPage(0);})} rows={4} className="mt-1 block w-full rounded-lg border border-border bg-background px-2 py-1 text-sm" />
      </label>}
      {status && <p role="status" className="text-sm">{status}</p>}
      <RecordedVersePlayer player={player} selectedRow={selectedUnit} reviewSelection={playingGroup?{
        ref:playingGroup.unit.ref,candidates:playerReviewCandidates,existingKeys:existingReviewKeys(playingGroup.unit.ref),
        onAdd:card=>addReviewWord(playingGroup,card)
      }:null}>
      {sharedRefs && <div className="space-y-2">
        <label className="block text-xs">Matching verse or spoken section ({matchedUnits.length.toLocaleString()})
          <select value={selectedUnit?.ref??'all'} onChange={e=>{player.stop();setPickedRef(e.target.value);setPage(0);setRefIndex({});closeTemporaryReview();}} className="block max-w-full rounded border border-border bg-background p-2">
            <option value="all">List all matching units</option>{matchedUnits.map(u=><option key={u.ref} value={u.ref}>{displayRef(u)}</option>)}
          </select>
        </label>
        {selectedUnit&&<>
          <div className="flex flex-wrap items-center gap-2">
            <button className={button} disabled={selectedUnitIndex===0} onClick={()=>moveSharedUnit(selectedUnitIndex-1)}>Previous matching unit</button>
            <span className="text-xs text-muted-foreground">{selectedUnitIndex+1} / {matchedUnits.length}</span>
            <button className={button} disabled={selectedUnitIndex===matchedUnits.length-1} onClick={()=>moveSharedUnit(selectedUnitIndex+1)}>Next matching unit</button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={button} onClick={()=>player.play(selectedUnit)}>Play / replay original recording</button>
          </div>
        </>}
      </div>}
      {approvalTarget&&approvalPlan&&<div className="space-y-1 border-t border-border pt-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={()=>approveWholeUnit()} disabled={approvalDisabled||approvalPlan.remaining===0} className={button+' bg-primary text-primary-foreground'}>{approvalPlan.remaining===0?'All words reviewed':'Approve all words in this '+(approvalTarget.verse>0?'verse':'section')}</button>
          {selectedUnit&&<button type="button" onClick={()=>approveWholeUnit(true)} disabled={approvalDisabled||selectedUnitIndex===matchedUnits.length-1} className={button}>Approve all &amp; next</button>}
        </div>
        <p className="text-xs text-muted-foreground">{approvalPlan.remaining} of {approvalPlan.total} word occurrences remaining in this {approvalTarget.verse>0?'verse':'section'}. Whole-unit approval includes words outside the search and category filters; prior fixes are kept.</p>
      </div>}
      {selectedUnit&&reviewGroups.map(group=>renderReviewGroup(group,true))}
      </RecordedVersePlayer>
      {readingOrder&&<p className="text-xs text-muted-foreground">Reading order · every matching printed occurrence, including repeated words. Review filters apply to individual occurrences.</p>}

      <div className="space-y-3">
        {!selectedUnit&&reviewGroups.map(group=>renderReviewGroup(group))}
        {!selectedUnit&&!renderCards.length && words.length > 0 && <p className="p-6 text-center text-sm text-muted-foreground">No words to show.</p>}
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <button onClick={() => changeView(() => setPage(current - 1))} disabled={current === 0} className={button}>Previous</button>
        <span>Page {current + 1} of {pageCount} · {total.toLocaleString()} {readingOrder?'occurrences':'words'}</span>
        <button onClick={() => changeView(() => setPage(current + 1))} disabled={current >= pageCount - 1} className={button}>Next</button>
      </div>
      </>}
    </section>
  );
}