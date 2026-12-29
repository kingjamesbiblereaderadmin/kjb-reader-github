import { useCallback, useEffect, useRef, useState } from 'react';
import { clipUrl } from '@/lib/tts/offlineAudio';
import { lookupRecordedVerse } from '@/lib/tts/recordedVerseLookup';
import {getSavedAuditRecording} from '@/lib/tts/savedAuditRecording';
import { lookupGithubRecording } from '@/lib/tts/githubRecordings';
import { base44 } from '@/api/base44Client';
import {nextReviewQueue} from '@/lib/tts/auditPlaybackQueue';
import {lookupExactRecordedTiming} from '@/lib/tts/recordedTimingLookup';
import {promotePublishedTrial} from '@/lib/tts/auditPublishedTrial';

// source: 'app' (live clip table) or 'github' (audio-data export in the repo).
export default function useRecordedVersePlayer(source = 'app', {reviewGate=false,inlinePlayer=false,onRecordingEnded}={}) {
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const audioRef = useRef(null);
  const pending = useRef(null);
  const generation = useRef(0);
  const [state, setState] = useState({ phase: 'idle' });
  const [rate, setRate] = useState(1);
  const rateRef = useRef(1);
  const sequence = useRef(null);
  const [queue, setQueue] = useState(null);
  const clear = useCallback(() => {
    generation.current++;
    pending.current?.abort();
    pending.current = null;
    const audio = audioRef.current;
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
  }, []);
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      sequence.current = null;
      clear();
      if (audio && audio !== audioRef.current) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    };
  }, [clear]);

  const stop = useCallback(() => {
    sequence.current = null;
    setQueue(null);
    clear();
    setState({ phase: 'idle' });
  }, [clear]);

  const findAudio=async (id,row)=>{
    if(!inlinePlayer)return generation.current===id?audioRef.current:null;
    // Let React commit the verse-local player before assigning the recording.
    for(let attempt=0;attempt<100;attempt++){
      await new Promise(resolve=>setTimeout(resolve,25));
      if(generation.current!==id)return null;
      if(audioRef.current?.dataset.auditAudioKey===[row.ref,row.auditWord||'',row.occurrence||''].join('|'))return audioRef.current;
    }
    if(generation.current===id)throw new Error('The current verse player did not open. Please try again.');
    return null;
  };

  const playRecording = async (row,{original=false}={}) => {
    const playbackKind=original?'original':'saved';
    if(sequence.current?.unavailable){const current=sequence.current;current.awaitingReview=false;current.unavailable=false;setQueue({index:current.index,total:current.rows.length,active:true,reviewGate:current.reviewGate,awaitingReview:false});}
    clear();
    const id = generation.current;
    const request = new AbortController();
    pending.current = request;
    setState({ phase: 'loading', row, playbackKind });
    const timeLimit = setTimeout(() => request.abort(), 15000);
    try {
      const fromGithub = sourceRef.current === 'github';
      const recording = fromGithub
        ? await lookupGithubRecording(row.ref, { signal: request.signal })
        : inlinePlayer ? await getSavedAuditRecording(row.ref) : await lookupRecordedVerse(row.ref, { buildUrl: clipUrl, signal: request.signal });
      if (generation.current !== id) return;
      if (!recording) {
        setState({ phase: 'error', row, playbackKind, message: fromGithub
          ? 'No recording for this verse in the GitHub audio-data export. No audio was generated.'
          : 'No saved recording for this verse. No audio was generated.' });
        advance('unavailable');
        return;
      }
      const audio = await findAudio(id,row);
      if (!audio) return;
      audio.defaultPlaybackRate = rateRef.current;
      audio.src = recording.url;
      audio.playbackRate = rateRef.current;
      if ('preservesPitch' in audio) audio.preservesPitch = true;
      else if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
      const timingPromise=fromGithub?Promise.resolve(null):lookupExactRecordedTiming(base44.entities.AudioTiming,row.ref,recording.url).catch(()=>null);
      // Briefly wait for the exact take's timing so the first words are not
      // missed. Audio still starts when an old recording has no timing or
      // the network is slow; a late clock can catch up without restarting.
      let timingTimer;
      const timing=await Promise.race([timingPromise,new Promise(resolve=>{timingTimer=setTimeout(()=>resolve(null),900);})]);
      clearTimeout(timingTimer);
      if(generation.current!==id)return;
      setState({ phase: 'ready', row, playbackKind, recording, timing, message: '' });
      if (!timing) timingPromise.then(t=>{if(t&&generation.current===id)setState(current=>({...current,timing:t}));});
      try { await audio.play(); }
      catch (error) {
        if (generation.current === id) setState(current=>({ ...current, phase: 'ready', row, recording,
          message: error?.name === 'NotAllowedError' ? 'Recording ready. Press play in the audio controls.' : 'Could not start playback. Try the audio controls or select the verse again.' }));
      }
    } catch (error) {
      if (generation.current === id) {
        setState({ phase: 'error', row, playbackKind,
          message: error?.name === 'AbortError' ? 'Recording lookup timed out. Please try again.' : error?.message || 'Recording lookup failed.' });
        advance('unavailable');
      }
    } finally {
      clearTimeout(timeLimit);
      if (generation.current === id) pending.current = null;
    }
  };

  const prepare=useCallback(ref=>{
    if(inlinePlayer&&sourceRef.current==='app')return getSavedAuditRecording(ref).catch(()=>null);
    return Promise.resolve(null);
  },[inlinePlayer]);

  const play = (row,options) => {
    sequence.current = null;
    setQueue(null);
    return playRecording(row,options);
  };

  const playAll = (rows, index = 0, gate = reviewGate) => {
    if (!rows[index]) return;
    sequence.current = { rows: [...rows], index, reviewGate:gate, awaitingReview:false };
    setQueue({ index, total: rows.length, active: true, reviewGate:gate, awaitingReview:false });
    return playRecording(rows[index]);
  };

  // Explicit user-requested IPA experiment. No automatic queue continuation,
  // and late synthesis results cannot interrupt a newer recording.
  const playTrial = async (row, loadTrial) => {
    // Trying a correction in a gated play-all verse must not discard the
    // review queue. A trial in another verse still starts a separate session.
    const current=sequence.current;
    if(current?.reviewGate&&current.rows[current.index]?.ref===row.ref)row=current.rows[current.index];
    else{sequence.current=null;setQueue(null);}
    clear();
    const id = generation.current;
    setState({ phase: 'loading', row, trial: true, startedAt:Date.now(), stage:'Preparing trial…' });
    try {
      const loaded = await loadTrial(stage=>{if(generation.current===id)setState(current=>({...current,stage,startedAt:Date.now()}));});
      const {url,timing,timingError} = typeof loaded === 'string' ? {url:loaded,timing:null} : loaded;
      if (generation.current !== id) return;
      const audio = await findAudio(id,row);
      if(!audio)return;
      audio.src = url;
      audio.playbackRate = rateRef.current;
      setState({ phase: 'ready', row, trial: true, trialUrl:url, timing, message: timingError||'' });
      // Synthesis takes long enough for iOS to drop the tap that started it, so
      // autoplay can be refused even though the recording itself is fine.
      try { await audio.play(); }
      catch (error) {
        if (generation.current === id) setState({ phase: 'ready', row, trial: true, trialUrl:url, timing,
          message: error?.name === 'NotAllowedError' ? 'Trial ready. Press play on it.' : 'Could not play the trial. Try the audio controls.' });
      }
    } catch (error) {
      if (generation.current === id) setState({ phase: 'error', row, trial: true,
        message: error?.response?.data?.error || error?.message || 'IPA playback failed.' });
    }
  };

  const advance = (event='next') => {
    const current=sequence.current;
    if(!current)return;
    const result=nextReviewQueue(current,event);
    if(!result)return;
    if(result.type==='waiting'){
      current.awaitingReview=true;current.unavailable=!!result.unavailable;
      setQueue({index:current.index,total:current.rows.length,active:true,reviewGate:true,awaitingReview:true,unavailable:current.unavailable});
      return;
    }
    if(result.type==='complete'){
      sequence.current=null;
      setQueue({index:current.index,total:current.rows.length,active:false,reviewGate:current.reviewGate,awaitingReview:false});
      return;
    }
    current.index=result.index;current.awaitingReview=false;current.unavailable=false;
    setQueue({index:current.index,total:current.rows.length,active:true,reviewGate:current.reviewGate,awaitingReview:false});
    return playRecording(current.rows[current.index]);
  };

  // A user can explicitly approve the just-published take before the audio
  // ends. This is still a deliberate review decision, not auto approval.
  const retargetReviewOccurrence=row=>{
    const current=sequence.current;
    if(!current?.reviewGate||current.rows[current.index]?.ref!==row.ref)return;
    current.rows[current.index]=row;
    setState(previous=>previous.row?.ref===row.ref?{...previous,row}:previous);
  };
  const finishReview=()=>{
    const current=sequence.current;
    if(!current?.reviewGate)return;
    current.awaitingReview=true;
    return advance('reviewed');
  };

  const ended = () => {
    if (audioRef.current?.ended) {
      if(!state.trial&&state.phase==='ready'&&state.row?.ref)onRecordingEnded?.(state.row);
      advance('ended');
    }
  };

  const changeRate = next => {
    rateRef.current = next;
    setRate(next);
    if (audioRef.current) {
      audioRef.current.defaultPlaybackRate = next;
      audioRef.current.playbackRate = next;
    }
  };
  const mediaError = () => {
    if (audioRef.current?.getAttribute('src')) setState(current => current.phase === 'ready'
      ? { ...current, message: 'The saved audio could not be played. Try looking it up again.' } : current);
  };
  // The blob already contains the identical uploaded MP3. Retain its playback
  // position, measured highlighting and review queue instead of replaying it.
  const acceptTrialTiming=(ref,trialUrl,timing)=>setState(current=>current.trial&&current.row?.ref===ref&&current.trialUrl===trialUrl?{...current,timing,message:''}:current);
  const acceptPublished=(ref,trialUrl,recording,timing)=>setState(current=>promotePublishedTrial(current,ref,trialUrl,recording,timing));
  return { audioRef, state, rate, prepare, play, playAll, playTrial, acceptTrialTiming, acceptPublished, finishReview, retargetReviewOccurrence, queue, next:()=>advance('next'), continueAfterReview:()=>advance('reviewed'), replayCurrent:()=>{const current=sequence.current;const row=current?.rows[current.index]||state.row;if(row)return playRecording(row,{original:true});}, ended, stop, changeRate, mediaError };
}