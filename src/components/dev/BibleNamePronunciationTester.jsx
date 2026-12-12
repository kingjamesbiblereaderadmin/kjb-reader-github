import { base44 } from '@/api/base44Client';
import { LISTENER_OVERRIDES } from '../../../base44/shared/listenerOverrides.ts';
import React, { useEffect, useMemo, useState, useRef } from 'react';
import { BIBLE_NAME_READINGS } from '../../../base44/shared/bibleNameReadings.ts';
import { BIBLE_NAME_READINGS_REST } from '../../../base44/shared/bibleNameReadingsRest.ts';
import { BIBLE_NAME_READINGS_REST2 } from '../../../base44/shared/bibleNameReadingsRest2.ts';
import { BIBLE_NAME_READINGS_REST3 } from '../../../base44/shared/bibleNameReadingsRest3.ts';
import approvals from '../../../reports/pronunciation-audit/listener-approvals.json';
import { IPA_NAMES } from '../../../base44/shared/speechText.ts';
import { Square, Search, ChevronLeft, ChevronRight } from 'lucide-react';

const PAGE_SIZE = 40;
const PLAYGROUND = 'https://ai.azure.com/nextgen/r/nOXLjodrSlGLtCqOrCsMog,KJBReader,,KJBReader,proj-default/build/models/ai-services/Azure-Speech-Text-to-speech/playground?tid=9d8475a0-d7ed-4af2-ac1a-40256bfd1022';
const xml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function makeSsml(rows, drafts, rate) {
  const lines = rows.map(row => {
    const ipa = (drafts[row.name] ?? row.ipa).trim();
    const word = xml(row.name);
    return (ipa ? '<phoneme alphabet="ipa" ph="'+xml(ipa)+'">'+word+'</phoneme>' : word) + '<break time="1000ms"/>';
  });
  return '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-GB"><voice name="en-US-RyanMultilingualNeural"><lang xml:lang="en-GB"><prosody rate="'+Math.round((rate-1)*100)+'%">'+lines.join('\n')+'</prosody></lang></voice></speak>';
}

const NAME_READINGS = {
  ...BIBLE_NAME_READINGS,
  ...BIBLE_NAME_READINGS_REST,
  ...BIBLE_NAME_READINGS_REST2,
  ...BIBLE_NAME_READINGS_REST3,
};

