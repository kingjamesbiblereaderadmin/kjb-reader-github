// Unpacks the Listen audio bundle into a native build.
//
// The 66 per-book archives (one zip per book, one mp3 per verse) live on the
// audio-v1 GitHub release. This script pulls them and writes plain files to
// where each platform needs them:
//
//   node scripts/fetch-audio-bundle.js ios
//     -> ios/App/App/public/audio/<BOOK>/<CCC>_<VVV>.mp3
//        (public/ is a folder reference, so everything in it ships inside the
//        .app; LocalAudioServer.swift serves it over loopback)
//
//   node scripts/fetch-audio-bundle.js android
//     -> android/audio-pack-{1,2}/src/main/assets/audio/<BOOK>/<CCC>_<VVV>.mp3
//        (two Play asset packs, split so neither pack passes Play's 1.5 GB
//        per-pack ceiling; MainActivity serves them on the live-site host)
//
//   node scripts/fetch-audio-bundle.js apk
//     -> android/app/src/main/assets/audio/<BOOK>/<CCC>_<VVV>.mp3
//        (the ApexHub OTA channel: a plain APK cannot carry asset packs, so
//        the clips go straight into the APK's own assets)
//
// Nothing is re-encoded: the mp3 bytes in the archive are the bytes that ship.
// The step fails loudly if the bundle is short a single verse, because a
// half-populated bundle would show up as random silent verses in the app.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const REPO = 'kingjamesbiblereaderadmin/kjb-reader-github';
const TAG = 'audio-v1';
const EXPECTED_CLIPS = 31102;
const EXPECTED_BOOKS = 66;
const TOKEN = process.env.AUDIO_RELEASE_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN;

const IOS_DEST = path.join('ios', 'App', 'App', 'public', 'audio');
const APK_DEST = path.join('android', 'app', 'src', 'main', 'assets', 'audio');
const ANDROID_PACKS = [
  path.join('android', 'audio-pack-1', 'src', 'main', 'assets', 'audio'),
  path.join('android', 'audio-pack-2', 'src', 'main', 'assets', 'audio'),
];

// The chapter's printed notes (Psalm superscriptions, epistle subscriptions,
// the Hebrew stanza names, book title pages and the two closing lines) are not
// in the per-book archives: they live in the app's clip library and are listed
// by the public audioIndex endpoint. They are written beside the verses here,
// so a whole chapter reads with no connection.
const APP_URL = process.env.KJB_APP_URL || 'https://kingjamesbiblereader.base44.app';
const NOTE_LABEL = /^(?:sub|col|end|title|book-full|chapter(?:-c2)?|h\d+)$/;


// Extract one archive. Python's zipfile is used first because it behaves the
// same everywhere (macOS and Linux runners, and the python shim some sandboxes
// put on PATH as `unzip`); the real `unzip` is the fallback.
function extractZip(zipPath, dest) {
  fs.mkdirSync(dest, { recursive: true });
  try {
    execFileSync('python3', ['-m', 'zipfile', '-e', zipPath, dest], { stdio: 'pipe' });
  } catch (err) {
    execFileSync('unzip', [zipPath, '-o', '-q', '-d', dest], { stdio: 'pipe' });
  }
}

function die(msg) {
  console.error(`fetch-audio-bundle: ${msg}`);
  process.exit(1);
}

// Retry transient gateway responses and interrupted response bodies without
// accepting a partial index. A non-retryable response still fails the build.
async function retry(label, operation, attempts = 5) {
  let last;
  for (let i = 1; i <= attempts; i++) {
    try { return await operation(); }
    catch (err) {
      last = err;
      if (err.permanent || i === attempts) break;
      // A rate-limited endpoint says how long to wait; honour it rather than
      // climbing a short backoff that gives up inside the same window.
      const wait = Math.min(65000, err.retryAfter || 2000 * 2 ** (i - 1));
      console.warn(`${label}: attempt ${i} failed (${err.message}); retrying in ${wait / 1000}s`);
      await new Promise(resolve => setTimeout(resolve, wait));
    }
  }
  throw new Error(`${label}: ${last?.message || 'failed'}`);
}

function checkResponse(res, label) {
  if (res.ok) return;
  const err = new Error(`${label} -> HTTP ${res.status}`);
  err.permanent = res.status < 500 && ![408, 429].includes(res.status);
  throw err;
}

