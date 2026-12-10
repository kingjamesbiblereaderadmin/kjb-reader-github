import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, X, ChevronUp, ChevronRight, RotateCcw, Repeat, CloudDownload, Info } from 'lucide-react';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import OutputDeviceMenu from '@/components/bible/OutputDeviceMenu';
import { publishSpeaking, getProgress, getCompletedWords, subscribeProgress } from '@/lib/tts/speaking';
import { readingArea, revealElement, alignToTop, sitsLow, followVisibleWords } from '@/lib/tts/readerFollow';
import { isMobile } from '@/lib/readerPosition';
import { publishMediaMetadata, clearMediaMetadata } from '@/lib/tts/mediaSession';
import useBibleTts from '@/hooks/useBibleTts';
import useReaderSpeakingHighlight from '@/hooks/useReaderSpeakingHighlight';
import { hasBundledAudio } from '@/lib/tts/localAudio';
import useOfflineBook from '@/hooks/useOfflineBook';
import OfflineBookControl from '@/components/bible/OfflineBookControl';
import usePreviewMode from '@/hooks/usePreviewMode';
import { TTS_RATES, TTS_STORAGE, readStored, writeStored } from '@/lib/tts/voices';
import { getBookByAbbr } from '@/lib/bibleData';
import VoiceInfoPanel from '@/components/bible/VoiceInfoPanel';
import bookAnnouncement from '@/components/bible/bookAnnouncement';
import '@/components/bible/tts-player.css';

// The reader's Listen player.
//
// It is its own section in the page, rendered directly under the reader
// toolbar: it takes up real space and pushes the chapter down instead of
// floating over the text, so nothing ever covers the verses.
//
// Verse highlighting is done by toggling a class on the verse element the reader
// already renders (id="v{verse}") instead of lifting "speaking verse" into React
// state: a chapter can be 176 verses, and re-rendering all of them on every clip
// change is exactly the kind of churn that made the reader feel heavy. The
// class is also what makes the highlight survive the reader's own re-renders.

// Books whose title opens with a numeral are named with the ordinal, the way
// they are read aloud: "First Samuel", never "one Samuel". Everything else is
// said exactly as printed, so no chapter or book number is ever reworded.
const NUMBERED_BOOK = /^([123])\s+/;
function spokenBook(name) {
  return String(name || '').replace(NUMBERED_BOOK, (m, n) => `${['First', 'Second', 'Third'][Number(n) - 1]} `);
}


// The non-verse pieces the player reads: the superscription, the subscription
// and the closing line. The reader gives the first two anchors; book view marks
// all three with its own page attributes, so each kind matches either form.
const SECTION_SELECTORS = {
  sub: '#kjb-subscript-anchor, [data-fb-sec="sub"]',
  col: '#kjb-colophon-anchor, [data-fb-sec="col"]',
  end: '#kjb-end-anchor, .kjb-fb-endmark',
};

// What the voice reads before the chapter's verses: a cover page's lines, the
// superscription, a Hebrew stanza name. The player stays open through these and
// closes once the verses themselves begin.
const ANNOUNCING_KINDS = ['title', 'sub', 'heading'];

// The player is a second row of the reader toolbar: a full-width divider on
// top, then the same 12px (3) spacing the toolbar uses above its buttons and
// between its rows. No w-full here: it would stop the negative margins from
// widening the section, leaving the divider short on one side.
const SHELL = 'print:hidden -mx-5 sm:-mx-8 lg:-mx-12 px-5 sm:px-8 lg:px-12 mt-3 py-3 border-t border-border bg-background';

// Standalone (no toolbar above it, e.g. with the header hidden): same layout,
// plus its own bottom rule and shadow.
const SHELL_STANDALONE = `${SHELL} border-b shadow-sm mb-8`;

// Sitting inside the minimized header bar, on the same row as its chevron: no
// margins, borders or padding of its own — the bar supplies those.
const SHELL_INLINE = 'print:hidden flex-1 min-w-0';

// Controls share the toolbar buttons' height, shape and colours.
const CONTROL = 'h-10 min-w-[2.5rem] flex items-center justify-center rounded-lg bg-secondary border border-border text-secondary-foreground hover:bg-accent/20 transition-colors touch-manipulation';


