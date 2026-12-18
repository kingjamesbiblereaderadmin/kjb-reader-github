import { useCallback, useEffect, useRef, useState } from 'react';
import { clipUrl } from '@/lib/tts/offlineAudio';
import { lookupRecordedVerse } from '@/lib/tts/recordedVerseLookup';

export default function useRecordedVersePlayer() {
  const audioRef = useRef(null);
  const pending = useRef(null);
  const generation = useRef(0);
  const [state, setState] = useState({ phase: 'idle' });
  const [rate, setRate] = useState(1);
  const rateRef = useRef(1);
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
      clear();
      if (audio && audio !== audioRef.current) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    };
  }, [clear]);

  const stop = useCallback(() => {
    clear();
    setState({ phase: 'idle' });
  }, [clear]);

  const play = async row => {
    clear();
    const id = generation.current;
    const request = new AbortController();
    pending.current = request;
    setState({ phase: 'loading', row });
    const timeLimit = setTimeout(() => request.abort(), 15000);
    try {
      const recording = await lookupRecordedVerse(row.ref, { buildUrl: clipUrl, signal: request.signal });
      if (generation.current !== id) return;
      if (!recording) {
        setState({ phase: 'error', row, message: 'No saved recording for this verse. No audio was generated.' });
        return;
      }
      const audio = audioRef.current;
      if (!audio) return;
      audio.src = recording.url;
      audio.playbackRate = rateRef.current;
      setState({ phase: 'ready', row, recording, message: '' });
      try { await audio.play(); }
      catch (error) {
        if (generation.current === id) setState({ phase: 'ready', row, recording,
          message: error?.name === 'NotAllowedError' ? 'Recording ready. Press play in the audio controls.' : 'Could not start playback. Try the audio controls or select the verse again.' });
      }
    } catch (error) {
      if (generation.current === id) setState({ phase: 'error', row,
        message: error?.name === 'AbortError' ? 'Recording lookup timed out. Please try again.' : error?.message || 'Recording lookup failed.' });
    } finally {
      clearTimeout(timeLimit);
      if (generation.current === id) pending.current = null;
    }
  };

  const changeRate = next => {
    rateRef.current = next;
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };
  const mediaError = () => {
    if (audioRef.current?.getAttribute('src')) setState(current => current.phase === 'ready'
      ? { ...current, message: 'The saved audio could not be played. Try looking it up again.' } : current);
  };
  return { audioRef, state, rate, play, stop, changeRate, mediaError };
}
