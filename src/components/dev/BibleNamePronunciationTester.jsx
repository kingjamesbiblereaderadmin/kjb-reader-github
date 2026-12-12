import { base44 } from '@/api/base44Client';
import { respellToIpa } from '../../../base44/shared/respellToIpa.ts';
import { LISTENER_OVERRIDES } from '../../../base44/shared/listenerOverrides.ts';
import React, { useEffect, useMemo, useState } from 'react';
import { BIBLE_NAME_READINGS } from '../../../base44/shared/bibleNameReadings.ts';
import { BIBLE_NAME_READINGS_REST } from '../../../base44/shared/bibleNameReadingsRest.ts';
import { BIBLE_NAME_READINGS_REST2 } from '../../../base44/shared/bibleNameReadingsRest2.ts';
import { BIBLE_NAME_READINGS_REST3 } from '../../../base44/shared/bibleNameReadingsRest3.ts';
import approvals from '../../../reports/pronunciation-audit/listener-approvals.json';
import { IPA_NAMES } from '../../../base44/shared/speechText.ts';
import { Volume2, Square, Search, ChevronLeft, ChevronRight } from 'lucide-react';

const PAGE_SIZE = 40;
const NAME_READINGS = {
  ...BIBLE_NAME_READINGS,
  ...BIBLE_NAME_READINGS_REST,
  ...BIBLE_NAME_READINGS_REST2,
  ...BIBLE_NAME_READINGS_REST3,
};

export default function BibleNamePronunciationTester() {
  const [saved, setSaved] = useState(LISTENER_OVERRIDES);
  const [ipaDrafts, setIpaDrafts] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');
  const [drafts, setDrafts] = useState({});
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

  const rows = useMemo(() => Object.entries({ ...Object.fromEntries(Object.keys(IPA_NAMES).map(name => [name, ''])), ...Object.fromEntries(Object.keys(approvals.entries).map(name => [name, ''])), ...NAME_READINGS, ...Object.fromEntries(Object.entries(saved).map(([word, entry]) => [word, entry.respelling])) })
    .map(([name, respelling]) => ({ name, respelling, ipa: saved[name]?.ipa || IPA_NAMES[name.toLowerCase()] || '', approved: approvals.entries[name.toLowerCase()]?.ipa || '' }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((row) => !query || row.name.includes(query.trim().toLowerCase())
      || row.respelling.toLowerCase().includes(query.trim().toLowerCase())
      || row.ipa.toLowerCase().includes(query.trim().toLowerCase())), [query, saved]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visibleRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const play = (row, mode) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(mode === 'original' ? row.name.charAt(0).toUpperCase() + row.name.slice(1) : (mode === 'test' ? (drafts[row.name] ?? row.respelling) : row.respelling).replace(/-/g, ' ').toLowerCase());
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
      const respelling = (drafts[row.name] ?? row.respelling).trim();
      const ipa = (ipaDrafts[row.name] ?? row.ipa).trim();
      const response = await base44.functions.invoke('savePronunciation', {word:row.name,respelling,ipa});
      const data = response.data ?? response;
      if (!data.commit || !data.entry) throw new Error(data.error || 'No GitHub commit returned');
      setSaved(prev => ({...prev,[row.name]:data.entry}));
      setSaveStatus('Saved '+row.name+' to GitHub: '+data.commit.slice(0,8));
    } catch (e) { setSaveStatus(e.message || 'Save failed'); }
    finally { setSaving(false); }
  };
  const stop = () => {
    window.speechSynthesis?.cancel();
    setSpeaking('');
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-serif text-xl font-bold text-foreground">Bible Name Pronunciation Tester</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Browse the canonical GitHub name respellings and IPA entries, then listen with your browser's native UK English voice.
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
          Original plays the printed word; Respelling plays the phonetic spelling. Neither uses IPA. Compare the effective IPA and historical approval below. Azure IPA playback is not available here; no Bible audio is generated.
        </p>
        <label className="block text-xs">Playback speed: {rate.toFixed(2)}× <input type="range" min="0.5" max="1.2" step="0.05" value={rate} onChange={e => setRate(Number(e.target.value))} /></label>
        {saveStatus && <p role="status">{saveStatus}</p>}
        {message && <p role="status" className="text-xs text-amber-700 dark:text-amber-300">{message}</p>}
      </div>

      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }}
            placeholder="Search a Bible name, respelling or IPA"
            className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-sm text-foreground" />
        </div>
        <button onClick={stop} disabled={!speaking}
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
              <p className="text-sm text-foreground/80">{row.respelling}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <input aria-label={`Trial respelling for ${row.name}`} value={drafts[row.name] ?? row.respelling} onChange={e => { const value=e.target.value; setDrafts(prev => ({...prev,[row.name]:value})); setIpaDrafts(prev => ({...prev,[row.name]: value.toLowerCase() === row.name.toLowerCase() ? '' : respellToIpa(value.replace(/ /g,'-'))})); }} className="min-w-0 rounded border border-border bg-background px-2 py-1 text-sm" placeholder="Try a respelling" />
                <button onClick={() => play(row, 'test')} disabled={!voices.length || !(drafts[row.name] ?? row.respelling).trim()} className="rounded border px-2 py-1 text-xs">Test</button>
                <button onClick={() => setDrafts(prev => { const next = {...prev}; delete next[row.name]; return next; })} className="rounded border px-2 py-1 text-xs">Reset</button>
              </div>
              <div className="flex flex-wrap gap-2 mt-2">
                <input aria-label={`IPA for ${row.name}`} value={ipaDrafts[row.name] ?? row.ipa} onChange={e=>setIpaDrafts(prev=>({...prev,[row.name]:e.target.value}))} placeholder="Review or enter IPA" className="rounded border bg-background px-2 py-1 text-sm" />
                <button disabled={saving || !(ipaDrafts[row.name] ?? row.ipa).trim() || !(drafts[row.name] ?? row.respelling).trim()} onClick={()=>save(row)} className="rounded bg-primary text-primary-foreground px-2 py-1 text-xs">Save / Push</button>
              </div>
              <p className="text-xs text-muted-foreground">Review suggested IPA before saving. Browser audio does not verify IPA.</p>
              <p className="text-xs text-muted-foreground break-all">Effective IPA: {row.ipa || 'None'}</p>
              <p className="text-xs">Historical approved IPA: {row.approved || 'Not registered'}</p>
              {row.approved && row.approved !== row.ipa && <p className="text-xs text-amber-600">IPA differs from approval — review required</p>}
            </div>
            <div className="flex flex-wrap gap-2"><button onClick={() => play(row, 'original')} disabled={!voices.length} className="rounded-lg border px-3 py-2 text-xs">Original</button>
            <button onClick={() => play(row, 'respelling')} disabled={!voices.length || !row.respelling}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-40">
              <Volume2 className="h-3.5 w-3.5" />
              {speaking === row.name ? 'Playing' : 'Respelling'}
            </button></div>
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
