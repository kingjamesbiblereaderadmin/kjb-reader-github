import { useEffect, useRef } from 'react';

// Keep the browser address bar in sync with the reader's current position on
// EVERY change — including navigations that set `pos` directly (gospel/search
// steppers, the kjb-navigate event from Home's daily/random buttons), not just
// the ones that call navigate(). Preserves any ?from=…&q=… context flags
// already in the URL so the "currently reading" indicators still restore.
export function useReaderUrlSync(pos, loading, a11yFont, navigate, searchTerm, gospelMode) {
  // The reader mounts with pos.verse still null; the mount effect fills it in.
  const mountPosRef = useRef(pos);
  useEffect(() => {
    if (loading) return;
    try {
      const params = new URLSearchParams(window.location.search);
      // Until then, don't strip ?verse= from the URL. On a warm return (e.g.
      // Settings -> Read) doing so made the URL flip between with and without
      // the verse forever, and book view slipped back to its first page.
      if (pos === mountPosRef.current && !pos.verse && params.get('verse')
          && params.get('book') === pos.abbr && Number(params.get('chapter')) === Number(pos.chapter)) return;
      let from = params.get('from');
      // Returning to /read from Home (or after a restart) arrives with a bare
      // URL, so the keyword search that was restored from storage has no `q`
      // in it. Without `q` the reader's from=search branch treats the visit as
      // a plain reference jump: it drops the term and the result count, so the
      // pill falls back to "Currently Reading" and the prev/next stepper never
      // renders. Re-stamp the active keyword term (a reference-style label like
      // "John 3:16" is NOT a keyword search, so it stays out) and the whole
      // live-search path applies exactly as it does straight off the Search
      // page — term, index and total all restored from the saved search nav.
      const q = params.get('q')
        || (searchTerm && !/\d+\s*:\s*\d+/.test(searchTerm) ? searchTerm : null);
      // An active search/gospel context must win over a stale daily/random
      // flag left in the URL from a previous view. Otherwise the "currently
      // reading" indicator glitches — keeping the search term but showing the
      // old daily-verse / random-chapter reference. Drop the stale flag (or
      // switch it to 'search') so the indicator stays consistent.
      if ((from === 'daily' || from === 'random') && (searchTerm || gospelMode)) {
        from = gospelMode ? 'gospel' : 'search';
      }
      // When returning to /read from Home (URL has no `from` param), an active
      // search/gospel context must be flagged in the URL so the reader's
      // routerLocation.search effect runs the isFromSearch branch, calls
      // stepToResult, and restores filterMode + selectedVerses + highlight.
      if (!from && (searchTerm || gospelMode)) {
        from = gospelMode ? 'gospel' : 'search';
      }
      // A search-result jump has just put `&verse=N` in the URL, but `pos`
      // is applied a render later (stepToResult -> setPos). Writing the URL
      // from that stale pos (verse still null) strips the verse the user just
      // asked for, which the reader's from=search branch then reads as a
      // different, verse-less navigation and tears down the search — and the
      // two writers then undo each other forever (endless URL rewrites and
      // re-renders: the page flickers, the "Searched:" pill and steppers
      // vanish). While the URL already names this chapter's verse under
      // from=search and pos hasn't caught up, leave the URL alone.
      if (from === 'search' && !pos.verse && pos.chapter !== 0) {
        const cur = new URLSearchParams(window.location.search);
        if (cur.get('book') === pos.abbr && Number(cur.get('chapter')) === Number(pos.chapter) && cur.get('verse')) {
          return;
        }
      }
      // Preserve an in-chapter range (verseEnd) for the CURRENT position.
      // pos itself doesn't carry verseEnd (it's held in selectedVerses), but
      // every range-producing path (search-bar goTo, stepToResult,
      // handleReadSelected) persists it to kjb-position. Restore it from
      // there ONLY when the saved position matches this exact book/chapter/
      // verse — otherwise this sync rewrites the URL on every pos change and
      // silently strips &verseEnd=..., collapsing "1 Cor 15:1-4" to "15:1"
      // (wrong pill label, single-verse highlight, lost filter range).
      let verseEnd = null;
      try {
        const p = JSON.parse(localStorage.getItem('kjb-position') || '{}');
        if (p && p.abbr === pos.abbr && Number(p.chapter) === Number(pos.chapter)
            && Number(p.verse) === Number(pos.verse)
              && p.verseEnd && Number(p.verseEnd) > Number(p.verse || 0)) {
          verseEnd = parseInt(p.verseEnd, 10);
        }
      } catch {}
      let url;
      if (pos.chapter === 0) {
        // Keep the testament-cover URL for GEN/MAT (their title page IS that
        // cover); every other book's title page needs its own book param, or
        // it gets rewritten into the Old Testament cover and silently jumps
        // back to Genesis.
        url = (pos.abbr === 'GEN' || pos.abbr === 'MAT')
          ? `/read?titlePage=${pos.abbr === 'MAT' ? 'new' : 'old'}`
          : `/read?book=${pos.abbr}&chapter=0`;
      } else {
        url = `/read?book=${pos.abbr}&chapter=${pos.chapter}`;
        if (pos.verse) url += `&verse=${pos.verse}`;
        if (pos.verse && verseEnd) url += `&verseEnd=${verseEnd}`;
        if (from) url += `&from=${from}`;
        if (q) url += `&q=${encodeURIComponent(q)}`;
      }
      if (a11yFont && a11yFont !== 'default') url += `${url.includes('?') ? '&' : '?'}font=${a11yFont}`;
      if (url !== window.location.pathname + window.location.search) {
        // IMPORTANT: use React Router's own navigate (replace) instead of a raw
        // window.history.replaceState call. Calling the native History API
        // directly bypasses react-router's internal location tracking, which
        // can desync routerLocation.search from the real URL. Once desynced,
        // a later navigate() to a same-chapter-different-verse reference (e.g.
        // typing "John 3:17" while reading John 3:16) can silently no-op
        // because react-router believes it's already at that location — the
        // read-mode "can't jump to a reference in the same chapter" bug.
        if (navigate) {
          navigate(url, { replace: true });
        } else {
          window.history.replaceState({}, '', url);
        }
      }
    } catch {}
  }, [pos.abbr, pos.chapter, pos.verse, loading, a11yFont, navigate, searchTerm, gospelMode]);
}