// A previously successful native release is a read-only backup of the
// recordings already shipped. Only use it if the live index is unavailable;
// never synthesize new recordings or accept a missing/partial note bundle.
async function archivedNotes(tmp) {
  const token = process.env.GITHUB_TOKEN;
  if (!token || process.env.KJB_ALLOW_ARCHIVED_NOTES !== '1') {
    throw new Error('previous verified Apple artifact fallback is not enabled');
  }
  const base = `https://api.github.com/repos/${REPO}`;
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
    'User-Agent': 'kjb-fetch-audio-bundle' };
  async function json(url) {
    return retry('GitHub artifact listing', async () => {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(60000) });
      checkResponse(res, 'GitHub artifact listing');
      return res.json();
    });
  }
  const runs = (await json(`${base}/actions/workflows/build-apple.yml/runs?status=success&per_page=30`)).workflow_runs || [];
  let source;
  for (const run of runs) {
    const artifacts = (await json(`${base}/actions/runs/${run.id}/artifacts?per_page=100`)).artifacts || [];
    const artifact = artifacts.find(a => a.name === 'KJB-Reader-MAIN-iOS' && !a.expired);
    if (artifact) { source = { run, artifact }; break; }
  }
  if (!source) throw new Error('no unexpired successful iOS release artifact with audio');
  console.log(`Recovering existing chapter-note recordings from successful Apple run ${source.run.id}, artifact ${source.artifact.id}`);
  const zip = path.join(tmp, 'prior-ios.zip');
  const dest = path.join(tmp, 'prior-notes');
  await retry('prior iOS artifact download', async () => {
    fs.rmSync(zip, { force: true });
    const res = await fetch(`${base}/actions/artifacts/${source.artifact.id}/zip`, {
      headers, signal: AbortSignal.timeout(20 * 60 * 1000),
    });
    checkResponse(res, 'prior iOS artifact');
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(zip));
    if (source.artifact.size_in_bytes && fs.statSync(zip).size !== source.artifact.size_in_bytes) {
      throw new Error('artifact download byte count mismatch');
    }
  }, 3);
  // Select only the .xcarchive's original chapter notes, not the IPA,
  // verse clips, metadata, signing files or anything from another bundle.
  execFileSync('python3', ['-c', `
import pathlib, re, sys, zipfile
archive, dest = sys.argv[1:]
rx = re.compile(r'(?:^|/)App\\.xcarchive/Products/Applications/App\\.app/public/audio/([A-Z0-9]{3})/(\\d{3}_(?:sub|col|end|title|book-full|chapter(?:-c2)?|h\\d+)\\.mp3)$')
seen = set()
with zipfile.ZipFile(archive) as z:
    for member in z.infolist():
        m = rx.search(member.filename)
        if not m: continue
        key = m.groups()
        if key in seen or member.file_size <= 0: raise ValueError("invalid or duplicate note: " + member.filename)
        seen.add(key)
        target = pathlib.Path(dest).joinpath(*key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(z.read(member))
print("Recovered", len(seen), "original note clips from successful release")
`, zip, dest], { stdio: 'inherit' });
  fs.rmSync(zip, { force: true });
  const entries = [];
  for (const book of fs.readdirSync(dest)) {
    for (const name of fs.readdirSync(path.join(dest, book))) {
      const [chapter, label] = name.replace(/\.mp3$/, '').split('_');
      const file = path.join(dest, book, name);
      entries.push({ key: `${book}:${Number(chapter)}:${label}`, book, name, file });
    }
  }
  if (entries.length < 200) throw new Error(`verified release contained only ${entries.length} notes`);
  for (let verse = 1; verse <= 169; verse += 8) {
    if (!entries.some(e => e.book === 'PSA' && e.name === `119_h${verse}.mp3`)) {
      throw new Error(`verified release is missing Psalm 119 stanza ${verse}`);
    }
  }
  return entries;
}

