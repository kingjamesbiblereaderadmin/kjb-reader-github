// Per-book offline audio for the web/PWA Listen player.
//
// The native apps carry the whole voice library (iOS/macOS loopback server,
// Android Play asset pack) and localAudio.js hands the player a bundled clip.
// A browser has no bundle, so a reader who wants to listen on a plane downloads
// one book at a time instead: every verse of that book is fetched as an mp3 and
// kept in IndexedDB, and cachedUrl() then plays it with no request at all.
//
// Storage is one object store keyed by verse reference ("GEN:1:1"), so a book is
// exactly the rows whose key starts with "<BOOK>:", and removing a book is a
// prefix delete. The index of what exists on the server is kept beside it in a
// small meta store and replaced only when the library's version changes.

import { Capacitor } from '@capacitor/core';
import { appParams } from '@/lib/app-params';

const DB_NAME = 'kjb-audio';
const DB_VERSION = 1;
const CLIPS = 'clips';
const META = 'meta';
const INDEX_KEY = 'index';
// notes-1: the index now lists the chapter's printed notes as well as its
// verses, so a book downloaded from here carries the Psalm titles, stanza names
// and closing lines too. Bumping the label makes a device fetch the new index
// instead of reusing the verse-only one it cached.
// audio-3: the pinned re-voice of livest/liveth (h34) and the h29-h33 fixes
// before it gave many verses a new clip URL. Bumping the label makes every
// device fetch the index again at once instead of keeping a day-old one that
// still points at the older take.
// audio-4: the British (RP) re-voice gave nearly every verse a new clip URL.
// Bumping the label makes every device fetch the index again at once instead of
// keeping a day-old one that still points at the older take.
const INDEX_REVISION = 'audio-5-wiktionary-stanzas';
// The index stays on the device until the library itself changes, so it is
// never re-downloaded on a timer. Asking whether it changed is one tiny
// request, made at most this often per session rather than per verse.
const VERSION_CHECK_MS = 30 * 60 * 1000;
let versionCheck = { at: 0, version: null };
const PROGRESS_EVERY = 10;

export const QUOTA_MESSAGE = 'This device has no space left for offline audio. Remove a downloaded book and try again.';

// Whether this platform keeps offline audio at all. Native apps already carry
// the library, so downloading it again would double the space for nothing.
export function canStoreOfflineAudio() {
  try {
    if (typeof indexedDB === 'undefined') return false;
    if (Capacitor.isNativePlatform()) return false;
    return true;
  } catch {
    return false;
  }
}

// Same host rules as the other public function links: the custom domain serves
// functions at a clean /functions/<name>, base44.app hosting needs the
// app-scoped path.
function indexUrl() {
  const host = (typeof window !== 'undefined' && window.location.hostname) || '';
  const isCustom = host.indexOf('base44.app') === -1 && host.indexOf('localhost') === -1;
  if (isCustom || !appParams?.appId) return '/functions/audioIndex';
  return `/api/apps/${appParams.appId}/functions/audioIndex?app_id=${appParams.appId}`;
}

export function clipUrl(ref) {
  const host = (typeof window !== 'undefined' && window.location.hostname) || '';
  const isCustom = host.indexOf('base44.app') === -1 && host.indexOf('localhost') === -1;
  const query = `?ref=${encodeURIComponent(ref)}`;
  if (isCustom || !appParams?.appId) return `/functions/audioClip${query}`;
  return `/api/apps/${appParams.appId}/functions/audioClip${query}&app_id=${appParams.appId}`;
}

// A small override manifest lets explicitly approved audit fixes take effect
// without waiting for the large library index or replaying an old download.
const auditStorageKey = 'kjb-audit-recordings-v1';
let auditUrls = {};
try { auditUrls = JSON.parse(localStorage.getItem(auditStorageKey) || '{}') || {}; } catch {}
let auditChecked = 0;
let auditRequest = null;
const auditRef = ref => String(ref || '').replace(/^JUD:/,'JDE:').replace(/:[ph]\d+$/,'');
function saveAuditUrls() {
  try { localStorage.setItem(auditStorageKey, JSON.stringify(auditUrls)); } catch {}
}
export function rememberAuditRecording(ref, url) {
  if (!/^https:\/\//.test(url || '')) return;
  auditUrls[auditRef(ref)] = url;
  saveAuditUrls();
}
function refreshAuditUrls() {
  if (auditRequest) return auditRequest;
  auditChecked = Date.now();
  auditRequest = (async () => {
    const url = clipUrl('GEN:1:1') + '&audit=1';
    const res = await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(2000)});
    if (!res.ok) return;
    const data = await res.json();
    if (data?.clips && typeof data.clips === 'object') {
      auditUrls = {...auditUrls,...data.clips};
      saveAuditUrls();
    }
  })().catch(()=>{}).finally(()=>{auditRequest=null;});
  return auditRequest;
}
export function isAuditRecordingUrl(ref,url) { return !!url && auditUrls[auditRef(ref)] === url; }
export async function auditAudioUrlFor(ref) {
  if (!/^[A-Z0-9]{3}:\d+:[1-9]\d*(?::[ph]\d+)?$/.test(String(ref)) || navigator.onLine === false) return null;
  const key = auditRef(ref);
  if (auditRequest && !auditUrls[key]) await auditRequest;
  else if (!auditChecked) await refreshAuditUrls();
  else if (Date.now()-auditChecked > 60000) refreshAuditUrls();
  return auditUrls[key] || null;
}