// The element(s) that carry the highlight for what is being read: the verse, the
// printed section around it, or a Hebrew stanza name (ALEPH, BETH) — which is
// marked itself rather than the verse printed beneath it. The reader can keep a
// second, hidden copy of a section for the two-column layout, so every match is
// returned, not just the first: the first is the hidden one, which is why the
// subscript looked unhighlighted while it was being read.
function speakingTargets(kind, verse) {
  const sectionSelector = SECTION_SELECTORS[kind];
  // Book view prints the next chapter on under this one (and keeps the previous
  // page's flow while turning), so a NEIGHBOURING chapter's superscription,
  // subscription or postscript is in the document at the same time. Only the
  // copies belonging to the chapter being read are washed, or the other
  // chapter's note lit up along with it.
  if (sectionSelector) {
    return [...document.querySelectorAll(sectionSelector)]
      .filter((el) => !el.closest('[data-fb-next], [data-fb-previous]'));
  }
  // A title page — a book's cover, a testament's — is read as its own clip with
  // verse 0, so it is marked here, before the verse guard below turns it away.
  // Book view paints its own cover from its stylesheet, so only the reader's
  // printed page is washed.
  if (kind === 'title') {
    return [...document.querySelectorAll('.kjb-titlepage')]
      .filter((el) => !el.closest('.kjb-flipbook') && el.getClientRects().length);
  }
  // Verse 0 is the page's own opening (a title page), not a verse: it has no
  // element to follow, and treating it as one is what let the view be pulled
  // off a title page while it was being read.
  if (verse == null || verse <= 0) return [];
  if (kind === 'heading') {
    // A stanza name is printed inside the verse it opens, and the reader's
    // heading band carries the same name once that copy has scrolled past it.
    // Both are marked, so the name is washed whichever of the two is on screen.
    const heads = [
      document.querySelector(`[data-kjb-stanza="${verse}"]`),
      document.querySelector(`#v${verse} .kjb-stanza-heading`),
    ].filter(Boolean);
    if (heads.length) return heads;
  }
  const el = document.getElementById(`v${verse}`);
  // Highlight the verse's own surface, never its stanza/layout wrapper.
  const body = el?.querySelector('[data-kjb-verse-body]') || el;
  return body ? [body] : [];
}


// Where the reader can actually see. The page scrolls inside #kjb-scroll, which
// is shorter than the window (the header sits above it, the nav bar and footer
// below), so measuring against window.innerHeight called a verse "on screen"
// while the bottom of the scroller was still cutting it off - the last verses of
// a chapter were never brought into view. Everything below measures the scroller.


// The first verse the reader can actually see. Starting from here is what stops
// "Listen" from yanking the page back to verse 1 when the reader has scrolled
// halfway down a chapter.
function firstVisibleVerse() {
  // Book view: start from the first verse that begins on the open pages.
  const book = document.querySelector('[data-testid=kjb-flipbook]');
  if (book) return book.dataset.firstVerse ? Number(book.dataset.firstVerse) : null;
  const box = readingArea();
  const nodes = document.querySelectorAll('[id^="v"]');
  for (const el of nodes) {
    if (!/^v\d+$/.test(el.id)) continue;
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.bottom > box.top && r.top < box.bottom) {
      return Number(el.id.slice(1));
    }
  }
  return null;
}



// A deliberate jump — a play press, a verse pick, a reset — lands at once and is
// checked again after the bar has settled. Opening the player changes the
// toolbar's height, and that reflow aborts a smooth scroll partway, which is what
// left the page short of the verse (and short of the top after a reset).
function jumpTo(el) {
  if (!el) return;
  revealElement(el);
  window.requestAnimationFrame(() => { if (el.isConnected) revealElement(el); });
}

function scrollToVerse(verse, clipRef = null) {
  if (verse == null) return;
  const element = document.getElementById(`v${verse}`);
  if (clipRef) followVisibleWords(element, getProgress(clipRef), getCompletedWords(clipRef));
  else jumpTo(element);
}

// Reset means the top of the chapter, heading and all — not merely verse 1.
function scrollToTop() {
  const bookView = document.querySelector('[data-testid="kjb-flipbook"]');
  if (bookView) {
    bookView.querySelectorAll('.kjb-fb-titlewrap').forEach((page) => page.scrollTo({ top: 0, left: 0 }));
    return;
  }
  (document.getElementById('kjb-scroll') || window).scrollTo({ top: 0, behavior: 'instant' });
}

