// Per-verse clips kept as GitHub release assets.
//
// The library normally holds audio the platform uploaded, which costs an
// integration credit per verse. A published release serves each asset at a
// permanent, public URL, so a verse can be filed there instead and the reader
// plays it exactly like any other clip.
//
// Releases are split by book, and then by part: GitHub refuses a release with
// more than a thousand assets, and the biggest books need far more than that
// once the plain takes, the corrected takes and the printed notes are counted.
// A new part is opened as soon as a book's release is full, so nothing is lost
// to the cap. (Matthew, Luke and Acts each lost over a thousand takes to it
// before the parts existed: the upload was refused and the refusal was read as
// "already there", so the rows pointed at files that were never created.)

import { AUDIO_REPO, archiveBook, githubRequest } from './audioArchive.ts';

// GitHub's own limit: a release holds at most a thousand assets.
export const ASSET_LIMIT = 1000;
// A book has never needed more than four parts; the ceiling only stops the
// lookup walking forever if something unexpected fills every one of them.
const MAX_PARTS = 12;

export const clipTag = (book: string, part = 1) =>
  part <= 1 ? `clips-${archiveBook(book)}` : `clips-${archiveBook(book)}-${part}`;
export const clipName = (ref: string) => `${ref.replace(/:/g, '_')}.mp3`;
export const clipUrl = (tag: string, name: string) =>
  `https://github.com/${AUDIO_REPO}/releases/download/${tag}/${name}`;

// The release a book's next clip goes on: the first part with room left. A
// published release is required — assets on a draft release are not
// downloadable without a token.
export async function loadClipRelease(headers: Record<string, string>, book: string) {
  for (let part = 1; part <= MAX_PARTS; part += 1) {
    const tag = clipTag(book, part);
    const found = await fetch(`https://api.github.com/repos/${AUDIO_REPO}/releases/tags/${tag}`, {
      headers,
      signal: AbortSignal.timeout(30000),
    });
    if (!found.ok && found.status !== 404) throw new Error(`Clip release lookup failed (${found.status})`);
    if (found.ok) {
      const release = await found.json();
      if ((release.assets || []).length < ASSET_LIMIT) return release;
      continue;
    }
    const created = await githubRequest(`https://api.github.com/repos/${AUDIO_REPO}/releases`, headers, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tag_name: tag,
        name: `Verse clips (${archiveBook(book)}${part > 1 ? ` part ${part}` : ''})`,
        draft: false,
        prerelease: false,
      }),
    });
    return created.json();
  }
  throw new Error(`Every clip release for ${book} is full`);
}

// Uploads one verse. An asset that is already there is not an error: a re-run
// after a partial batch finds its earlier work and carries on. Every other
// refusal is raised, because a clip that was not uploaded must not be filed as
// if it were.
// The asset already filed under this name, if any. GitHub has no lookup by
// name, so the release's assets are walked a page at a time.
async function findAsset(headers: Record<string, string>, release: any, name: string) {
  for (let page = 1; page <= 12; page += 1) {
    const response = await fetch(
      `https://api.github.com/repos/${AUDIO_REPO}/releases/${release.id}/assets?per_page=100&page=${page}`,
      { headers, signal: AbortSignal.timeout(30000) },
    );
    if (!response.ok) return null;
    const assets = await response.json();
    const hit = (assets || []).find((asset: any) => asset.name === name);
    if (hit) return hit;
    if (!assets || assets.length < 100) return null;
  }
  return null;
}

export async function uploadClip(headers: Record<string, string>, release: any, name: string, bytes: Uint8Array) {
  const uploadUrl = release.upload_url.replace(/\{.*$/, '') + `?name=${encodeURIComponent(name)}`;
  const post = () =>
    fetch(uploadUrl, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'audio/mpeg' },
      body: bytes,
      signal: AbortSignal.timeout(60000),
    });
  const response = await post();
  if (response.ok) return response.json();
  // The whole body is read before the reason is looked for. GitHub's refusal
  // puts a request id and a documentation link ahead of the code, so cutting the
  // text short hid "already_exists" and a clip that was already on the release
  // was thrown away as a hard failure — the verse then stayed pending for ever
  // and the book it belongs to never moved on, which is what stalled the run.
  const body = await response.text();
  if (response.status !== 422 || !/already_exists/i.test(body)) {
    throw new Error(`Clip upload failed (${response.status}): ${body.slice(0, 160)}`);
  }
  // A name already on the release used to mean the new take was dropped and the
  // old audio kept playing: every correction made after a verse was first
  // recorded was silently thrown away. A take that was just voiced replaces the
  // file, so a corrected verse really does change.
  const existing = await findAsset(headers, release, name);
  if (!existing) {
    // The name is claimed but no asset carries it: the earlier replace was cut
    // off after its delete, so the file is not on the release at all. Filing a
    // verse against it left a dead link that 404s for ever (three verses were
    // lost this way), so the upload is tried once more and, if the name is
    // still refused, raised so the caller keeps the verse pending.
    const again = await post();
    if (again.ok) return again.json();
    throw new Error(`Clip upload refused (${again.status}): ${(await again.text()).slice(0, 160)}`);
  }
  const removed = await fetch(`https://api.github.com/repos/${AUDIO_REPO}/releases/assets/${existing.id}`, {
    method: 'DELETE',
    headers,
    signal: AbortSignal.timeout(30000),
  });
  if (!removed.ok && removed.status !== 204) {
    throw new Error(`Could not replace ${name} (${removed.status})`);
  }
  const retry = await post();
  if (retry.ok) return retry.json();
  const retryBody = await retry.text();
  // The name reappeared while this upload was replacing it: the file is on the
  // release either way, so the verse is filed instead of left pending. The
  // claim is checked rather than assumed, because a name with no file behind
  // it is exactly the dead link this was meant to avoid.
  if (retry.status === 422 && /already_exists/i.test(retryBody)) {
    const back = await findAsset(headers, release, name);
    if (back) return back;
  }
  throw new Error(`Clip upload failed (${retry.status}): ${retryBody.slice(0, 160)}`);
}