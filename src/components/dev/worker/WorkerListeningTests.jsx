import React, { useEffect, useRef, useState } from 'react';
import { BIBLE_BOOKS } from '@/lib/bibleData';
import { Play, Loader2, ListOrdered } from 'lucide-react';

const button = 'rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';

// Places each timed word in the printed speech, so punctuation is kept.
function spans(speech, words) {
  let from = 0;
  return (words || []).map(word => {
    const at = speech.indexOf(word.text, from);
    if (at < 0) return null;
    from = at + word.text.length;
    return { at, to: from, start: word.start };
  }).filter(Boolean);
}

// The verse being played, with the word being spoken highlighted. The clock is
// read every frame: the audio element's own time events are too far apart.
function HighlightedText({ audio, clip }) {
  const [active, setActive] = useState(-1);
  const parts = spans(clip.speech, clip.words);

  useEffect(() => {
    setActive(-1);
    let frame;
    const tick = () => {
      const player = audio.current;
      // Ignore the clock until the player has this clip loaded and moving.
      const time = player && !player.paused ? player.currentTime : null;
      if (time !== null) {
        let index = -1;
        for (const word of clip.words || []) if (word.start <= time) index += 1;
        setActive(index);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [audio, clip]);

  let last = 0;
  return (
    <div className="rounded-lg border border-border p-3" aria-label="Text being read">
      <p className="text-xs font-medium text-muted-foreground">{clip.label}</p>
      <p className="text-lg leading-relaxed text-foreground">
        {parts.map((part, index) => {
          const before = clip.speech.slice(last, part.at);
          last = part.to;
          return (
            <React.Fragment key={part.at}>
              {before}
              <span className={index === active ? 'rounded bg-primary text-primary-foreground' : ''}>
                {clip.speech.slice(part.at, part.to)}
              </span>
            </React.Fragment>
          );
        })}
        {clip.speech.slice(last)}
      </p>
      {!parts.length && <p className="text-xs text-muted-foreground">No word timings for this recording yet.</p>}
    </div>
  );
}

// Plays the exact sequence the reader uses, from the staged files only:
// fresh start and cross-book say the full printed book title, a same-book
// continuation says only the chapter number, and a testament title page leads
// straight into "Chapter N".
export default function WorkerListeningTests({ busy, onSequence, signedUrl }) {
  const audio = useRef(null);
  const [mode, setMode] = useState('fresh');
  const [book, setBook] = useState('GEN');
  const [chapter, setChapter] = useState(1);
  const [clips, setClips] = useState([]);
  const [cursor, setCursor] = useState(-1);
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');

  const run = async () => {
    setError(''); setClips([]); setCursor(-1);
    try {
      const data = await onSequence({ mode, book, chapter });
      setClips(data.clips || []);
    } catch (e) { setError(e.message || 'Could not build the sequence'); }
  };

  const playFrom = async (start) => {
    audio.current?.pause();
    const index = clips.findIndex((clip, i) => i >= start && clip.audio_uri);
    if (index < 0) { setCursor(-1); return; }
    setCursor(index); setLoading(clips[index].ref);
    try {
      const url = await signedUrl(clips[index].audio_uri);
      if (audio.current) { audio.current.src = url; await audio.current.play(); }
    } catch (e) { setError(e.message || 'Could not open the recording'); }
    finally { setLoading(''); }
  };

  const missing = clips.filter(clip => !clip.audio_uri).length;

  return (
    <section className="rounded-xl border border-border p-4 space-y-3">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <ListOrdered className="w-4 h-4" /> Playback sequence test
      </h3>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs">Situation
          <select value={mode} onChange={e => setMode(e.target.value)}
            className="block rounded-lg border border-border bg-background px-2 py-1 text-sm">
            <option value="fresh">Fresh start / after stop</option>
            <option value="same-book">Continue, same book</option>
            <option value="cross-book">Continue, different book</option>
            <option value="testament">From a testament title page</option>
          </select>
        </label>
        <label className="text-xs">Book
          <select value={book} onChange={e => { setBook(e.target.value); setChapter(1); }}
            className="block rounded-lg border border-border bg-background px-2 py-1 text-sm">
            {BIBLE_BOOKS.map(b => <option key={b.abbr} value={b.abbr}>{b.shortName}</option>)}
          </select>
        </label>
        <label className="text-xs">Chapter
          <input type="number" min={1} value={chapter} onChange={e => setChapter(Number(e.target.value))}
            className="block w-20 rounded-lg border border-border bg-background px-2 py-1 text-sm" />
        </label>
        <button className={button} disabled={busy} onClick={run}>Build sequence</button>
        <button className={button} disabled={!clips.length || !!loading} onClick={() => playFrom(0)}>
          <Play className="w-3 h-3" /> Play all in order
        </button>
      </div>
      <audio ref={audio} controls preload="none" className="w-full" aria-label="Sequence playback"
        onEnded={() => playFrom(cursor + 1)} />
      {error && <p className="text-xs text-destructive">{error}</p>}
      {clips[cursor] && <HighlightedText audio={audio} clip={clips[cursor]} />}
      {clips.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {clips.length} clips in order{missing ? ` · ${missing} not staged yet and will be skipped` : ''}
        </p>
      )}
      <ol className="divide-y divide-border text-xs">
        {clips.map((clip, index) => (
          <li key={clip.ref + index} className={`flex items-center gap-2 py-1.5 ${index === cursor ? 'bg-accent/10' : ''}`}>
            <span className="w-6 text-muted-foreground">{index + 1}</span>
            <span className="w-40 font-medium text-foreground">{clip.label}</span>
            <span className="flex-1 truncate text-muted-foreground">{clip.speech}</span>
            {clip.audio_uri
              ? <button className={button} onClick={() => playFrom(index)} disabled={loading === clip.ref}>
                  {loading === clip.ref ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                </button>
              : <span className="text-muted-foreground">missing</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}