export default function TtsPlayer({ embedded = false, inline = false, vertical = false, open = true, onOpenChange, onActiveChange, verses, chapterKey, bookKey = '', chapter = null, startVerse = null, label = '', bookName = '', subscript = '', colophon = '', titleText = '', titlePageText = '', endMarker = '', onNextChapter = null, onRestart }) {
  const [autoContinue, setAutoContinue] = useState(() => readStored(TTS_STORAGE.autoContinue, 'true') !== 'false');
  const autoContinueRef = useRef(autoContinue);
  autoContinueRef.current = autoContinue;

  // The verse the reader last tapped: "start from here" plays from it.
  const [selectedVerse, setSelectedVerse] = useState(null);

  // Waiting to roll into the next chapter: set when a chapter ends and cleared
  // once that chapter's verses actually arrive.
  const continueRef = useRef(false);
  // Outlives continueRef, which is consumed before the new audio starts.
  const autoContinuingRef = useRef(false);
  // The same handoff as state, so the bar re-renders in its playing shape the
  // moment a chapter ends instead of flicking back to the idle one and forward
  // again a second later.
  const [handoff, setHandoff] = useState(false);
  const endedVersesRef = useRef(null);
  const endedChapterRef = useRef(null);
  const prevPosRef = useRef({ book: bookName || label, chapter });
  // The book whose name was last spoken, so a chapter that rolls into a NEW book
  // says that book's name instead of a bare chapter number.
  const announcedRef = useRef(null);
  // Follow the spoken verse with the page, until the reader scrolls by hand.
  const followRef = useRef(true);
  // Suppress one scroll: the clip that starts playback must never move the page.
  const skipScrollRef = useRef(false);

  // Tapping a verse in the reader arms "start from here" for that verse. This
  // listens on the document instead of threading a callback through the reader
  // so the player stays a single self-contained component.
  useEffect(() => {
    const onDocumentClick = (event) => {
      const target = event.target instanceof Element ? event.target.closest('[id^="v"], [data-fbv]') : null;
      if (!target || target.closest('[data-fb-next], [data-fb-previous]')) return;
      if (target.dataset.fbv) setSelectedVerse(Number(target.dataset.fbv));
      else if (/^v\d+$/.test(target.id)) setSelectedVerse(Number(target.id.slice(1)));
    };
    document.addEventListener('click', onDocumentClick);
    return () => document.removeEventListener('click', onDocumentClick);
  }, []);

  // The reading must never stop dead at a chapter boundary. The handoff runs
  // through the reader (move to the chapter, its verses arrive, the start
  // fires), and any one of those links can drop out without a word — leaving
  // the player idle, the page on the old chapter, and the sound simply gone.
  // This watch outlives the whole handoff: a few seconds after a chapter ends,
  // if nothing has begun, it asks the reader once more, or starts the chapter
  // that is now open. One attempt only, and it is cancelled the moment the next
  // chapter starts (or the listener stops).
  const onNextChapterRef = useRef(onNextChapter);
  onNextChapterRef.current = onNextChapter;
  const chapterKeyRef = useRef(chapterKey);
  chapterKeyRef.current = chapterKey;
  const startRef = useRef(null);
  const continueWatchRef = useRef(0);
  const armContinueWatch = useCallback(() => {
    window.clearTimeout(continueWatchRef.current);
    continueWatchRef.current = window.setTimeout(() => {
      continueWatchRef.current = 0;
      // The next chapter is reading: the handoff landed.
      if (!continueRef.current) return;
      if (chapterKeyRef.current === endedChapterRef.current) {
        // The reader never left the chapter: ask it once more.
        if (onNextChapterRef.current?.()) { armContinueWatch(); return; }
        // Nothing is coming: the session really has stopped.
        continueRef.current = false;
        autoContinuingRef.current = false;
        setHandoff(false);
        return;
      }
      // The next chapter is open but silent: read it from its first verse.
      continueRef.current = false;
      startRef.current?.(1, null, true);
    }, 4000);
  }, []);
  useEffect(() => () => window.clearTimeout(continueWatchRef.current), []);

  const handleChapterEnd = useCallback(() => {
    autoContinuingRef.current = !!(autoContinueRef.current && onNextChapter);
    if (!autoContinuingRef.current) return;
    endedVersesRef.current = verses;
    endedChapterRef.current = chapterKey;
    skipScrollRef.current = true;
    continueRef.current = true;
    setHandoff(true);
    const advanced = !!onNextChapter();
    if (!advanced) {
      continueRef.current = false;
      autoContinuingRef.current = false;
      setHandoff(false);
    } else armContinueWatch();
    return advanced;
  }, [onNextChapter, verses, chapterKey, armContinueWatch]);

  // "Genesis, chapter 3" — what any fresh start of listening says. Built here so
  // every way playback can begin (a press, a saved place picked up again, a
  // start after the app was closed) names the book and chapter first.
  const chapterIntro = chapter >= 1 ? bookAnnouncement(bookKey, spokenBook(bookName || label), chapter) : null;
  // While the player is open and silent, its opening clips are fetched in the
  // background so the first press speaks at once instead of after a few seconds
  // of silence.
  const tts = useBibleTts({ verses, chapterKey, subscript, colophon, titleText, titlePageText, endMarker, onChapterEnd: handleChapterEnd, announcement: chapterIntro, warm: open });
  useReaderSpeakingHighlight({ ...tts, chapterKey, targetsFor: speakingTargets });
  // The chapter-end watch above reaches the player through this ref, because
  // the player itself is created after the callback it feeds.
  startRef.current = tts.start;

  // Manual book/chapter changes stop the voice. Natural auto-continue carries
  // the same media session through handleChapterEnd and the chapter handoff.
  // Owner's call (2026-11-27): the whole verse is washed, not word by word.
  // The word mark was over-tall on a drop cap, stepped only part of a long
  // verse, and left marks on the page just turned away. The wash below is the
  // reading highlight: it covers the verse number and the text together, and
  // covers the book name, superscription, colophon and closing line as well.

  // The web/PWA can carry a book for offline listening. Whether it does decides
  // two things in the bar: the download action itself, and whether Listen can
  // start at all with no connection.
  const [netOnline, setNetOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const sync = () => setNetOnline(typeof navigator === 'undefined' ? true : navigator.onLine !== false);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  const offlineBook = useOfflineBook({ bookKey, enabled: open || tts.isActive || !netOnline });
  // A native build carries every clip, so "not downloaded" there means nothing:
  // the verse plays from the app's own assets even with the network off.
  const bundledAudio = hasBundledAudio();
  // Nothing downloaded can be kept in the builder's preview frame or a private
  // window, so the download action is not offered there.
  const previewMode = usePreviewMode();
  // What to say when the reader asks to listen to a book that is not on this
  // device and there is no connection to download it.
  const [offlineNote, setOfflineNote] = useState('');
  useEffect(() => {
    if (netOnline) setOfflineNote('');
  }, [netOnline]);

  // Roll into the new chapter once its verses land. Gating on the verses array
  // actually changing (not just on chapterKey) is what stops playback starting
  // against the previous chapter's text while the new one is still loading.
  useEffect(() => {
    const prev = prevPosRef.current;
    // Say where we are, but only name the book when the book changes: in
    // continuous listening it is just "Chapter 3". When it does name the book it
    // uses the full canonical title, not the short one shown on screen.
    const fullName = bookName || label;
    if (continueRef.current && chapterKey !== endedChapterRef.current
        && (titleText || (verses.length && verses !== endedVersesRef.current))) {
      continueRef.current = false;
      // Name the book the first time anything is announced in a session, and
      // whenever the book changes after that. A refresh, or starting on chapter
      // 2 rather than chapter 1, is a fresh start: "Genesis, chapter 2", not a
      // bare "Chapter 2" with no word of where you are.
      // A cover page names its book as it opens, so rolling from it into
      // chapter 1 is a continuation like any other: "Chapter one", with the
      // superscription or stanza name if the chapter prints one.
      const bookChanged = announcedRef.current !== fullName;
      // Full titles and chapter numbers have separate, offline-ready recordings.
      announcedRef.current = fullName;
      skipScrollRef.current = true;
      followRef.current = true;
      tts.start(1, titleText ? null : bookAnnouncement(bookKey, spokenBook(fullName), chapter, bookChanged), true);
    }
    prevPosRef.current = { book: fullName, chapter };
    // tts.start is stable; depending on the whole hook object would re-run on
    // every status change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verses, chapterKey, label, bookName, chapter, titleText]);

  // A refresh restores the browser's old scroll offset, so the page came back
  // somewhere other than the verse the session was up to. Once this chapter's
  // verses exist, land on the saved listening verse. Runs once per mount: after
  // that the follow effect owns scrolling.
  const landedRef = useRef(false);
  useEffect(() => {
    if (landedRef.current || !verses || !verses.length) return undefined;
    const point = tts.savedPoint ? tts.savedPoint() : null;
    if (!point) return undefined;
    landedRef.current = true;
    const id = window.setTimeout(() => scrollToVerse(point.verse), 450);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verses, tts.introActive, tts.currentKind]);

  // Keep the spoken verse highlighted, and bring it into view only when it has
  // scrolled off AND the reader has not taken over scrolling themselves.
  useEffect(() => {
    if (!tts.isActive) return;
    // Only one instant positioning pass. A delayed second jump used to fight
    // the long-verse follower and pull the viewport away from the spoken words.
    const reveal = (el) => {
      if (!followRef.current) return;
      // On a phone the verse being read always comes to the top, whether it
      // follows the previous verse or arrives from anywhere else, so it is
      // never left sitting at the foot of the screen. A wider screen carries on
      // in place, and only lifts the verse to the top once it has reached the
      // foot of the page, so the reading flows instead of jumping every verse.
      // A pilcrow (¶) verse opens a new paragraph, so it always comes to the
      // top: the reading starts its paragraph from the same place every time.
      if (el.closest('[data-pilcrow="true"]') || isMobile() || sitsLow(el)) alignToTop(el);
      else revealElement(el);
    };

    const targets = speakingTargets(tts.currentKind, tts.currentVerse);
    if (!targets.length) {
      skipScrollRef.current = false;
      return;
    }
    if (skipScrollRef.current) { skipScrollRef.current = false; return; }
    reveal(targets[0]);
  }, [tts.currentVerse, tts.currentKind, tts.isActive, chapterKey]);

  // Long passages run past the foot of the screen — a verse (Psalm 119, the
  // genealogies) or a printed note such as a long subscription — so while one is
  // being read the page keeps following the voice down it instead of stopping
  // once its first line is in view.
  useEffect(() => {
    if (tts.status !== 'playing') return undefined;
    const note = SECTION_SELECTORS[tts.currentKind] ? tts.currentKind : null;
    if (!note && (tts.currentKind !== 'verse' || tts.currentVerse == null)) return undefined;
    const ref = note ? `${chapterKey}:${note}` : `${chapterKey}:${tts.currentVerse}`;
    // The reader keeps a second, hidden copy of a section for the two-column
    // layout, so follow the copy that is actually on screen.
    const element = () => (note
      ? speakingTargets(note).find((el) => el.getBoundingClientRect().height > 0) || null
      : document.getElementById(`v${tts.currentVerse}`));
    const follow = (progress, clipRef, completedWords) => {
      if (clipRef !== ref) return;
      if (followRef.current) followVisibleWords(element(), progress, completedWords);
    };
    follow(getProgress(ref), ref, getCompletedWords(ref));
    return subscribeProgress(follow);
  }, [tts.status, tts.currentVerse, tts.currentKind, chapterKey]);


  // Announcements belong at the chapter opening, not at a saved scroll offset.
  useEffect(() => {
    if ((!tts.introActive && tts.currentKind !== 'title') || tts.status !== 'playing') return undefined;
    followRef.current = true;
    skipScrollRef.current = false;
    const bookView = document.querySelector('[data-testid="kjb-flipbook"]');
    if (bookView) {
      bookView.querySelectorAll('.kjb-fb-titlewrap').forEach((page) => page.scrollTo({ top: 0, left: 0 }));
      return undefined; // The book's playback follower turns to its opening page.
    }
    const scroller = document.getElementById('kjb-scroll') || window;
    const toTop = () => scroller.scrollTo({ top: 0, behavior: 'instant' });
    toTop();
    // A title page opens at its own top and then follows the voice down the
    // page (the effect below), so it is not held here.
    if (tts.currentKind === 'title') return undefined;
    // The player panel opening above the chapter re-lays the page a moment
    // later, so the single jump above could be undone by that reflow. Hold the
    // opening until the layout has settled, unless the reader scrolls the page
    // themselves.
    let userTookOver = false;
    const takeover = () => { userTookOver = true; };
    scroller.addEventListener('touchstart', takeover, { once: true, passive: true });
    scroller.addEventListener('wheel', takeover, { once: true, passive: true });
    const timers = [120, 350, 800].map((ms) => setTimeout(() => { if (!userTookOver) toTop(); }, ms));
    return () => {
      timers.forEach(clearTimeout);
      scroller.removeEventListener('touchstart', takeover);
      scroller.removeEventListener('wheel', takeover);
    };
  }, [tts.introActive, tts.currentKind, tts.status]);

  // A title page is spoken down its cover, line by line. The page holds still
  // while the line being read is on screen and moves on only once the reading
  // has finished what is visible — then the next line is brought into view, and
  // so on to the end of the cover.
  useEffect(() => {
    if (tts.currentKind !== 'title' || tts.status !== 'playing') return undefined;
    const scroller = document.getElementById('kjb-scroll');
    const cover = document.querySelector('.kjb-frontmatter .kjb-titlepage');
    if (!scroller || !cover) return undefined;
    const ref = `${chapterKey}:title`;
    // The cover's own lines, in the order the voice reads them.
    const lines = () => [...cover.querySelectorAll('p, h1, h2, h3')]
      .filter((el) => el.textContent.trim() && el.getBoundingClientRect().height > 0);
    const follow = () => {
      if (!followRef.current) return;
      const list = lines();
      if (!list.length) return;
      // The voice reads those lines in order, so its position in the clip says
      // which line it is on.
      const counts = list.map((el) => el.textContent.trim().split(/\s+/).length);
      const total = counts.reduce((sum, n) => sum + n, 0) || 1;
      let remaining = total * (getProgress(ref) || 0);
      let line = list[list.length - 1];
      for (let i = 0; i < list.length; i += 1) {
        remaining -= counts[i];
        if (remaining <= 0) { line = list[i]; break; }
      }
      const box = scroller.getBoundingClientRect();
      const r = line.getBoundingClientRect();
      // The line being read is still in view: the page stays where it is.
      if (r.bottom <= box.bottom - 24) return;
      const target = scroller.scrollTop + (r.bottom - (box.bottom - 24));
      if (target <= scroller.scrollTop + 2) return;
      scroller.scrollTo({ top: target, behavior: 'smooth' });
    };
    follow();
    return subscribeProgress(follow);
  }, [tts.currentKind, tts.status, chapterKey]);


  // Listening owns the scroll. Tapping elsewhere or scrolling by hand no longer
  // detaches the page from the voice: when the next verse would be out of view
  // it is brought back, so the reader is never left reading a different place
  // from the one being spoken.


  // Layout effect: the book's wash is set in the same commit as the verse
  // change, not a paint later.
  useLayoutEffect(() => {
    publishSpeaking(tts.isActive ? { chapterKey, verse: tts.currentVerse, kind: tts.currentKind, intro: tts.introActive, playing: tts.status === 'playing', reading: tts.status === 'playing' || tts.status === 'loading' } : null);
  }, [chapterKey, tts.isActive, tts.currentVerse, tts.currentKind, tts.introActive, tts.status]);
  useEffect(() => () => publishSpeaking(null), []);

  // What the lock screen and the phone's media card say. Left alone they show
  // the page title ("KJB Reader"), so a listener had no way to tell where the
  // voice was. Each verse is read as its own clip, so the card's progress bar
  // covers that verse; the title therefore names the exact verse being read in
  // the book's plain name (Psalms 28:3), falling back to the chapter while the
  // chapter is announced or one of the printed notes is being read.
  useEffect(() => {
    if (!tts.isActive) {
      clearMediaMetadata();
      return;
    }
    // The book's plain name ("Psalms 28:3"), never its abbreviation and never
    // the formal title ("The Book of Psalms"): a lock screen has one line.
    const name = getBookByAbbr(bookKey)?.shortName || label || bookName;
    const inVerse = tts.currentVerse != null && !tts.introActive
      && !['sub', 'col', 'end', 'title'].includes(tts.currentKind);
    const title = inVerse
      ? `${name} ${chapter}:${tts.currentVerse}`
      : chapter >= 1 ? `${name} ${chapter}` : name;
    publishMediaMetadata({ title });
  }, [tts.isActive, bookName, label, chapter, tts.currentVerse, tts.currentKind, tts.introActive]);
  useEffect(() => () => clearMediaMetadata(), []);

  // Idle or playing, the section only shows while it is open. Hiding it leaves
  // the reading going; the headphones button carries the live mark meanwhile.
  // The reader opens the player, not the audio. Carrying on into the next
  // chapter stops playback for a moment and starts it again, so opening the
  // panel on every start put the popup back over the book at each chapter
  // break. It is shown on the first start of a listening session only; the
  // flag is cleared when listening is stopped.
  const autoOpenedRef = useRef(false);
  // The reader touched or tabbed into the panel: it is theirs now, so it is not
  // closed under them.
  const tookOverRef = useRef(false);
  const autoOpenedAtRef = useRef(0);
  // The panel is still the app's to close: set when it opened itself, cleared
  // the moment it closes or the reader takes it over, so it is never closed
  // under them and never reopens at a chapter or book change mid-session.
  const autoCloseRef = useRef(false);
  const autoHideRef = useRef(0);
  // What the voice has reached, readable from a timer that outlives the render
  // which started it.
  const speakingRef = useRef({ kind: null, verse: null });
  speakingRef.current = { kind: tts.currentKind, verse: tts.currentVerse };

  // Hiding the panel takes it out of the page's flow, which pulls the chapter
  // back up under the toolbar — so the verse being read is put back at the top
  // of the reading area as the panel goes, instead of being left somewhere else
  // on the page than the one being spoken.
  const hidePlayer = () => {
    autoCloseRef.current = false;
    onOpenChange?.(false);
    const { kind, verse } = speakingRef.current;
    const target = speakingTargets(kind, verse).find((el) => el.getBoundingClientRect().height > 0);
    if (!target) return;
    // Two frames: one for the panel to leave the layout, one for the page to
    // have settled at its new height before measuring.
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      if (!target.isConnected) return;
      followRef.current = true;
      if (isMobile() || sitsLow(target)) alignToTop(target);
      else revealElement(target);
    }));
  };
  const cancelAutoHide = () => {
    clearTimeout(autoHideRef.current);
    autoHideRef.current = 0;
    tookOverRef.current = true;
    autoCloseRef.current = false;
  };
  const showPlayerForStart = () => {
    autoOpenedRef.current = true;
    tookOverRef.current = false;
    autoCloseRef.current = true;
    autoOpenedAtRef.current = Date.now();
    onOpenChange?.(true);
    clearTimeout(autoHideRef.current);
    // Nothing may leave the panel up for good if the reading stalls.
    autoHideRef.current = setTimeout(hidePlayer, 20000);
  };
  useEffect(() => {
    // A chapter handoff is still the same session, so the headphones' live mark
    // never blinks off between two chapters.
    const active = tts.isActive || handoff || autoContinuingRef.current;
    onActiveChange?.(active);
    if (!active) {
      autoOpenedRef.current = false;
      tookOverRef.current = false;
      autoCloseRef.current = false;
      clearTimeout(autoHideRef.current);
      return;
    }
    // Real playback again (a chapter started, or the same one resumed): the
    // handoff is over, and the panel is not reopened mid-session.
    if (tts.isActive) {
      autoContinuingRef.current = false;
      setHandoff(false);
    }
    if (autoOpenedRef.current) return;
    showPlayerForStart();
    // Only react to the session starting or stopping.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tts.isActive, handoff]);

  // The panel steps aside as soon as the opening announcements are over — the
  // book and chapter, the stanza name, the superscription — rather than on a
  // fixed timer, so it never sits over the verses it has just announced. If the
  // chapter opens straight into verse 1 (a saved place picked back up), it gets
  // a moment on screen first so it does not flash open and shut.
  useEffect(() => {
    if (!autoCloseRef.current || tookOverRef.current) return;
    // Closed already (by us, or by the reader): the session carries on without
    // the panel, and a chapter or book change does not bring it back.
    if (!open) return;
    if (!tts.isActive || tts.status !== 'playing') return;
    if (tts.introActive || ANNOUNCING_KINDS.includes(tts.currentKind)) return;
    const wait = Math.max(0, 3000 - (Date.now() - autoOpenedAtRef.current));
    clearTimeout(autoHideRef.current);
    autoHideRef.current = setTimeout(() => {
      autoHideRef.current = 0;
      hidePlayer();
    }, wait);
    // hidePlayer is rebuilt each render; only the reading's progress matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tts.isActive, tts.status, tts.currentKind, tts.introActive, tts.currentVerse]);

  // If the handoff dies before any audio starts (the next chapter could not be
  // voiced at all), the bar goes back to its idle shape instead of holding
  // Pause for good.
  useEffect(() => {
    if (!tts.error) return;
    autoContinuingRef.current = false;
    setHandoff(false);
  }, [tts.error]);
  useEffect(() => () => clearTimeout(autoHideRef.current), []);
  useEffect(() => () => onActiveChange?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Every explicit press re-takes control of scrolling. Starting fresh also
  // says where we are — full book name then chapter — which is what makes the
  // bare "Chapter 3" on later chapters sound right.
  const playFrom = (verse) => {
    autoContinuingRef.current = false;
    continueRef.current = false;
    window.clearTimeout(continueWatchRef.current);
    showPlayerForStart();
    followRef.current = true;
    skipScrollRef.current = true;
    const intro = chapterIntro;
    // This press has just named the book, so the chapters that roll on from it
    // only need "Chapter 4". Marking it here is what keeps continuous playback
    // from naming the book again at a chapter boundary, which used to happen
    // whenever the player briefly went idle between chapters.
    // A cover page names its book as it opens, so a session that starts there
    // has already said where the reader is: the chapter it rolls into needs
    // only its own number.
    announcedRef.current = bookName || label;
    tts.start(verse, intro);
  };

  // Play carries on from where listening got to; only a fresh chapter (or one
  // that was stopped) starts from what is on screen.
  const startFromView = () => {
    followRef.current = true;
    // Picking a saved place back up announces the book and chapter itself, so
    // the chapters that roll on from it only need "Chapter 4".
    if (tts.resumeSaved()) {
      autoContinuingRef.current = false;
      showPlayerForStart();
      announcedRef.current = bookName || label;
      return;
    }
    playFrom(firstVisibleVerse() ?? startVerse);
  };

  // Pressing play always shows the verse that is speaking: pausing mid-verse
  // does not change the current verse, so the highlight effect never re-runs and
  // the page used to stay wherever the reader had scrolled to.
  const onPlayPause = () => {
    followRef.current = true;
    if (tts.status !== 'playing' && tts.status !== 'loading') {
      // Come back to whatever is speaking, wherever the reader scrolled to while
      // paused: the verse itself, or the printed section being read.
      const section = SECTION_SELECTORS[tts.currentKind];
      if (section) jumpTo(document.querySelector(section));
      else scrollToVerse(tts.currentVerse, `${chapterKey}:${tts.currentVerse}`);
    }
    tts.toggle();
  };

  const startFromHere = () => {
    const verse = selectedVerse;
    setSelectedVerse(null);
    playFrom(verse);
    scrollToVerse(verse);
  };

  // Reset = this chapter again from verse 1, which is the one thing prev/next
  // cannot express.
  const restartChapter = () => {
    setSelectedVerse(null);
    onRestart?.();
    playFrom(1);
    scrollToTop();
  };

  // One tap moves to the next speed and wraps round, so the bar keeps a single
  // compact control instead of a menu.
  const cycleRate = () => {
    const i = TTS_RATES.indexOf(tts.rate);
    tts.setRate(TTS_RATES[(i + 1) % TTS_RATES.length]);
  };

  // Carrying on into the next chapter is a switch in the bar itself, so it can
  // be changed while listening rather than from a menu.
  const toggleAutoContinue = () => {
    const on = !autoContinueRef.current;
    autoContinueRef.current = on;
    setAutoContinue(on);
    writeStored(TTS_STORAGE.autoContinue, on);
    // A switch that has been flipped should feel flipped.
    try { window.base44NativeBridge?.haptics?.selection(); } catch { /* web */ }
  };

  const withFollow = (fn) => () => { followRef.current = true; fn(); };

  // Between two chapters the hook goes idle for the second the next chapter
  // takes to arrive. That gap is still the same listening session, so the bar
  // keeps its playing shape instead of flicking back to Play, greying its verse
  // arrows and losing the live mark, then forward again.
  const continuing = !tts.isActive && (handoff || autoContinuingRef.current);

  // Closed: nothing to show. The component stays mounted, so audio carries on.
  const idle = !tts.isActive && !continuing;
  if (!open && !tts.error) return null;

  // The same wrapping controls serve the toolbar, minimized header and book.
  const shell = vertical ? 'print:hidden' : inline ? SHELL_INLINE : embedded ? SHELL : SHELL_STANDALONE;

  return (
    // The panel opens itself when listening starts and closes itself again if
    // it is simply left alone. Touching or tabbing into it means the reader is
    // using it, so that pending close is called off and it stays put until they
    // hide it themselves.
    <section
      className={`${shell} kjb-tts-player`}
      aria-label="Audio player"
      onPointerDownCapture={cancelAutoHide}
      onFocusCapture={cancelAutoHide}
    >
        <div className="kjb-tts-controls">
        <div className="kjb-tts-transport">
          <button onClick={continuing ? undefined : withFollow(tts.prev)} disabled={idle} aria-label="Previous verse" className={`${CONTROL} disabled:opacity-40 disabled:pointer-events-none`}>
            <SkipBack className="w-4 h-4" />
          </button>
          {idle && !netOnline && !offlineBook.downloaded && !previewMode && !bundledAudio ? (
            // No connection and this book is not on the device: nothing can be
            // fetched, so the button says what would fix it instead of failing
            // silently on the first verse.
            <button
              onClick={() => setOfflineNote('Connect to the internet to download this book. Once it is on this device, it plays with no connection. Or install the native app from your phone\'s app store.')}
              aria-disabled="true"
              data-testid="tts-listen-offline-btn"
              title="Download this book to listen offline"
              className="h-10 px-3 flex items-center justify-center gap-1.5 rounded-lg bg-secondary border border-border text-muted-foreground font-sans text-xs font-medium whitespace-nowrap opacity-70 touch-manipulation"
            >
              <CloudDownload className="w-4 h-4 flex-shrink-0" />
              {!vertical && <span className="kjb-tts-label">Download this book to listen offline</span>}
            </button>
          ) : (
            <button
              onClick={continuing ? undefined : idle ? startFromView : onPlayPause}
              data-testid={idle ? 'tts-listen-btn' : undefined}
              aria-label={tts.status === 'playing' || tts.status === 'loading' || continuing ? 'Pause' : 'Play'}
              className="h-10 w-14 flex items-center justify-center rounded-lg bg-primary text-primary-foreground dark:text-white hover:opacity-95 transition-opacity touch-manipulation"
            >
              {tts.status === 'playing' || tts.status === 'loading' || continuing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
          )}
          <button onClick={continuing ? undefined : withFollow(tts.next)} disabled={idle} aria-label="Next verse" className={`${CONTROL} disabled:opacity-40 disabled:pointer-events-none`}>
            <SkipForward className="w-4 h-4" />
          </button>
        </div>
        <div className="kjb-tts-options">
          <button
            onClick={restartChapter}
            aria-label="Reset playback and start this chapter again from verse 1"
            title="Reset to verse 1"
            data-testid="tts-restart-btn"
            className={CONTROL}
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          {selectedVerse != null && (
            <button
              onClick={startFromHere}
              data-testid="tts-start-here-btn"
              title={`Start from verse ${selectedVerse}`}
              className={`${CONTROL} gap-1 px-3 font-sans text-xs font-medium whitespace-nowrap`}
            >
              {!vertical && <Play className="w-3 h-3" />}
              v{selectedVerse}
            </button>
          )}

          {/* Speed and "continue into the next chapter" live in the bar itself:
              there is only one voice, so there is nothing left for a menu. */}
          <button
            onClick={cycleRate}
            aria-label={`Playback speed ${tts.rate}x, tap to change`}
            title="Playback speed"
            data-testid="tts-speed-btn"
            className={`${CONTROL} px-2.5 font-sans text-xs font-medium tabular-nums whitespace-nowrap`}
          >
            {tts.rate}x
          </button>
          <button
            onClick={toggleAutoContinue}
            aria-pressed={autoContinue}
            aria-label={`Continue to the next chapter: ${autoContinue ? 'on' : 'off'}`}
            title={autoContinue ? 'Continue: on. Carries on into the next chapter' : 'Continue: off. Stops at the end of this chapter'}
            data-testid="tts-continue-btn"
            className={`${CONTROL} gap-1.5 px-2.5 font-sans text-xs font-medium whitespace-nowrap ${autoContinue ? 'bg-accent/20 border-accent/40' : ''}`}
          >
            <Repeat className="w-3.5 h-3.5" />
            {/* The word "Continue" is dropped where there is no room for it, but
                the On/Off state is never hidden: on a phone the switch used to
                be a bare repeat icon whose only change was a faint tint, so a
                tap looked like it had done nothing and the state could not be
                read at all. */}
            {!vertical && !inline && <span className="kjb-tts-label">Continue</span>}
            <span className="text-[10px] font-semibold uppercase tracking-wide">{autoContinue ? 'On' : 'Off'}</span>
          </button>
          <OutputDeviceMenu value={tts.sinkId} onChange={tts.setSink} buttonClass={CONTROL} />
          {/* Where the voice comes from, and where to send a fault. */}
          <Popover>
            <PopoverTrigger asChild>
              <button aria-label="About the voice and feedback" title="About the voice" data-testid="tts-info-btn" className={CONTROL}>
                <Info className="w-4 h-4" />
              </button>
            </PopoverTrigger>
            {/* Below the icon, folded into short sections so the panel opens
                compact instead of as one long block. It is kept clear of the
                screen edges and scrolls inside itself, so a long section (the
                permissions list on a small phone, or in book view near the
                foot of the page) is never cut off by the viewport. */}
            <PopoverContent
              align="center" side="bottom" sideOffset={8} collisionPadding={12}
              className="w-72 max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain p-2.5 font-sans"
            >
              <VoiceInfoPanel bundledAudio={bundledAudio} />
            </PopoverContent>
          </Popover>
          {!previewMode && <OfflineBookControl offline={offlineBook} online={netOnline} compact={inline || vertical} />}
          {/* Hiding and stopping the player are one pair of actions: they stay
              together as a unit, so on a narrow bar the close button never ends
              up stranded on a line of its own in the middle of the panel. */}
          <div className="kjb-tts-end">
            {/* Hides the player while the reading carries on. Sideways in the slim
                bar and book view, so it is not mistaken for the show-header
                chevron. */}
            {!idle && (
              <button onClick={() => onOpenChange?.(false)} aria-label="Hide player" title="Hide player, keep playing" data-testid="tts-hide-btn" className={CONTROL}>
                {vertical || inline ? <ChevronRight className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
            )}
            {(!idle || embedded || inline) && (
              <button onClick={() => { autoOpenedRef.current = false; autoContinuingRef.current = false; continueRef.current = false; tts.stop(); onOpenChange?.(false); }} aria-label={idle ? 'Close player' : 'Stop listening'} className={CONTROL}>
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        </div>

        {tts.error && (
          <p className="border-t border-border pt-1.5 mt-1.5 font-sans text-[11px] text-destructive text-center">{tts.error}</p>
        )}
        {offlineBook.error && (
          <p className="border-t border-border pt-1.5 mt-1.5 font-sans text-[11px] text-destructive text-center">{offlineBook.error}</p>
        )}
        {offlineNote && (
          <p className="border-t border-border pt-1.5 mt-1.5 font-sans text-[11px] text-muted-foreground text-center">{offlineNote}</p>
        )}
    </section>
  );
}