// A clip recorded after this device downloaded the index is not in that list
// yet, and waiting for the list to be rebuilt meant a freshly voiced book title
// or verse stayed silent for up to an hour. Asking for that one reference
// answers in a few bytes, so a new recording plays as soon as it exists.
const directUrls = new Map();

// Jude's clips are filed under JUD while the reader asks for JDE, the same
// mapping the library index applies. Without it this one book stayed silent
// until the whole index arrived.
function storedRef(ref) {
  return String(ref).startsWith('JDE:') ? `JUD:${String(ref).slice(4)}` : ref;
}

export async function directAudioUrlFor(ref) {
  if (!ref) return null;
  const known = directUrls.get(ref);
  if (known) return known;
  const candidates = [...new Set([ref, storedRef(ref)])];
  for (const candidate of candidates) {
    try {
      const res = await fetch(clipUrl(candidate), { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (!res.ok) continue;
      const data = await res.json();
      const url = typeof data?.url === 'string' && data.url.startsWith('http') ? data.url : null;
      // Only a hit is remembered: a clip voiced later in this session must still
      // be found when the reading reaches it.
      if (url) { directUrls.set(ref, url); return url; }
    } catch {
      // Try the book's recorded code next, then give up on this clip.
    }
  }
  return null;
}

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('offline audio is not available on this device'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CLIPS)) db.createObjectStore(CLIPS, { keyPath: 'ref' });
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('could not open offline storage'));
    req.onblocked = () => reject(new Error('could not open offline storage'));
  }).catch((err) => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('aborted'));
  });
}

function isQuotaError(err) {
  const name = err?.name || '';
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || err?.code === 22;
}

async function readMeta(key) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(META, 'readonly');
      const req = tx.objectStore(META).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function writeMeta(key, value) {
  const db = await openDb();
  const tx = db.transaction(META, 'readwrite');
  tx.objectStore(META).put({ ...value, key });
  await txDone(tx);
}

async function getClip(ref) {
  const db = await openDb();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS, 'readonly');
    const req = tx.objectStore(CLIPS).get(ref);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function putClip(row) {
  try {
    const db = await openDb();
    const tx = db.transaction(CLIPS, 'readwrite');
    tx.objectStore(CLIPS).put(row);
    await txDone(tx);
  } catch (err) {
    if (isQuotaError(err)) throw new Error(QUOTA_MESSAGE);
    throw err;
  }
}

/**
 * Drop the clips whose stored URL is no longer the one the server publishes for
 * that verse. The index names books JDE for Jude while the clip rows use JUD,
 * so the lookup follows the same mapping the index does.
 */
