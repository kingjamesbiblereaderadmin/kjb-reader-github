import React,{useEffect,useMemo,useRef,useState} from 'react';
import {displayRef,printedText,printedWordRoot} from '@/lib/tts/wordAudit';
import {alignedVerseIpa,matchesAuditReference} from '@/lib/tts/verseIpaReview';
import {cancelPhonemeDetection,loadStoredIpaEvidence,recognizeStoredIpa} from '@/lib/tts/phonemeDetect';
import RecordedVersePlayer from '@/components/dev/RecordedVersePlayer';

const button='rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';
const control='block w-full rounded-lg border border-border bg-background px-2 py-2 text-sm';
const reading=value=>!value?'—':value==='original:'?'Original spelling':value.startsWith('direct:')?'Respell: '+value.slice(7):'/'+value+'/';

export default function VerseIpaExplorer({units,books,refValue,onRefChange,player,busy,setBusy,onOpenWord,audioRevisions}){
  const selected=units.find(u=>u.ref===refValue)||units[0];
  const selectedRef=selected?.ref;
  const index=units.indexOf(selected);
  const bookCode=selectedRef?.split(':')[0];
  const chapters=useMemo(()=>[...new Set(units.filter(u=>u.ref.startsWith(bookCode+':')).map(u=>u.chapter))],[units,bookCode]);
  const chapterUnits=useMemo(()=>units.filter(u=>u.ref.startsWith(bookCode+':')&&u.chapter===selected?.chapter),[units,bookCode,selected?.chapter]);
  const [query,setQuery]=useState('');
  const [status,setStatus]=useState('');
  const [error,setError]=useState('');
  const [loaded,setLoaded]=useState(null);
  const [acoustic,setAcoustic]=useState(null);
  const pending=useRef(null);
  const key='verse-ipa|'+selectedRef;
  const revision=audioRevisions[selectedRef];
  const cancel=()=>{
    const task=pending.current;
    if(!task)return;
    task.controller.abort();
    if(task.acoustic)cancelPhonemeDetection();
    pending.current=null;
    setBusy(previous=>previous===task.key?'':previous);
  };
  useEffect(()=>{
    setLoaded(null);setAcoustic(null);setError('');setStatus('');
    return cancel;
  },[selectedRef,revision]);
  const search=()=>{
    const match=units.find(u=>matchesAuditReference(u,query,books));
    if(!query.trim()||!match){setError('No matching Bible reference. Try Philemon 1:1 or PSA:119:h1.');return;}
    setError('');onRefChange(match.ref);
  };
  const inspect=async(withAcoustic)=>{
    if(!selected||busy)return;
    const controller=new AbortController();
    const task={controller,key,acoustic:withAcoustic};pending.current=task;
    setBusy(key);setStatus('Finding saved recording…');setError('');
    const notify=value=>{if(!controller.signal.aborted)setStatus(value);};
    try{
      const evidence=await loadStoredIpaEvidence(selected,null,notify,controller.signal);
      if(controller.signal.aborted)return;
      setLoaded(evidence);setAcoustic(null);
      if(withAcoustic){
        if(!evidence.evidence.timing){setStatus('No measured word timestamps for this recording. Listen or inspect the saved instructions.');return;}
        const result=await recognizeStoredIpa(evidence.recording,notify,controller.signal);
        if(controller.signal.aborted)return;
        setAcoustic(result);
      }
      setStatus('');
    }catch(e){if(!controller.signal.aborted){setError(e.response?.data?.error||e.message||'IPA inspection failed.');setStatus('');}}
    finally{if(pending.current===task){pending.current=null;setBusy(previous=>previous===key?'':previous);}}
  };
  const detected=useMemo(()=>{
    if(!acoustic||!loaded||!selected)return new Map();
    const seen=new Map(),map=new Map();
    for(const row of alignedVerseIpa(selected.text,loaded.evidence.timing,acoustic.tokens,acoustic.duration)){
      const word=printedWordRoot(row.word),n=(seen.get(word)||0)+1;seen.set(word,n);map.set(word+'#'+n,row);
    }
    return map;
  },[acoustic,loaded,selected]);
  if(!selected)return <p className="text-sm text-muted-foreground">Loading Bible references…</p>;
  return <div className="space-y-3">
    <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();search();}}>
      <label className="flex-1 min-w-[13rem] text-xs">Go to reference
        <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Philemon 1:1 or GEN:0:title" className={control}/>
      </label>
      <button className={button} type="submit">Go</button>
    </form>
    <div className="grid gap-2 sm:grid-cols-3">
      <label className="text-xs">Book<select className={control} value={bookCode} onChange={e=>{const u=units.find(u=>u.ref.startsWith(e.target.value+':')&&u.verse===1&&u.chapter===1);if(u)onRefChange(u.ref);}}>{books.map(b=><option key={b.abbr} value={b.abbr}>{b.shortName}</option>)}</select></label>
      <label className="text-xs">Chapter<select className={control} value={selected.chapter} onChange={e=>{const candidates=units.filter(u=>u.ref.startsWith(bookCode+':')&&u.chapter===Number(e.target.value));const u=candidates.find(u=>u.verse===1)||candidates[0];if(u)onRefChange(u.ref);}}>{chapters.map(ch=><option key={ch} value={ch}>{ch===0?'Title page / book name':ch}</option>)}</select></label>
      <label className="text-xs">Verse or spoken section<select className={control} value={selectedRef} onChange={e=>onRefChange(e.target.value)}>{chapterUnits.map(u=><option value={u.ref} key={u.ref}>{u.label||'Verse '+u.verse}</option>)}</select></label>
    </div>
    <div className="flex flex-wrap gap-2">
      <button className={button} disabled={index<1} onClick={()=>onRefChange(units[index-1].ref)}>Previous section / verse</button>
      <button className={button} disabled={index===units.length-1} onClick={()=>onRefChange(units[index+1].ref)}>Next section / verse</button>
    </div>
    <div className="rounded-lg border border-border p-3 space-y-2">
      <h3 className="font-medium text-sm">{displayRef(selected)}</h3>
      <p className="font-serif text-base">{printedText(selected.text)}</p>
      <div className="flex flex-wrap gap-2">
        <button className={button} onClick={()=>player.play(selected)}>Play saved recording</button>
        <button className={button} disabled={!!busy} onClick={()=>inspect(false)}>Show IPA instructions</button>
        <button className={button} disabled={!!busy} onClick={()=>inspect(true)}>Detect recorded IPA by word</button>
        {busy===key&&<button className={button} onClick={()=>{cancel();setStatus('Inspection cancelled.');}}>Cancel</button>}
      </div>
      {!loaded&&<p className="text-xs text-muted-foreground">Instructions and dictionary references are read-only. Acoustic detection runs locally and is approximate; the first use downloads about 355 MB. No Azure synthesis.</p>}
      {status&&<p className="text-xs text-muted-foreground" role="status">{status}</p>}
      {error&&<p className="text-xs text-destructive" role="alert">{error}</p>}
    </div>
    <RecordedVersePlayer player={player}/>
    {loaded&&<div className="space-y-2">
      <p className="text-xs text-muted-foreground break-all">Stored clip: {loaded.evidence.ref} · {loaded.evidence.voice||'Voice not recorded'}</p>
      <p className="text-xs text-muted-foreground">Saved instructions are actual overrides, not a transcription. Current engine IPA and dictionary IPA are references only. A dash means no explicit IPA was found. Detected IPA is an uncertain estimate, not an approval.</p>
      {acoustic&&!Array.from(detected.values()).some(x=>x.ipa)&&<p className="text-xs text-amber-700 dark:text-amber-300">No reliable per-word phoneme alignment. Listen to the saved recording instead of guessing.</p>}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-xs">
          <thead className="bg-muted"><tr><th className="p-2">Printed word</th><th className="p-2">Saved override</th><th className="p-2">Current engine</th><th className="p-2">Dictionary</th><th className="p-2">Detected sounds</th><th className="p-2"><span className="sr-only">Review</span></th></tr></thead>
          <tbody>{loaded.evidence.readings.map((row,i)=>{
            const measured=detected.get(row.key+'#'+row.occurrence);
            return <tr key={i} className="border-t border-border align-top"><td className="p-2 font-medium">{row.word}{row.occurrence>1?' · '+row.occurrence:''}</td><td className="p-2">{reading(row.saved)}</td><td className="p-2">{reading(row.current)}</td><td className="p-2">{row.dictionary?<a href={row.dictionary.url} target="_blank" rel="noreferrer" className="underline" title={row.dictionary.accent}>{reading(row.dictionary.ipa)}</a>:'—'}</td><td className="p-2">{measured?.ipa?<><span>[{measured.ipa}]</span><span className="block text-muted-foreground">{measured.start.toFixed(2)}–{measured.end.toFixed(2)}s</span></>:acoustic?'Uncertain / unavailable':'—'}</td><td className="p-2"><button className={button} onClick={()=>onOpenWord(row.key,selectedRef,row.occurrence)}>Review</button></td></tr>;
          })}</tbody>
        </table>
      </div>
    </div>}
  </div>;
}