// Every chapter note the reader can ask for, keyed "<BOOK>:<chapter>:<label>".
async function loadNotes(tmp) {
  try {
    // The index pages the whole clip table, so a cold build can be told to wait:
    // "Rate limit exceeded: entity_list allows 140 requests per 60s ... Retry
    // after 37s." Read that hint and keep trying well past one window.
    const body = await retry('audioIndex', async () => {
      const res = await fetch(`${APP_URL}/functions/audioIndex`, { signal: AbortSignal.timeout(90000) });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        const err = new Error(`audioIndex -> HTTP ${res.status}`);
        err.permanent = res.status < 500 && ![408, 429].includes(res.status);
        const hint = /retry after (\d+)\s*s/i.exec(text);
        if (hint) err.retryAfter = (Number(hint[1]) + 5) * 1000;
        throw err;
      }
      return res.json();
    }, process.env.KJB_ALLOW_ARCHIVED_NOTES === '1' ? 2 : 10);
    const entries = [];
    for (const [key, url] of Object.entries(body.notes || {})) {
      const [book, chapter, label] = key.split(':');
      if (!book || !/^\d+$/.test(chapter || '') || !NOTE_LABEL.test(label || '') || !url) continue;
      entries.push({ key, book, name: `${chapter.padStart(3, '0')}_${label}.mp3`, url });
    }
    if (entries.length < 200) throw new Error(`audioIndex listed only ${entries.length} chapter notes`);
    return entries;
  } catch (err) {
    console.warn(`Live chapter-note index unavailable: ${err.message}`);
    return archivedNotes(tmp);
  }
}

// Writes one book's notes into its audio folder. Nothing is re-encoded: the
// stored mp3 bytes are the bytes that ship.
async function writeNotes(bookDir, entries) {
  let bytes = 0;
  for (let at = 0; at < entries.length; at += 6) {
    await Promise.all(entries.slice(at, at + 6).map(async (note) => {
      const buf = note.file ? fs.readFileSync(note.file) : await retry(note.key, async () => {
        const res = await fetch(note.url, { signal: AbortSignal.timeout(90000) });
        checkResponse(res, 'note clip');
        return Buffer.from(await res.arrayBuffer());
      });
      if (!buf.length) die(`${note.key}: note clip is empty`);
      fs.writeFileSync(path.join(bookDir, note.name), buf);
      bytes += buf.length;
    }));
  }
  return bytes;
}

async function api(url, accept = 'application/vnd.github+json') {
  const res = await fetch(url, {
    headers: {
      Authorization: `token ${TOKEN}`,
      Accept: accept,
      'User-Agent': 'kjb-fetch-audio-bundle',
    },
  });
  checkResponse(res, 'GitHub release API');
  return res;
}