async function pruneStaleClips(books) {
  if (!books) return;
  let rows = [];
  try {
    const db = await openDb();
    rows = await new Promise((resolve, reject) => {
      const tx = db.transaction(CLIPS, 'readonly');
      const req = tx.objectStore(CLIPS).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch { return; }
  const stale = [];
  for (const row of rows) {
    const ref = String(row?.ref || '');
    const cut = ref.indexOf(':');
    if (cut < 0 || !row?.url) continue;
    const book = ref.slice(0, cut) === 'JUD' ? 'JDE' : ref.slice(0, cut);
    const current = books?.[book]?.[ref.slice(cut + 1)];
    if (current && current !== row.url) stale.push(ref);
  }
  if (!stale.length) return;
  try {
    const db = await openDb();
    const tx = db.transaction(CLIPS, 'readwrite');
    const store = tx.objectStore(CLIPS);
    stale.forEach((ref) => { revokeCachedUrl(ref); store.delete(ref); });
    await txDone(tx);
  } catch { /* the clip simply gets refetched later */ }
}

async function clipKeys(book) {
  const db = await openDb();
  const prefix = `${book}:`;
  const keys = await new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS, 'readonly');
    const req = tx.objectStore(CLIPS).getAllKeys();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
  return keys.filter((key) => String(key).startsWith(prefix)).map(String);
}

// Which clips of this book are on the device, and how much space they take.
async function bookBytes(book) {
  const db = await openDb();
  const prefix = `${book}:`;
  return await new Promise((resolve, reject) => {
    let count = 0;
    let bytes = 0;
    const tx = db.transaction(CLIPS, 'readonly');
    const req = tx.objectStore(CLIPS).openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      if (String(cursor.key).startsWith(prefix)) {
        count += 1;
        bytes += Number(cursor.value?.blob?.size) || 0;
      }
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => resolve({ count, bytes });
    tx.onabort = () => reject(tx.error);
  });
}

/** Every book with clips on this device: [{ book, verses, bytes }], largest first. */
export async function downloadedBooks() {
  if (!canStoreOfflineAudio()) return [];
  const db = await openDb();
  const found = new Map();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS, 'readonly');
    const req = tx.objectStore(CLIPS).openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const book = String(cursor.key).split(':')[0];
      const row = found.get(book) || { book, verses: 0, bytes: 0 };
      row.verses += 1;
      row.bytes += Number(cursor.value?.blob?.size) || 0;
      found.set(book, row);
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  return [...found.values()].sort((a, b) => b.bytes - a.bytes);
}

/**
 * The library's version as the server currently publishes it, or null when the
 * question cannot be asked (offline, or the request failed). Cached for a few
 * minutes because this is asked on every verse lookup otherwise.
 */
async function libraryVersion() {
  if (Date.now() - versionCheck.at < VERSION_CHECK_MS) return versionCheck.version;
  try {
    const res = await fetch(`${indexUrl()}?version=1`, { cache: 'no-cache' });
    const data = res.ok ? await res.json() : null;
    versionCheck = { at: Date.now(), version: data?.version || null };
    return versionCheck.version;
  } catch {
    versionCheck = { at: Date.now(), version: null };
    return null;
  }
}

// One shared download. Opening Listen warms several clips at once; those must
// not each rebuild and download the entire Bible's index before audio can start.
let indexRequest = null;
function fetchIndex() {
  if (!indexRequest) indexRequest = downloadIndex().finally(() => { indexRequest = null; });
  return indexRequest;
}

// Downloads the list and replaces the copy on the device.
async function downloadIndex() {
  const res = await fetch(indexUrl(), { cache: 'no-cache', signal: AbortSignal.timeout(90000) });
  if (!res.ok) throw new Error(`index ${res.status}`);
  const data = await res.json();
  if (!data?.books) throw new Error('index is empty');
  await writeMeta(INDEX_KEY, {
    generatedAt: data.generatedAt || new Date().toISOString(),
    label: INDEX_REVISION,
    revision: data.revision || '',
    version: data.version || '',
    count: Number(data.count) || 0,
    books: data.books,
  });
  // A re-voiced verse gets a new clip URL. Clips are kept by verse reference,
  // so a book already on the device would otherwise keep playing the older
  // take for ever: any clip whose URL no longer matches the index is dropped
  // here and fetched again the next time it is needed.
  await pruneStaleClips(data.books);
  return data;
}

// One refresh at a time: every verse lookup asks for the index.
let refreshing = null;
function refreshInBackground(stored) {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const version = await libraryVersion();
    // No answer means nothing can be compared, so the copy stands rather than
    // being thrown away and re-downloaded on a guess.
    if (!version || version === stored.version) return;
    await fetchIndex();
  })().catch(() => {}).finally(() => { refreshing = null; });
  return refreshing;
}

/**
 * The list of every voiced verse on the server, grouped by book, kept on the
 * device until the library changes. Offline, the copy already here is what
 * makes a downloaded book playable, so it is returned instead of throwing.
 */
export async function loadIndex({ force = false } = {}) {
  const stored = await readMeta(INDEX_KEY);
  // The label is this app's own stamp, not the server's revision string: it is
  // what a release bumps to force every device onto a fresh list at once. It is
  // stored beside the index so the check survives a reload.
  const usable = stored?.books && stored.label === INDEX_REVISION;
  if (usable && !force) {
    // The copy already on the device answers at once. The library is being
    // re-recorded all day, so its version keeps moving, and waiting for the
    // fresh multi-megabyte list before the first verse is what made pressing
    // Listen slow. The check runs behind the reading instead, so the next
    // press already holds the newer list.
    refreshInBackground(stored);
    return stored;
  }

  try {
    return await fetchIndex();
  } catch (err) {
    if (stored?.books) return stored;
    throw err;
  }
}