export default function BibleNamePronunciationTester() {
  const audioRef = useRef(null);
  const cache = useRef(new Map());
  const generation = useRef(0);
  const busy = useRef(false);
  const [loading, setLoading] = useState(false);
  useEffect(()=>()=>{generation.current++; audioRef.current?.pause();},[]);
  const [saved, setSaved] = useState(LISTENER_OVERRIDES);
  const [ipaDrafts, setIpaDrafts] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');
  const [rate, setRate] = useState(0.85);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [voices, setVoices] = useState([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const [speaking, setSpeaking] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!('speechSynthesis' in window)) {
      setMessage('This browser does not support native speech synthesis.');
      return undefined;
    }
    const loadVoices = () => {
      const british = window.speechSynthesis.getVoices()
        .filter((voice) => /^en-GB$/i.test(voice.lang));
      setVoices(british);
      setSelectedVoiceURI((current) => current && british.some((v) => v.voiceURI === current)
        ? current
        : (british.find((v) => /ryan/i.test(v.name)) || british.find((v) => /natural|neural|google|microsoft/i.test(v.name)) || british[0])?.voiceURI || '');
      if (!british.length) setMessage('No en-GB voice is currently exposed by this browser. Install or enable a UK English system voice, then reload this page.');
      else setMessage('');
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      window.speechSynthesis.cancel();
    };
  }, []);

  const rows = useMemo(() => Object.entries({ ...Object.fromEntries(Object.keys(IPA_NAMES).map(name => [name, ''])), ...Object.fromEntries(Object.keys(approvals.entries).map(name => [name, ''])), ...NAME_READINGS, ...Object.fromEntries(Object.keys(saved).map(word => [word, ''])) })
    .map(([name]) => ({ name, ipa: saved[name]?.ipa || IPA_NAMES[name.toLowerCase()] || '', approved: approvals.entries[name.toLowerCase()]?.ipa || '' }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((row) => !query || row.name.includes(query.trim().toLowerCase())
      || row.ipa.toLowerCase().includes(query.trim().toLowerCase())), [query, saved]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visibleRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const copySsml = async (batch) => {
    try {
      await navigator.clipboard.writeText(makeSsml(batch, ipaDrafts, rate));
      const missing = batch.filter(row => !(ipaDrafts[row.name] ?? row.ipa).trim()).length;
      setSaveStatus('Copied '+batch.length+' words as SSML. '+missing+' without IPA use default pronunciation.');
    } catch { setSaveStatus('Clipboard copy failed'); }
  };
  const downloadBatches = () => {
    const batches = [];
    for (let i=0;i<rows.length;i+=PAGE_SIZE) batches.push(makeSsml(rows.slice(i,i+PAGE_SIZE),ipaDrafts,rate));
    const blob = new Blob([batches.map((batch,i)=>'Batch '+(i+1)+'\n'+batch).join('\n\n')],{type:'text/plain;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a'); a.href=url; a.download='kjb-pronunciation-ssml-batches.txt'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const playAzure = async (batch, original=false) => {
    if (busy.current) return;
    const items=batch.map(row=>({word:row.name,ipa:original?'':(ipaDrafts[row.name] ?? row.ipa).trim()}));
    if (!original && items.some(i=>!i.ipa)) {setMessage('Enter IPA for every word in the batch first.');return;}
    const id=++generation.current;
    audioRef.current?.pause(); window.speechSynthesis?.cancel();
    busy.current=true; setLoading(true); setMessage('');
    try {
      const key=JSON.stringify({items,rate});
      let audio=cache.current.get(key);
      if(!audio) {
        const response=await base44.functions.invoke('testPronunciation',{items,rate});
        const data=response.data ?? response;
        if(!data.audio) throw new Error(data.error || 'No Azure audio returned');
        audio=data.audio;
        if(cache.current.size>=50) cache.current.delete(cache.current.keys().next().value);
        cache.current.set(key,audio);
      }
      if(id!==generation.current)return;
      const player=new Audio('data:audio/mpeg;base64,'+audio);
      audioRef.current=player;
      player.onended=()=>{if(id===generation.current)setSpeaking('');};
      player.onerror=()=>{if(id===generation.current){setSpeaking('');setMessage('Audio playback failed');}};
      setSpeaking(batch[0].name);
      await player.play();
    } catch(e){if(id===generation.current){setSpeaking('');setMessage(e.message || 'Azure playback failed');}}
    finally {busy.current=false;setLoading(false);}
  };
  const play = (row) => {
    if (!('speechSynthesis' in window)) return;
    generation.current++; audioRef.current?.pause(); window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(row.name.charAt(0).toUpperCase() + row.name.slice(1));
    utterance.lang = 'en-GB';
    const voice = voices.find((item) => item.voiceURI === selectedVoiceURI);
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    utterance.onstart = () => { setSpeaking(row.name); setMessage(''); };
    utterance.onend = () => setSpeaking('');
    utterance.onerror = (event) => {
      setSpeaking('');
      setMessage(`Browser speech playback failed: ${event.error || 'unknown error'}`);
    };
    setSpeaking(row.name);
    window.speechSynthesis.speak(utterance);
  };

  const save = async (row) => {
    setSaving(true); setSaveStatus('');
    try {
      const ipa = (ipaDrafts[row.name] ?? row.ipa).trim();
      const response = await base44.functions.invoke('savePronunciation', {word:row.name,ipa});
      const data = response.data ?? response;
      if (!data.commit || !data.entry) throw new Error(data.error || 'No GitHub commit returned');
      setSaved(prev => ({...prev,[row.name]:data.entry}));
      setSaveStatus('Saved '+row.name+' to GitHub: '+data.commit.slice(0,8));
    } catch (e) { setSaveStatus(e.message || 'Save failed'); }
    finally { setSaving(false); }
  };
  const stop = () => {
    generation.current++; audioRef.current?.pause();
    window.speechSynthesis?.cancel();
    setSpeaking('');
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-serif text-xl font-bold text-foreground">Bible Name Pronunciation Tester</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Edit canonical IPA and test with Azure Ryan Multilingual Neural (British English).
        </p>
      </div>

      <div className="rounded-xl border border-border bg-secondary/40 p-3 space-y-2">
        <label className="block text-xs font-medium text-foreground" htmlFor="kjb-uk-voice">UK English voice</label>
        <select id="kjb-uk-voice" value={selectedVoiceURI}
          onChange={(event) => setSelectedVoiceURI(event.target.value)}
          disabled={!voices.length}
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground">
          {voices.length
            ? voices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang}</option>)
            : <option value="">No en-GB voice detected</option>}
        </select>
        <p className="text-xs text-muted-foreground">
          Original playback does not use IPA. Copy SSML into Azure Playground in SSML mode to test Ryan Neural. Playground usage may count toward Azure quota. Play IPA and Play Azure Original make manual Azure requests; cached audio is reused during this session. Usage may incur charges.
        </p>
        <label className="block text-xs">Playback speed: {rate.toFixed(2)}× <input type="range" min="0.5" max="1.2" step="0.05" value={rate} onChange={e => setRate(Number(e.target.value))} /></label>
        <div className="flex flex-wrap gap-2">
          <button onClick={()=>playAzure(visibleRows.slice(0,10))} disabled={loading || !visibleRows.length} className="rounded border px-3 py-2 text-sm">Play first 10 IPA</button>
          <button onClick={()=>copySsml(visibleRows)} disabled={!visibleRows.length} className="rounded border px-3 py-2 text-sm">Copy page SSML</button>
          <button onClick={downloadBatches} disabled={!rows.length} className="rounded border px-3 py-2 text-sm">Download all matching SSML batches</button>
          <a href={PLAYGROUND} target="_blank" rel="noreferrer" className="rounded border px-3 py-2 text-sm">Open Azure Playground</a>
        </div>
        {saveStatus && <p role="status">{saveStatus}</p>}
        {message && <p role="status" className="text-xs text-amber-700 dark:text-amber-300">{message}</p>}
      </div>

      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }}
            placeholder="Search a Bible name or IPA"
            className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-sm text-foreground" />
        </div>
        <button onClick={stop} disabled={!speaking && !loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40">
          <Square className="h-3.5 w-3.5" /> Stop
        </button>
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{rows.length.toLocaleString()} names · GitHub pronunciation data</span>
        <span>Page {page + 1} of {pageCount}</span>
      </div>

      <div className="divide-y divide-border rounded-xl border border-border">
        {visibleRows.map((row) => (
          <div key={row.name} className="flex items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="font-semibold text-sm text-foreground">{row.name}</p>
              <div className="flex flex-wrap gap-2 mt-2">
                <input aria-label={`IPA for ${row.name}`} value={ipaDrafts[row.name] ?? row.ipa} onChange={e=>setIpaDrafts(prev=>({...prev,[row.name]:e.target.value}))} placeholder="Review or enter IPA" className="rounded border bg-background px-2 py-1 text-sm" />
                <button disabled={saving || !(ipaDrafts[row.name] ?? row.ipa).trim()} onClick={()=>save(row)} className="rounded bg-primary text-primary-foreground px-2 py-1 text-xs">Approve &amp; Push</button>
              </div>
              <p className="text-xs text-muted-foreground">IPA is the only saved pronunciation value. Use Play IPA to verify it with Azure.</p>
              <p className="text-xs text-muted-foreground break-all">Effective IPA: {row.ipa || 'None'}</p>
              <p className="text-xs">Historical approved IPA: {row.approved || 'Not registered'}</p>
              {row.approved && row.approved !== row.ipa && <p className="text-xs text-amber-600">IPA differs from approval — review required</p>}
            </div>
            <div className="flex flex-wrap gap-2"><button onClick={() => play(row)} disabled={!voices.length} className="rounded-lg border px-3 py-2 text-xs">Original</button>
            <button onClick={()=>playAzure([row])} disabled={loading || !(ipaDrafts[row.name] ?? row.ipa).trim()} className="rounded-lg bg-primary text-primary-foreground px-3 py-2 text-xs">Play IPA</button>
            <button onClick={()=>playAzure([row],true)} disabled={loading} className="rounded-lg border px-3 py-2 text-xs">Play Azure Original</button>
            <button onClick={async()=>{try {await navigator.clipboard.writeText(ipaDrafts[row.name] ?? row.ipa); setSaveStatus('IPA copied');} catch {setSaveStatus('Copy failed');}}} className="rounded-lg border px-3 py-2 text-xs">Copy IPA</button>
            <button onClick={()=>copySsml([row])} className="rounded-lg border px-3 py-2 text-xs">Copy SSML</button>
            <a href={PLAYGROUND} target="_blank" rel="noreferrer" className="rounded-lg border px-3 py-2 text-xs">Azure Playground</a></div>
          </div>
        ))}
        {!visibleRows.length && <p className="p-6 text-center text-sm text-muted-foreground">No matching names.</p>}
      </div>

      <div className="flex items-center justify-between">
        <button onClick={() => setPage((value) => Math.max(0, value - 1))} disabled={page === 0}
          className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40">
          <ChevronLeft className="h-4 w-4" /> Previous
        </button>
        <button onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} disabled={page >= pageCount - 1}
          className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40">
          Next <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