async function main() {
  const platform = process.argv[2];
  if (!['ios', 'android', 'apk'].includes(platform)) {
    die('usage: node scripts/fetch-audio-bundle.js ios|android|apk');
  }
  if (!TOKEN) die('AUDIO_RELEASE_TOKEN is not set');

  const rels = await (await api(`https://api.github.com/repos/${REPO}/releases?per_page=30`)).json();
  const release = rels.find((r) => r.tag_name === TAG);
  if (!release) die(`release ${TAG} not found`);
  const assets = release.assets.filter((a) => a.name.endsWith('.zip'));
  if (assets.length !== EXPECTED_BOOKS) die(`expected 66 book archives, found ${assets.length}`);
  const names = new Set(assets.map(a => a.name));
  if (names.size !== EXPECTED_BOOKS) die('duplicate book archives');

  // Wipe whatever a previous run left behind so a stale book can't linger.
  const roots = platform === 'ios' ? [IOS_DEST] : platform === 'apk' ? [APK_DEST] : ANDROID_PACKS;
  for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
  for (const root of roots) fs.mkdirSync(root, { recursive: true });

  const tmp = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || '/tmp', 'kjb-audio-'));
  console.log(`release ${TAG}: ${assets.length} archives -> ${platform}`);

  const noteEntries = await loadNotes(tmp);
  const notesByBook = new Map();
  for (const note of noteEntries) {
    // Jude's chapter notes are recorded under the other spelling of its code
    // (JUD) while its archive — and the app's own lookup — use JDE, so the
    // notes are filed in the archive's folder or they would never ship.
    const book = note.book === 'JUD' ? 'JDE' : note.book;
    if (!notesByBook.has(book)) notesByBook.set(book, []);
    notesByBook.get(book).push(note);
  }
  console.log(`chapter notes: ${noteEntries.length}`);

  // The archives are 1.5 GB in total and a single dropped connection used to
  // kill the whole build with "TypeError: terminated". Retry each archive with
  // backoff instead, and verify the byte count every time.
  async function downloadAsset(asset, attempts = 4) {
    let lastErr;
    for (let i = 1; i <= attempts; i += 1) {
      try {
        const res = await api(
          `https://api.github.com/repos/${REPO}/releases/assets/${asset.id}`,
          'application/octet-stream',
        );
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length !== asset.size) {
          throw new Error(`got ${buf.length} bytes, expected ${asset.size}`);
        }
        return buf;
      } catch (err) {
        lastErr = err;
        if (i < attempts) {
          const wait = 3000 * i;
          console.log(`  ${asset.name}: attempt ${i} failed (${err.message}); retrying in ${wait / 1000}s`);
          await new Promise((r) => setTimeout(r, wait));
        }
      }
    }
    throw new Error(`${asset.name}: download failed after ${attempts} attempts (${lastErr.message})`);
  }

  // Android: two packs, each kept as small as possible by giving every book to
  // whichever pack currently holds less.
  const packLoad = [0, 0];
  let clips = 0;
  let noteClips = 0;
  for (const asset of [...assets].sort((a, b) => a.name.localeCompare(b.name))) {
    const book = asset.name.replace(/\.zip$/, '');
    let destRoot = platform === 'apk' ? APK_DEST : IOS_DEST;
    let packIndex = -1;
    if (platform === 'android') {
      packIndex = packLoad[0] <= packLoad[1] ? 0 : 1;
      packLoad[packIndex] += asset.size;
      destRoot = ANDROID_PACKS[packIndex];
    }
    const bookDir = path.join(destRoot, book);
    const already = fs.existsSync(bookDir)
      && fs.readdirSync(bookDir).some((f) => f.endsWith('.mp3'));
    if (already) {
      // A previous run already unpacked this book; keep it so a retry is cheap.
      const n = fs.readdirSync(bookDir).filter((f) => f.endsWith('.mp3')).length;
      clips += n;
      const bookNotes = notesByBook.get(book) || [];
      const noteBytes = await writeNotes(bookDir, bookNotes);
      noteClips += bookNotes.length;
      if (packIndex >= 0) packLoad[packIndex] += noteBytes;
      console.log(`  ${book}: already extracted (${n} clips), skipped`);
      continue;
    }

    const zipPath = path.join(tmp, asset.name);
    const buf = await downloadAsset(asset);
    fs.writeFileSync(zipPath, buf);

    fs.mkdirSync(bookDir, { recursive: true });
    extractZip(zipPath, bookDir);
    const n = fs.readdirSync(bookDir).filter((f) => f.endsWith('.mp3')).length;
    if (!n) die(`${book}: archive contains no audio clips`);
    for (const f of fs.readdirSync(bookDir).filter(f => f.endsWith('.mp3'))) {
      if (fs.statSync(path.join(bookDir, f)).size === 0) die(`${book}/${f}: empty audio clip`);
    }
    clips += n;
    const bookNotes = notesByBook.get(book) || [];
    const noteBytes = await writeNotes(bookDir, bookNotes);
    noteClips += bookNotes.length;
    if (packIndex >= 0) packLoad[packIndex] += noteBytes;
    console.log(`  ${book}: ${n} clips + ${bookNotes.length} notes (${(asset.size / 1e6).toFixed(1)} MB)`);
    fs.rmSync(zipPath, { force: true });
  }

  let books = 0;
  for (const root of roots) {
    for (const entry of fs.readdirSync(root)) {
      if (fs.statSync(path.join(root, entry)).isDirectory()) books += 1;
    }
  }
  console.log(`books ${books}, clips ${clips}/${EXPECTED_CLIPS}, notes ${noteClips}/${noteEntries.length}`);
  if (platform === 'android') {
    console.log(`packs: ${(packLoad[0] / 1e9).toFixed(2)} GB + ${(packLoad[1] / 1e9).toFixed(2)} GB`);
    if (Math.max(...packLoad) > 1.5e9) die('a pack is over Play\'s 1.5 GB per-pack limit');
  }
  if (books !== EXPECTED_BOOKS) die(`expected ${EXPECTED_BOOKS} books, found ${books}`);
  if (clips !== EXPECTED_CLIPS) die(`expected ${EXPECTED_CLIPS} clips, found ${clips}`);
  if (noteClips !== noteEntries.length) die(`expected ${noteEntries.length} chapter notes, wrote ${noteClips}`);
  fs.rmSync(tmp, { recursive: true, force: true });
}

main().catch((err) => die(err?.stack || String(err)));