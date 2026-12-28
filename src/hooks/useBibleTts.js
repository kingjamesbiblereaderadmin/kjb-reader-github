// Sequential verse-by-verse playback for the reader's Listen player.
//
// Audio is generated and cached per VERSE, not per chapter, for two reasons:
// a verse clip is the natural unit for highlight sync (the clip that is playing
// IS the verse to highlight, no timings to guess), and a cached verse is reused
// by every chapter replay, so credits are spent once per verse ever.
//
// Everything lives in refs behind one <audio> element so playback keeps going
// across re-renders of the 176-verse chapter around it, and so the next clip can
// be fetched while the current one plays.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_TTS_VOICE, normalizeVoice, readStored, writeStored, TTS_STORAGE } from '@/lib/tts/voices';
import { publishProgress, publishWordMark } from '@/lib/tts/speaking';
import { localAudioUrlFor } from '@/lib/tts/localAudio';
import { cachedUrl, serverAudioUrlFor, directAudioUrlFor, auditAudioUrlFor } from '@/lib/tts/offlineAudio';
import createClipBuffer from '@/lib/tts/createClipBuffer';
import createPlaybackAudio from '@/lib/tts/createPlaybackAudio';
import watchClipEnd from '@/lib/tts/watchClipEnd';
import createVersePause from '@/lib/tts/createVersePause';
import { completedWordsAt, speakingWordAt } from '@/lib/tts/wordClock';
import pronunciationRevision from '@/lib/tts/pronunciationRevision';

// Verse text arrives with the reader's markup: [italics] brackets, ¶ pilcrows
// and <<heading>> markers. None of them should be spoken.
//
// The apostrophes are the part that used to break: the King James source stores
// every one of them as a placeholder byte (U+FFFD, sometimes U+00B6 or U+000F)
// right after a letter - "his wife\uFFFDs name" - and uses the same byte for a
// real paragraph pilcrow. The renderer converts them; speech did not, so the
// engine was handed "wife\uFFFDs" and said "wife" and then the letter "s" as
// two words. Every word with an apostrophe now reaches the engine whole. The
// server cleans the text again before synthesising, so a clip sounds the same
// whether it was made here or by the bulk run.
export function cleanVerseForSpeech(raw) {
  let s = String(raw || '');
  s = s.replace(/<<[^>]*>>/g, ' ');
  s = s.replace(/([A-Za-z\]])[\u00B6\uFFFD\u000F\u2019](?=[A-Za-z\[])/g, "$1'");
  s = s.replace(/([A-Za-z\]])[\u00B6\uFFFD\u000F\u2019](?=[^A-Za-z\[]|$)/g, "$1'");
  // A placeholder standing where a letter belongs, after a space ("in \uFFFDnon
  // near to Salim"), is the \u00C6 ligature the source lost, not a pilcrow.
  s = s.replace(/(^|[\s(\[])[\u00B6\uFFFD\u000F](?=[a-z])/g, '$1\u00C6');
  s = s.replace(/[\u00B6\uFFFD\u000F]/g, ' ');
  s = s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
  s = s.replace(/[\u00C6]/g, 'Ae').replace(/[\u00E6]/g, 'ae');
  s = s.replace(/\[([^\]]*)\]/g, '$1');
  // The KJB prints whole words in capitals ("LORD", "GOD", "IN the beginning"),
  // and a neural voice can spell an all-caps word out letter by letter. Title
  // casing it changes nothing a listener hears except that it is read as a word.
  s = s.replace(/\b[A-Z]{2,}\b/g, (w) => w.charAt(0) + w.slice(1).toLowerCase());
  // A colon or semicolon printed beside a bracket is punctuation, but a speech
  // engine reads ";)" as "winky smiley" and ":(" as "sad face". The printed
  // punctuation stays; the face never reaches the voice. Real emoji go too.
  s = s.replace(/([:;])-?[)\]]/g, '$1');
  s = s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '');
  s = s.replace(/\s+([,.;:!?])/g, '$1');
  return s.replace(/\s+/g, ' ').trim();
}

// Where listening got to. Kept outside React so the place survives the player
// being rebuilt (e.g. the header being hidden or shown). Cleared by Stop and by
// reaching the end of a chapter.
let resumePoint = null; // { chapterKey, verse, time }