/** Resolve a verse/note to its already-generated public MP3 in Base44's index. */
export async function serverAudioUrlFor(ref) {
  if (!ref) return null;
  try {
    // Playback may use an index already on the device, but must never wait for
    // the full-library rebuild. On a first launch the single-clip lookup below
    // can answer while the shared index downloads in the background.
    const index = await readMeta(INDEX_KEY);
    if (!index?.books || index.label !== INDEX_REVISION) loadIndex().catch(() => {});
    else refreshInBackground(index);
    const parts = String(ref).split(':');
    if (parts.length < 3) return null;
    const book = parts[0] === 'JUD' ? 'JDE' : parts[0];
    const chapter = parts[1];
    const label = parts.slice(2).join(':');
    const note = index?.notes?.[`${book}:${chapter}:${label.split(':')[0]}`];
    if (note) return note;
    const verse = label.split(':')[0];
    return index?.books?.[book]?.[`${chapter}:${verse}`] || null;
  } catch {
    return null;
  }
}

/** How much of this book is on the device: { total, cached, bytes }. */
export async function bookStatus(book) {
  if (!book) return { total: 0, cached: 0, bytes: 0 };
  let total = 0;
  try {
    const index = await loadIndex();
    total = Object.keys(index?.books?.[book] || {}).length;
  } catch {
    total = 0;
  }
  try {
    const { count, bytes } = await bookBytes(book);
    return { total: Math.max(total, count), cached: count, bytes };
  } catch {
    return { total, cached: 0, bytes: 0 };
  }
}

/**
 * Download every verse of a book that is not on the device yet.
 * Reports { done, total, bytes } to onProgress while it runs, can be stopped
 * with an AbortSignal, and steps over a single clip that will not fetch rather
 * than throwing the whole book away.
 */
export async function downloadBook(book, onProgress, signal) {
  if (!book) throw new Error('No book to download.');
  // Downloading wants the exact list, not the copy the player is reading from:
  // a book recorded minutes ago is only complete in the newer one.
  const index = await loadIndex({ force: true });
  const entries = Object.entries(index?.books?.[book] || {});
  if (!entries.length) throw new Error('This book has no audio ready to download yet.');

  const have = new Set(await clipKeys(book));
  const total = entries.length;
  let done = 0;
  let bytes = 0;

  for (const [key, url] of entries) {
    if (signal?.aborted) throw new DOMException('Download cancelled', 'AbortError');
    const ref = `${book}:${key}`;
    done += 1;

    if (!have.has(ref)) {
      try {
        const res = await fetch(url, { signal });
        if (!res.ok) throw new Error(`clip ${res.status}`);
        const blob = await res.blob();
        await putClip({ ref, url, blob });
        bytes += blob.size;
      } catch (err) {
        if (err?.name === 'AbortError') throw err;
        if (isQuotaError(err) || err?.message === QUOTA_MESSAGE) throw new Error(QUOTA_MESSAGE);
        // One missing clip must never cost the reader the rest of the book: the
        // verse simply falls back to the normal online lookup.
        console.warn('[offlineAudio] clip failed', ref, err?.message);
      }
    }

    if (done % PROGRESS_EVERY === 0) onProgress?.({ done, total, bytes });
  }

  onProgress?.({ done, total, bytes });
  return { done, total, bytes };
}

/** Remove a book's clips from the device and free their object URLs. */
export async function deleteBook(book) {
  if (!book) return;
  const keys = await clipKeys(book);
  keys.forEach((key) => revokeCachedUrl(key));
  if (!keys.length) return;
  const db = await openDb();
  const tx = db.transaction(CLIPS, 'readwrite');
  const store = tx.objectStore(CLIPS);
  keys.forEach((key) => store.delete(key));
  await txDone(tx);
}

// Object URLs are created once per verse and kept for the life of the page: the
// player asks for the same verse again when it replays a chapter, and building a
// new URL each time would leak one blob URL per request.
const urlMemo = new Map();

function revokeCachedUrl(ref) {
  const url = urlMemo.get(ref);
  if (!url) return;
  urlMemo.delete(ref);
  try {
    URL.revokeObjectURL(url);
  } catch {
    // Already revoked or unsupported: nothing to clean up.
  }
}

/** A playable blob URL for a downloaded verse, or null when it is not here. */
export async function cachedUrl(ref) {
  if (!ref) return null;
  // Native apps play from their own bundle (localAudio.js), so there is nothing
  // to look up here and no reason to open a database on every verse.
  if (!canStoreOfflineAudio()) return null;
  const memo = urlMemo.get(ref);
  if (memo) return memo;
  try {
    const row = await getClip(ref);
    if (!row?.blob) return null;
    const url = URL.createObjectURL(row.blob);
    urlMemo.set(ref, url);
    return url;
  } catch {
    return null;
  }
}