// Psalm 119's stanza headings are printed as capitals ("ALEPH", "BETH"). A
// speech engine given a bare capitalised word can spell it out, so they are
// spoken as a normal word: "Aleph", "Beth".
export function cleanHeadingForSpeech(raw) {
  const word = String(raw || '').replace(/[.\u00b6]/g, '').trim();
  if (!word) return '';
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

// Clips live in Base44 storage, so the URL never expires. Remembering the ones
// this device has already played means a chapter replayed tomorrow is served
// from the device itself - no function call, no cache lookup, nothing to wait
// for. Trimmed to the most recent few thousand so it can never grow unbounded.
// v2: the verses holding a word whose sense is now settled are voiced again
// (lead, bow, sow, blessed ...), so every device must ask the server for the
// fresh clip instead of playing the one it remembered.
// v3: verse 1 of a Psalm was once voiced together with its superscription, so
// the clip already said "A Psalm of David" and the player then said it again as
// the chapter's own line. Those clips are gone; asking the server again gets
// the verse on its own.
// v4: the same happened to the LAST verse of an epistle, voiced together with
// its subscription ("Written to the Romans from Corinthus…"). Those clips are
// gone too, so every device asks again.
// v5: every clip now lives in Base44 storage. Links remembered from the retired
// external clip host no longer play, and a device that kept one skipped that
// verse, so the remembered list is dropped and filled again from the server.
// v6: the last verse of an epistle was once voiced together with its closing
// note and the next book's title page, and those clips are served under the
// verse's own reference. Asking again now gets the verse on its own, so the
// remembered links are dropped and filled again from the server.
const URL_CACHE_KEY = 'kjb-tts-urls-v6';
const URL_CACHE_MAX = 4000;
const urlCache = new Map(); // `${voice}|${ref}` -> mp3 url
let urlSaveTimer = null;

function hydrateUrlCache() {
  try {
    const raw = localStorage.getItem(URL_CACHE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return;
    for (const [key, url] of Object.entries(saved)) {
      if (typeof url === 'string' && url.startsWith('http')) urlCache.set(key, url);
    }
  } catch {
    // A corrupt or unavailable store only costs a re-fetch.
  }
}

function persistUrlCache() {
  if (urlSaveTimer) return;
  urlSaveTimer = setTimeout(() => {
    urlSaveTimer = null;
    try {
      const recent = [...urlCache.entries()].slice(-URL_CACHE_MAX);
      localStorage.setItem(URL_CACHE_KEY, JSON.stringify(Object.fromEntries(recent)));
    } catch {
      // Private mode / quota: playback still works, it just is not remembered.
    }
  }, 400);
}

hydrateUrlCache();

// A verse that cannot be voiced right now is usually a throttled speech
// resource or a hiccup in the proxy, and both clear within seconds. Waiting and
// asking again is what stops a chapter from dying on its third verse.
// How many verses ahead of the one speaking are fetched. One or two ahead left
// the reader waiting part-way through a chapter: a run of short verses is read
// faster than they can be downloaded, so the next verse arrived late even though
// the opening ones were ready.
const LOOK_AHEAD = 8;
const RETRY_DELAYS = [1500, 3500, 7000, 15000];
// How long a clip may sit with a frozen media clock before it is treated as
// stalled. Long enough to ride out a phone buffering a streamed verse, short
// enough that the reading never appears to have died.
const STALL_GRACE_MS = 12000;
const FINAL_CODES = new Set(['no_key', 'bad_key', 'quota', 'too_long', 'method_not_allowed']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Clips are keyed by verse reference, not by the verse text: the text that
// reaches this hook has been through the reader's apostrophe/override pipeline,
// so hashing it would miss clips generated from the same verse anywhere else
// (a bulk run, another device, a corrected verse). The reference is stable.
const needsPronunciationRefresh = pronunciationRevision;

function audioCacheKey(clip, voice) {
  const revision = clip.h25 ? 'h25' : clip.h22 ? 'h22' : needsPronunciationRefresh(clip.text);
  return `${voice}|${clip.ref || clip.text}${revision ? `|pronunciation-${revision}` : ''}`;
}

async function audioUrlFor(clip, voice) {
  // Playback is read-only: use the native bundle, a user's offline download,
  // or the already-generated Base44 audio index. Never synthesize on demand.
  const local = await localAudioUrlFor(clip.ref);
  if (local) return local;

  const audit = await auditAudioUrlFor(clip.ref);
  if (audit) return audit;

  const stored = await cachedUrl(clip.ref);
  if (stored) return stored;

  const serverUrl = await serverAudioUrlFor(clip.ref);
  if (serverUrl) return serverUrl;

  // Recorded since this device downloaded the index: ask for this one clip
  // directly instead of waiting for the whole list to be rebuilt.
  const direct = await directAudioUrlFor(clip.ref);
  if (direct) return direct;

  throw Object.assign(
    new Error('This recording is not available in the stored audio library.'),
    { code: 'audio_missing' },
  );
}

export default function useBibleTts({ verses, chapterKey, subscript, colophon, titleText = '', titlePageText = '', endMarker = '', onChapterEnd, announcement = null, warm = false }) {
  const [voice, setVoiceState] = useState(() => normalizeVoice(readStored(TTS_STORAGE.voice, DEFAULT_TTS_VOICE)));
  const [rate, setRateState] = useState(() => Number(readStored(TTS_STORAGE.rate, 1)) || 1);
  const [status, setStatus] = useState('idle'); // idle | loading | playing | paused | error
  // True while the "Genesis, chapter 3" announcement plays before verse 1, so
  // the reader can highlight the book name and chapter line instead of a verse.
  const [introChapterKey, setIntroChapterKey] = useState(null);
  const introActive = introChapterKey === chapterKey;
  const [index, setIndex] = useState(-1);
  // Requested audio can still be loading. Only the media's playing event may
  // move the reader to a new verse or chapter announcement.
  // Keep the actual clip identity, not an index into a chapter that can change.
  const [highlightClip, setHighlightClip] = useState(null);
  const [audibleClip, setAudibleClip] = useState(null);
  const [error, setError] = useState('');

  const audioRef = useRef(null);
  const playbackRef = useRef(null);
  const ensurePlayback = useCallback(() => {
    if (!playbackRef.current) playbackRef.current = createPlaybackAudio();
    return playbackRef.current;
  }, []);
  const tokenRef = useRef(0);
  // Only a natural chapter ending may carry the existing media resource into
  // the next chapter. Manual navigation and Stop still invalidate the run.
  const chapterHandoffRef = useRef(null);
  const playAtRef = useRef(null);
  const playClipRef = useRef(null);
  // How many times each clip has had to be asked for again, so the wait between
  // attempts can grow. A clip is never skipped: it keeps being asked for until
  // it plays, so the reading may pause but never loses a verse.
  const attemptsRef = useRef(new Map());
  const retryTimerRef = useRef(0);
  // Timer that catches a clip whose request hangs: no audio, no error event.
  const stallRef = useRef(0);
  const voiceRef = useRef(voice);
  const rateRef = useRef(rate);
  voiceRef.current = voice;
  rateRef.current = rate;
  // Which speaker the reading comes out of ('' = the system default). Remembered
  // per device, like the voice and the speed.
  const [sinkId, setSinkIdState] = useState(() => readStored(TTS_STORAGE.sink, '') || '');
  const sinkRef = useRef(sinkId);
  sinkRef.current = sinkId;
  const statusRef = useRef(status);
  statusRef.current = status;
  // The clip the reading is meant to be on, and when it last actually sounded.
  // The watchdog below reads them to put the reading back on its feet after any
  // failure path that could not resume by itself.
  const indexRef = useRef(-1);
  const lastSoundRef = useRef(Date.now());

  // Only Chromium exposes setSinkId, so this is a no-op on Safari and iOS.
  const applySink = useCallback((el) => {
    if (!el || typeof el.setSinkId !== 'function') return;
    el.setSinkId(sinkRef.current || '').catch(() => {});
  }, []);
  // A spoken label ("Chapter 2") queued to play before the next verse — used
  // when playback rolls into a new chapter so the listener is told where they
  // are without the reader having to say the book name again.
  const introRef = useRef(null);
  // Pause pressed while a clip is still being fetched must hold once it lands.
  const holdRef = useRef(false);
  const fetchingRef = useRef(false);
  const startAtRef = useRef(0);
  // A resume that opens with a note printed above the verse (the Psalm
  // superscription, a Hebrew stanza name) still has to pick the saved verse up
  // where it was left once that note has been read.
  const preVerseStartRef = useRef(null);
  // A start that opens with the chapter's superscription still has to go to the
  // verse listening began on once that note has been read.
  const afterSubIndexRef = useRef(null);
  // Called when the last verse finishes, so the player can roll on to the next
  // chapter. Held in a ref so a new handler never restarts playback.
  const onEndRef = useRef(onChapterEnd);
  onEndRef.current = onChapterEnd;
  // "Genesis, chapter 3", built by the player. Any start of listening that is
  // not a pause being lifted (a saved place resumed, a chapter started again
  // after the app was closed or another chapter was opened) says where the
  // reader is before it reads the verse.
  const announcementRef = useRef(announcement);
  announcementRef.current = announcement;

  // The chapter's printed furniture is spoken too, in the order it is read: the
  // Psalm superscription before verse 1, a Hebrew stanza letter before its
  // stanza, and the epistle subscription after the last verse. Each gets its own
  // reference ("PSA:3:sub", "PSA:119:h1", "ROM:16:col") so it is cached and
  // billed once, exactly like a verse, and so adding it never invalidates a
  // verse clip that is already voiced.
  const clips = useMemo(() => {
    const list = [];
    const key = chapterKey || '';
    // A cover page is read in the words printed on it. Where the reader is (the
    // book's full name, then its chapter number) is said by the chapter the
    // cover opens, once the book has flipped to that chapter's first text page.
    const cover = cleanVerseForSpeech(titleText);
    if (cover) {
      // A testament's printed title page is read out in the words printed on the
      // page itself — and nothing else. The book's name is NOT read over the
      // cover: it belongs to the chapter the cover opens, so it is heard once
      // the book has flipped to its first text page. A cover that prints no
      // words of its own has nothing else to read, so it names its book here.
      const page = cleanVerseForSpeech(titlePageText);
      if (page) {
        list.push({ verse: 0, kind: 'title', text: page, ref: `${key}:title` });
        return list;
      }
      list.push({ verse: 0, kind: 'title', text: cover, ref: `${key}:book-full` });
      return list;
    }
    const sub = cleanVerseForSpeech(subscript);
    if (sub) list.push({ verse: 0, kind: 'sub', text: sub, ref: `${key}:sub` });
    (verses || []).forEach((v) => {
      const n = Number(v.verse);
      const head = cleanHeadingForSpeech(v.heading);
      if (head) list.push({ verse: n, kind: 'heading', text: head, ref: `${key}:h${n}` });
      const text = cleanVerseForSpeech(v.text);
      // A verse whose printed text sets a colon or semicolon against a closing
      // bracket ("(…truth;)") was voiced before the face was stripped, and the
      // corrected take is stored under its own key. The speech text no longer
      // holds the bracket, so the signal comes from the verse as printed.
      const h22 = /[;:]\s*[)\]]/.test(String(v.text || '')) || undefined;
      if (text) list.push({ verse: n, kind: 'verse', text, ref: `${key}:${n}`, h22 });
    });
    // The chapter's furniture is spoken once. A colophon that repeats the last
    // verse, or a closing line that repeats the colophon, was heard twice in a
    // row; the listener should hear each of these lines once, as printed.
    const sameWords = (a, b) => String(a || '').replace(/\s+/g, ' ').trim().toLowerCase()
      === String(b || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const lastText = () => list.length ? list[list.length - 1].text : '';
    const col = cleanVerseForSpeech(colophon);
    if (col && !sameWords(col, lastText())) list.push({ verse: 0, kind: 'col', text: col, ref: `${key}:col` });
    // "The End of the Prophets" after Malachi 4, "The End" after Revelation 22:
    // the closing line the reader sees, read after the last verse.
    const end = cleanVerseForSpeech(endMarker);
    if (end && !sameWords(end, lastText())) list.push({ verse: 0, kind: 'end', text: end, ref: `${key}:end` });
    // The verse that closes a stanza was once voiced together with the stanza
    // name printed under it ("…utterly. Beth"), so the name was heard twice: at
    // the end of that verse and again as its own line. Those takes are asked for
    // again under their own key, so the verse plays on its own.
    for (let i = 1; i < list.length; i += 1) {
      if (list[i].kind === 'heading' && list[i - 1].kind === 'verse') list[i - 1].h25 = true;
    }
    return list;
  }, [verses, chapterKey, subscript, colophon, titleText, titlePageText, endMarker]);
  const lastClipRef = useRef(null);
  const clipsRef = useRef(clips);
  clipsRef.current = clips;

  const bufferRef = useRef(null);
  if (!bufferRef.current) bufferRef.current = createClipBuffer(audioUrlFor);

  // Pressing Listen used to open on a second or two of silence: nothing is
  // fetched until a clip is asked for, and the announcement, verse 1 and the
  // verse after it are three separate downloads. While the player is open and
  // silent, those opening clips are fetched in the background, so the first
  // press speaks at once.
  useEffect(() => {
    if (!warm || statusRef.current !== 'idle' || !clips.length) return;
    const intro = announcementRef.current;
    const opening = [
      ...(Array.isArray(intro) ? intro : intro ? [intro] : []),
      ...clips.slice(0, 2),
    ];
    opening.forEach((clip) => bufferRef.current?.prepare(clip, voiceRef.current).catch(() => {}));
  }, [warm, clips]);
  const activeBufferRef = useRef(null);
  const endCleanupRef = useRef(null);
  const versePauseRef = useRef(null);
  if (!versePauseRef.current) versePauseRef.current = createVersePause();

  const adoptBuffered = useCallback(async (prepared, valid, continuing) => {
    endCleanupRef.current?.();
    endCleanupRef.current = null;
    const el = await ensurePlayback().adopt(prepared, valid, continuing);
    if (!el || !valid()) return null;
    activeBufferRef.current?.release();
    activeBufferRef.current = prepared;
    audioRef.current = el;
    applySink(el);
    return el;
  }, [applySink, ensurePlayback]);

  const clearStall = () => {
    if (stallRef.current) {
      clearTimeout(stallRef.current);
      clearInterval(stallRef.current);
      stallRef.current = 0;
    }
  };

  // Ask for the same clip again, waiting a little longer each time. Nothing is
  // ever stepped over: a verse the speech service could not deliver yet is
  // retried until it plays, so the reading never skips and never dies.
  const hardStop = useCallback(() => {
    tokenRef.current += 1;
    chapterHandoffRef.current = null;
    clearStall();
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = 0;
    }
    attemptsRef.current.clear();
    endCleanupRef.current?.();
    endCleanupRef.current = null;
    bufferRef.current?.clear();
    versePauseRef.current?.clear();
    activeBufferRef.current?.release();
    activeBufferRef.current = null;
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.onended = el.onerror = el.ontimeupdate = el.onplaying = el.onloadedmetadata = null;
    }
    playbackRef.current?.reset();
    audioRef.current = null;
    publishProgress(0);
    publishWordMark(null, -1);
    setIndex(-1);
    setHighlightClip(null);
    setAudibleClip(null);
    setIntroChapterKey(null);
    setStatus('idle');
  }, []);

  // A manual chapter change stops playback, including a paused session. An
  // automatic handoff keeps the same open stream and its autoplay permission.
  const chapterAtRef = useRef(chapterKey);
  useEffect(() => {
    if (chapterAtRef.current === chapterKey) return;
    chapterAtRef.current = chapterKey;
    resumePoint = null;
    const handoff = chapterHandoffRef.current;
    if (handoff?.token === tokenRef.current && !handoff.to) {
      handoff.to = chapterKey;
      return;
    }
    hardStop();
  }, [chapterKey, hardStop]);

  // A clip that will not load is asked for again — waiting a little longer each
  // time — instead of ending the reading on that verse. A slow download, a
  // dropped request or a stream that stalls is exactly what used to stop
  // playback after a few verses: the failure went straight to an error state and
  // nothing was ever asked for again. The wait grows to a few seconds and then
  // stays there, and the verse is asked for again for as long as it takes: no
  // verse is ever stepped over. Owner's rule (2026-12-10): a chapter is read
  // whole, so the reading may pause on a verse but never loses one. onFail is
  // kept in the signature because the player hands the same step forward for
  // both, but it is deliberately never called from here.
  const retryClip = useCallback((clip, token, onDone, onFail, onStarted) => {
    const key = audioCacheKey(clip, voiceRef.current);
    const attempt = (attemptsRef.current.get(key) || 0) + 1;
    attemptsRef.current.set(key, attempt);
    const delay = RETRY_DELAYS[Math.min(attempt, RETRY_DELAYS.length) - 1];
    setStatus('loading');
    setError(clip.kind === 'verse'
      ? `Waiting for verse ${clip.verse}\u2019s recording\u2026`
      : 'Waiting for this recording\u2026');
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = 0;
      if (token === tokenRef.current) playClipRef.current?.(clip, token, onDone, onFail, onStarted);
    }, delay);
  }, []);

  const playClip = useCallback(async (clip, token, onDone, onFail, onStarted) => {
    // A pending retry for an older clip must never fire over this one.
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = 0;
    }
    setStatus('loading');
    setError('');
    fetchingRef.current = true;
    // Manual jumps silence the old verse immediately. A natural handoff must
    // NOT pause the continuous stream and release the phone's media session.
    const outgoing = audioRef.current;
    if (!outgoing?.continuous || outgoing.kjbRunToken !== token) outgoing?.pause();

    let prepared;
    try {
      prepared = await bufferRef.current.take(clip, voiceRef.current);
    } catch (err) {
      if (token === tokenRef.current) {
        fetchingRef.current = false;
        setIntroChapterKey(null);
        const raw = String(err?.message || '');
        const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || /failed to fetch|load failed|networkerror|network request failed/i.test(raw);
        setError(offline ? 'Waiting for a connection. The reading resumes on this verse.' : (raw || 'Waiting for the speech service\u2026'));
        // Try this same verse again rather than stopping the chapter here.
        retryClip(clip, token, onDone, onFail, onStarted);
      }
      return false;
    }
    if (token !== tokenRef.current) {
      prepared?.release();
      return false;
    }
    if (!prepared) {
      retryClip(clip, token, onDone, onFail, onStarted);
      return false;
    }

    const el = await adoptBuffered(prepared, () => token === tokenRef.current,
      outgoing?.continuous && outgoing.kjbRunToken === token);
    if (!el || token !== tokenRef.current) { prepared.release(); return false; }
    fetchingRef.current = false;
    el.kjbRunToken = token;
    // The element is reused, so clip identity also guards every late callback.
    const isCurrent = () => token === tokenRef.current && activeBufferRef.current === prepared;
    clearStall();
    publishProgress(0, clip.ref);
    publishWordMark(clip.ref, -1);

    // The pause baked into the start and end of each clip is what a listener
    // hears as a gap between verses (see clipTrim). Measured while the clip was
    // being buffered: the head is skipped below, and the reading steps on as soon
    // as only the tail is left. A clip that could not be measured plays exactly
    // as it did before.
    const trim = prepared.trim;
    let finished = false;
    // The word being spoken is worked out from the audio element's own clock on
    // every frame: timeupdate (below) is far too coarse to keep a word mark on
    // the word the voice is actually on.
    let wordFrame = 0;
    const stopWordMark = () => {
      if (wordFrame) cancelAnimationFrame(wordFrame);
      wordFrame = 0;
    };
    const stepWordMark = () => {
      wordFrame = 0;
      if (finished || !isCurrent() || el.paused) return;
      if (prepared.wordClock) publishWordMark(clip.ref, speakingWordAt(prepared.wordClock, el.currentTime, el.playbackRate));
      wordFrame = requestAnimationFrame(stepWordMark);
    };
    const startWordMark = () => {
      stopWordMark();
      wordFrame = requestAnimationFrame(stepWordMark);
    };
    const finish = () => {
      if (finished || !isCurrent()) return;
      finished = true;
      stopWordMark();
      clearStall();
      endCleanupRef.current?.();
      endCleanupRef.current = null;
      el.onended = el.ontimeupdate = el.onerror = el.onplaying = el.onloadedmetadata = null;
      if (!el.continuous) el.pause();
      publishProgress(1, clip.ref, prepared.wordClock?.length ?? null);
      console.debug('[KJB TTS] clip finished', {
        ref: clip.ref, kind: clip.kind,
        currentTime: Number(el.currentTime.toFixed(3)),
        duration: Number.isFinite(el.duration) ? Number(el.duration.toFixed(3)) : null,
        at: new Date().toISOString(),
      });
      onDone();
    };

    // Owner 2026-12-04: a verse clip is cut short once only its closing silence
    // is left, and stopping a waveform dead at full amplitude is what makes the
    // small click heard after some verses. A few milliseconds of fade removes
    // it without touching the words, and the volume is put back for the next
    // verse before that one starts.
    let cutting = false;
    const cutShort = () => {
      if (cutting || finished) return;
      cutting = true;
      const from = el.volume;
      const steps = 5;
      let i = 0;
      const tick = () => {
        if (finished || !isCurrent()) return;
        i += 1;
        el.volume = Math.max(0, from * (1 - i / steps));
        if (i < steps) { setTimeout(tick, 3); return; }
        finish();
        el.volume = from;
      };
      setTimeout(tick, 3);
    };

    // A clip that will not load must never leave the chapter silent. Its
    // remembered URL is dropped and the very same verse is asked for again —
    // never stepped over — until it sounds.
    const clipKey = audioCacheKey(clip, voiceRef.current);
    let failed = false;
    const recover = () => {
      if (failed || !isCurrent()) return;
      failed = true;
      finished = true;
      stopWordMark();
      clearStall();
      endCleanupRef.current?.();
      endCleanupRef.current = null;
      el.onended = el.ontimeupdate = el.onerror = el.onplaying = el.onloadedmetadata = null;
      el.pause();
      urlCache.delete(clipKey);
      persistUrlCache();
      // The clip would not sound: ask for it again (a stalled stream or a slow
      // download usually clears on the next try) instead of ending the reading.
      retryClip(clip, token, onDone, onFail, onStarted);
    };
    el.onerror = recover;
    // A clip can fall silent without any event saying so: a request that hangs
    // before the first sound, a stream that stalls part-way through a verse, or
    // an element the phone quietly suspended. This heartbeat watches the media
    // clock for as long as the clip is meant to be playing: it nudges a frozen
    // element back to life, and only gives up on the clip after two nudges, so
    // the reading can never just stop.
    let lastClock = -1;
    let quietSince = Date.now();
    let nudges = 0;
    stallRef.current = setInterval(() => {
      if (finished || failed || !isCurrent()) return;
      // Nothing is wrong while the app is in the background: the phone suspends
      // media on purpose, and the wake handler resumes it on return.
      if (document.hidden || holdRef.current) {
        lastClock = el.currentTime;
        quietSince = Date.now();
        return;
      }
      if (el.error) { recover(); return; }
      if (el.currentTime !== lastClock) {
        lastClock = el.currentTime;
        quietSince = Date.now();
        nudges = 0;
        return;
      }
      if (Date.now() - quietSince < STALL_GRACE_MS) return;
      quietSince = Date.now();
      if (nudges < 2) {
        nudges += 1;
        el.play().catch(() => {});
        return;
      }
      recover();
    }, 2000);
    const verseClip = clip.verse != null;
    let startAt = 0;
    if (verseClip) {
      startAt = startAtRef.current;
      startAtRef.current = 0;
    }
    // A saved resume point is further in than any leading silence, so it wins.
    const startOffset = startAt > 0 ? startAt : (trim ? trim.lead : 0);
    if (startOffset > 0 && (!el.continuous || el.currentTime < startOffset || startAt > 0)) {
      if (el.readyState >= 1) el.currentTime = startOffset;
      else el.onloadedmetadata = () => { if (isCurrent()) el.currentTime = startOffset; };
    }
    // The verse being read is washed whole, not word by word. How far the clip
    // has got is reported too, so the book view can turn the page when the voice
    // passes the foot of the page a long verse starts on.
    el.ontimeupdate = () => {
      if (finished || !isCurrent()) return;
      lastSoundRef.current = Date.now();
      // The clip is playing, so it no longer counts as a verse that failed
      // earlier. (The stall heartbeat keeps running while it plays.)
      attemptsRef.current.delete(clipKey);
      // Only the clip's closing silence is left: move to the next verse now
      // instead of waiting the pause out. The played-time guard keeps a very
      // short clip (a stanza letter, say) from being stepped over entirely.
      if (trim && trim.tail > 0 && el.duration && el.duration - el.currentTime <= trim.tail
          && el.currentTime - startOffset > 0.25) {
        cutShort();
        return;
      }
      const lead = trim?.lead || 0;
      const spokenDuration = el.duration - lead - (trim?.tail || 0);
      const completed = prepared.wordClock ? completedWordsAt(prepared.wordClock, el.currentTime) : null;
      if (prepared.wordClock) publishWordMark(clip.ref, speakingWordAt(prepared.wordClock, el.currentTime, el.playbackRate));
      publishProgress(spokenDuration > 0 ? (el.currentTime - lead) / spokenDuration : 0, clip.ref, completed);
      if (verseClip && resumePoint) resumePoint.time = el.currentTime;
    };
    el.playbackRate = rateRef.current;
    let started = false;
    el.onplaying = () => {
      if (finished || !isCurrent()) return;
      lastSoundRef.current = Date.now();
      startWordMark();
      if (!started) {
        started = true;
        console.debug('[KJB TTS] clip started', {
          ref: clip.ref, kind: clip.kind,
          currentTime: Number(el.currentTime.toFixed(3)),
          at: new Date().toISOString(),
        });
        setAudibleClip(clip);
        onStarted?.();
      }
      if (!holdRef.current) setStatus('playing');
    };
    el.onended = finish;
    endCleanupRef.current = watchClipEnd(el, trim?.tail || 0, finish, () => el.ontimeupdate?.());

    if (holdRef.current) {
      setStatus('paused');
      return true;
    }

    try {
      await el.play();
    } catch (err) {
      if (!isCurrent() || holdRef.current || finished) return true;
      // Autoplay blocked (iOS needs the first tap to come from a real gesture):
      // that is a pause the listener resumes, not a broken clip.
      if (err?.name === 'NotAllowedError') {
        setStatus('paused');
        return true;
      }
      // A play() interrupted by a pause, a seek or a source change is not a
      // broken clip: ask it to start again rather than throwing the verse away.
      if (err?.name === 'AbortError') {
        try {
          await el.play();
        } catch {
          if (isCurrent() && !holdRef.current && !finished) recover();
          return true;
        }
      } else {
        // The clip itself would not start: ask for this same verse again.
        recover();
        return true;
      }
    }
    if (!finished && isCurrent() && !holdRef.current) setStatus('playing');
    return true;
  }, [adoptBuffered, retryClip]);

  playClipRef.current = playClip;

  // The clips after the one playing are fetched while it plays, so the next
  // verse starts the moment this one ends instead of showing "Preparing…".
  // Resolving the URL is only half of that wait: the mp3 itself still has to be
  // downloaded, which a hidden <audio> element does now so the player reads it
  // from the media cache when its turn comes.
  const prefetch = useCallback((clip) => {
    if (clip) bufferRef.current.prepare(clip, voiceRef.current).catch(() => {});
  }, []);
  // Append just the next recording while the current one is audible. Keeping
  // this ordered avoids playing fast downloads ahead of earlier verses.
  const prefetchStream = useCallback((clip, token) => {
    if (!clip || !audioRef.current?.continuous) return;
    bufferRef.current.prepare(clip, voiceRef.current).then((prepared) => {
      if (prepared && token === tokenRef.current) playbackRef.current?.prefetch(prepared);
    }).catch(() => {});
  }, []);

  // Move the reading to another speaker, now and for every clip after it: the
  // element playing, plus the ones already buffering the next verses.
  const setSink = useCallback((id) => {
    const next = id || '';
    setSinkIdState(next);
    sinkRef.current = next;
    writeStored(TTS_STORAGE.sink, next);
    applySink(audioRef.current);
  }, [applySink]);

  const playAt = useCallback(async (i, token) => {
    versePauseRef.current.clear();
    if (token !== tokenRef.current) return;
    const list = clipsRef.current;
    if (!list.length) return;
    // A note printed above the verse has just been read on the way in to a
    // resumed verse: start that verse where it was left, not from its first word.
    if (preVerseStartRef.current != null && list[i]?.kind === 'verse') {
      startAtRef.current = preVerseStartRef.current;
      preVerseStartRef.current = null;
    }
    // The superscription printed above verse 1 has just been read on the way in
    // to a verse further down the chapter: go straight to that verse instead of
    // carrying on from verse 1.
    if (afterSubIndexRef.current != null && i > 0) {
      const target = afterSubIndexRef.current;
      afterSubIndexRef.current = null;
      if (target !== i) return playAtRef.current?.(target, token);
    }
    // Furniture (a colophon, a subscription, a closing line, a stanza name) is
    // never read twice back to back: if the clip about to play repeats the
    // words just spoken in this chapter, step over it. This is the belt to the
    // clip list's braces, so no path can make the listener hear it twice.
    const FURNITURE = ['col', 'end', 'sub', 'heading', 'title'];
    const just = lastClipRef.current;
    const words = (c) => String(c?.text || '').replace(/\s+/g, ' ').trim().toLowerCase();
    // list[i] is undefined once the chapter has run out, and the end-of-chapter
    // path below still has to run, so the guard only ever reads a real clip.
    if (just && list[i] && just.chapterKey === chapterKey && FURNITURE.includes(list[i].kind)
        && words(list[i]) === just.words) {
      return playAtRef.current?.(i + 1, token);
    }
    holdRef.current = false;
    if (i < 0 || i >= list.length) {
      // End of the chapter. The player decides whether that means "stop" or
      // "carry on into the next chapter" — this hook does not navigate.
      resumePoint = null;
      setStatus('idle');
      setIndex(-1);
      indexRef.current = -1;
      setHighlightClip(null);
      chapterHandoffRef.current = { from: chapterKey, to: null, token };
      if (onEndRef.current?.() !== true) {
        chapterHandoffRef.current = null;
        audioRef.current?.pause();
      }
      return;
    }

    const queuedIntro = introRef.current;
    if (queuedIntro) {
      const queue = Array.isArray(queuedIntro) ? queuedIntro : [queuedIntro];
      const intro = queue[0];
      introRef.current = queue.length > 1 ? queue.slice(1) : null;
      // Warm the verse while the label speaks, and do not move the highlight
      // until the verse itself starts: the book name and chapter line carry the
      // highlight for as long as the announcement lasts.
      for (let ahead = 0; ahead <= LOOK_AHEAD; ahead += 1) prefetch(list[i + ahead]);
      const fallThrough = () => {
        if (!introRef.current) setIntroChapterKey(null);
        playAtRef.current?.(i, token);
      };
      const announced = await playClip(intro, token, fallThrough, fallThrough, () => {
        setHighlightClip(null);
        setIntroChapterKey(chapterKey);
        const nextIntro = Array.isArray(introRef.current) ? introRef.current[0] : introRef.current;
        prefetchStream(nextIntro || list[i], token);
      });
      // A chapter announcement that cannot be fetched must never strand
      // playback on a silent "Listening": fall through to the verse itself.
      if (!announced && token === tokenRef.current) fallThrough();
      return;
    }

    // Clear the previous clip's clock BEFORE exposing the next verse. A slow
    // lookup used to leave its 90%-played value attached to the new verse,
    // making the scroll follower jump straight to that verse's final lines.
    publishProgress(0, list[i].ref);
    setIntroChapterKey(null);
    setIndex(i);
    indexRef.current = i;
    // The wash follows the verse the reading has moved to, not the one whose
    // audio has begun. Waiting for the element's own "playing" event left the
    // highlight a beat behind at every verse boundary — the breath between
    // verses plus the clip handover all had to pass first — so the mark arrived
    // noticeably after the voice did. Set here, it lands with the verse.
    setHighlightClip(list[i]);
    lastSoundRef.current = Date.now();
    resumePoint = { chapterKey, verse: list[i].verse, time: startAtRef.current };
    // Start the requested clip before competing next-verse downloads.
    const advance = () => {
      // The verse has been spoken to its last word, so the reading has already
      // moved on: hand the wash (and, in the book, the page turn) to the next
      // verse now, instead of leaving the finished verse lit through the breath
      // between clips and the handover that follows it.
      if (token === tokenRef.current && list[i + 1]) setHighlightClip(list[i + 1]);
      const nextClip = () => { if (token === tokenRef.current) playAtRef.current?.(i + 1, token); };
      // The continuous stream retains the recordings' own breathing space.
      // Pausing it and waiting on a timer here lets a phone suspend playback
      // at EVERY verse boundary. Advance immediately without ending the session.
      if (audioRef.current?.continuous) { nextClip(); return; }
      if (list[i].kind === 'sub') {
        console.debug('[KJB TTS] transition pause', { after: list[i].ref, milliseconds: 350 });
        versePauseRef.current.wait(nextClip, 350);
      } else if (list[i].kind === 'verse') {
        console.debug('[KJB TTS] transition pause', { after: list[i].ref, milliseconds: 350 });
        versePauseRef.current.wait(nextClip, 350);
      } else nextClip();
    };
    // What was last HEARD is recorded only once the clip actually sounds. It used
    // to be recorded before the chapter announcement played, so the announcement's
    // own fall-through found the superscription already "said" and skipped it —
    // Listen read "Psalms, chapter 24" and went straight to verse 1, and the
    // superscription only came out after stepping back a verse.
    const playing = playClip(list[i], token, advance, advance, () => {
      setHighlightClip(list[i]);
      lastClipRef.current = { chapterKey, kind: list[i].kind, words: words(list[i]) };
      const following = list[0]?.kind === 'sub' && i === 0 && afterSubIndexRef.current != null
        ? afterSubIndexRef.current : i + 1;
      prefetchStream(list[following], token);
    });
    for (let ahead = 1; ahead <= LOOK_AHEAD; ahead += 1) prefetch(list[i + ahead]);
    await playing;
  }, [playClip, chapterKey, prefetch, prefetchStream]);

  playAtRef.current = playAt;

  const start = useCallback((fromVerse, intro = null, continuing = false) => {
    const list = clipsRef.current;
    if (!list.length) return;
    const handoff = chapterHandoffRef.current;
    const carrySession = continuing && handoff?.token === tokenRef.current && handoff.to === chapterKey;
    chapterHandoffRef.current = null;
    if (!carrySession) ensurePlayback().unlock();
    // Any earlier opening note has been dealt with: a new press starts clean.
    afterSubIndexRef.current = null;
    let i = 0;
    if (fromVerse != null) {
      const n = Number(fromVerse);
      const found = list.findIndex((c) => c.verse === n && c.kind === 'verse');
      i = found >= 0 ? found : Math.max(0, list.findIndex((c) => c.verse === n));
      // What is printed ABOVE the verse being started at is read first: a
      // Psalm's superscription before verse 1, a Hebrew stanza letter (ALEPH)
      // before its stanza. Both sat just before the verse in the chapter's
      // order, so every press of Listen stepped straight over them.
      if (found > 0) {
        let j = found;
        while (j > 0 && list[j - 1].kind === 'heading' && list[j - 1].verse === n) j -= 1;
        // The superscription belongs to the whole chapter, not to verse 1: it is
        // read first however far down the chapter listening starts, and the
        // reading then goes straight to the verse it began on.
        if (list[0]?.kind === 'sub') {
          if (j > 0) afterSubIndexRef.current = j;
          j = 0;
        }
        i = j;
      }
    }
    startAtRef.current = 0;
    introRef.current = intro;
    // A fresh press starts a fresh run, so what was heard in the previous one
    // (the superscription, a closing note) must not count as "just said" — it
    // would otherwise be stepped over on a restart of the same chapter.
    lastClipRef.current = null;
    // A fresh press starts the waiting over for every verse.
    attemptsRef.current.clear();
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = 0;
    }
    // Don't keep showing the old verse while the chapter announcement plays.
    if (intro) setIndex(-1);
    if (!carrySession) tokenRef.current += 1;
    playAt(i, tokenRef.current);
  }, [playAt, ensurePlayback, chapterKey]);

  // Continue from the saved place in this chapter. False if there isn't one.
  // Picking listening up again is a fresh start, not a pause being lifted, so
  // the book and chapter are named first: a reader who closed the app or went
  // to another chapter and pressed play was dropped straight into a verse with
  // no word of where it was.
  const resumeSaved = useCallback(() => {
    if (!resumePoint || resumePoint.chapterKey !== chapterKey) return false;
    const list = clipsRef.current;
    const i = list.findIndex((c) => c.verse === resumePoint.verse && c.kind !== 'sub' && c.kind !== 'col');
    if (i < 0) return false;
    ensurePlayback().unlock();
    const time = resumePoint.time || 0;
    // What is printed above the verse is read first, exactly as a fresh start
    // at that verse reads it: a Psalm's superscription before verse 1, a Hebrew
    // stanza name (ALEPH, BETH) before its stanza. The verse itself then picks
    // up where it was left.
    let j = i;
    while (j > 0 && list[j - 1].kind === 'heading' && list[j - 1].verse === resumePoint.verse) j -= 1;
    if (resumePoint.verse === 1 && list[0]?.kind === 'sub') j = 0;
    const fromNote = j < i;
    startAtRef.current = fromNote ? 0 : time;
    preVerseStartRef.current = fromNote && time > 0 ? time : null;
    if (fromNote) lastClipRef.current = null;
    introRef.current = announcementRef.current || null;
    if (introRef.current) setIndex(-1);
    tokenRef.current += 1;
    playAt(j, tokenRef.current);
    return true;
  }, [chapterKey, playAt, ensurePlayback]);

  // Where this chapter's listening had got to, if anywhere. A refresh reloads
  // the page with the audio stopped, and the reader is left looking at whatever
  // offset the browser restored rather than the verse they were hearing; this
  // is what lets the player put them back on it.
  const savedPoint = useCallback(() => (
    resumePoint && resumePoint.chapterKey === chapterKey && resumePoint.verse != null
      ? { verse: resumePoint.verse, time: resumePoint.time || 0 }
      : null
  ), [chapterKey]);

  const stop = useCallback(() => {
    resumePoint = null;
    afterSubIndexRef.current = null;
    hardStop();
  }, [hardStop]);

  const pause = useCallback(() => {
    holdRef.current = true;
    versePauseRef.current.pause();
    audioRef.current?.pause();
    setStatus((s) => (s === 'playing' || s === 'loading' ? 'paused' : s));
  }, []);

  const resume = useCallback(() => {
    ensurePlayback().unlock();
    holdRef.current = false;
    if (versePauseRef.current.resume()) { setStatus('playing'); return; }
    // Still fetching: the element holds the previous clip, so don't replay it.
    // A failed fetch also leaves the previous clip loaded: retry this verse.
    if (status === 'error' && index >= 0) {
      tokenRef.current += 1;
      playAt(index, tokenRef.current);
      return;
    }
    if (fetchingRef.current) {
      setStatus('loading');
      return;
    }
    const el = audioRef.current;
    if (el?.src && !el.error) {
      el.play().then(() => setStatus('playing')).catch(() => { resumeSaved(); });
      return;
    }
    if (resumeSaved()) return;
    // Nothing was loaded to carry on from, so this is listening starting over:
    // name the book and chapter before the verse, exactly as a press does.
    start(index >= 0 ? clipsRef.current[index]?.verse : null, announcementRef.current);
  }, [index, status, start, playAt, resumeSaved, ensurePlayback]);

  const toggle = useCallback(() => {
    if (status === 'playing' || status === 'loading') pause();
    else resume();
  }, [pause, resume, status]);

  const next = useCallback(() => {
    const target = index + 1;
    tokenRef.current += 1;
    playAt(target, tokenRef.current);
  }, [index, playAt]);

  const prev = useCallback(() => {
    versePauseRef.current.clear();
    holdRef.current = false;
    // Restart the current verse first (like a chapter repeat), then step back.
    const el = audioRef.current;
    if (el && el.currentTime > 2 && index >= 0) {
      startAtRef.current = 0;
      tokenRef.current += 1;
      playAt(index, tokenRef.current);
      return;
    }
    tokenRef.current += 1;
    playAt(Math.max(index - 1, 0), tokenRef.current);
  }, [index, playAt]);

  const setVoice = useCallback((id) => {
    setVoiceState(id);
    writeStored(TTS_STORAGE.voice, id);
    if (index >= 0) {
      tokenRef.current += 1;
      playAt(index, tokenRef.current);
    }
  }, [index, playAt]);

  const setRate = useCallback((value) => {
    setRateState(value);
    writeStored(TTS_STORAGE.rate, value);
    if (audioRef.current) audioRef.current.playbackRate = value;
  }, []);

  // The reading must never stop on its own. Every failure path above tries to
  // resume the same verse, but a retry belongs to the request that scheduled it:
  // a chapter change, a voice change or a new start cancels it, and a retry that
  // was cancelled while the reader sat still left the player saying "Reconnecting"
  // for good. This heartbeat is the guarantee that outlives all of them: while
  // the player believes it is playing or preparing, and nothing has sounded for
  // half a minute, the current verse is simply asked for again from the top.
  useEffect(() => {
    const id = setInterval(() => {
      const state = statusRef.current;
      if (state !== 'playing' && state !== 'loading') return;
      // Paused, backgrounded or offline is not a stall: those are states the
      // reader or the phone chose, and the wake/online handlers resume them.
      if (document.hidden || holdRef.current) {
        lastSoundRef.current = Date.now();
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        lastSoundRef.current = Date.now();
        return;
      }
      if (Date.now() - lastSoundRef.current < 30000) return;
      lastSoundRef.current = Date.now();
      tokenRef.current += 1;
      playAtRef.current?.(Math.max(indexRef.current, 0), tokenRef.current);
    }, 5000);
    return () => clearInterval(id);
  }, []);

  // A phone suspends the media element while the app is in the background, on a
  // call, or when the screen locks, and it does not always start again by
  // itself. Coming back to the app puts the reading back on the verse it was on.
  useEffect(() => {
    const wake = () => {
      const el = audioRef.current;
      if (!el || holdRef.current || statusRef.current !== 'playing') return;
      if (!el.paused) return;
      el.play().catch(() => {});
    };
    const onVisible = () => { if (!document.hidden) wake(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', wake);
    window.addEventListener('pageshow', wake);
    window.addEventListener('online', wake);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', wake);
      window.removeEventListener('pageshow', wake);
      window.removeEventListener('online', wake);
    };
  }, []);

  // Only unmounting disposes the media resource. Doing this in a chapter-key
  // effect also disposed it during auto-continue, so the next chapter needed a
  // new gesture on mobile even though the listener had never pressed Pause.
  useEffect(() => () => {
    resumePoint = null;
    hardStop();
  }, [hardStop]);

  const current = highlightClip?.ref?.startsWith(`${chapterKey}:`) ? highlightClip : null;
  // A verse number drives the reader's highlight; the superscription and the
  // subscription have no verse, so their kind tells the player what to wash.
  const currentVerse = current && (current.kind === 'verse' || current.kind === 'heading') ? current.verse : null;
  const currentKind = current?.kind || null;

  return {
    status, error, index, currentVerse, currentKind, voice, rate, introActive, sinkId, audibleClip,
    total: clips.length,
    start, pause, resume, resumeSaved, savedPoint, toggle, next, prev, stop,
    setVoice, setRate, setSink,
    isActive: status !== 'idle' || index >= 0,
  };
}