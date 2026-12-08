// Per-verse clips kept as GitHub release assets.
//
// The library normally holds audio the platform uploaded, which costs an
// integration credit per verse. A published release serves each asset at a
// permanent, public URL, so a verse can be filed there instead and the reader
// plays it exactly like any other clip.
//
// One release per book: a release is a flat list of assets, so keeping them
// together by book keeps each list short and makes a single book easy to remove.

import { AUDIO_REPO, archiveBook, githubRequest } from './audioArchive.ts';

export const clipTag = (book: string) => `clips-${archiveBook(book)}`;
export const clipName = (ref: string) => `${ref.replace(/:/g, '_')}.mp3`;
export const clipUrl = (tag: string, name: string) =>
  `https://github.com/${AUDIO_REPO}/releases/download/${tag}/${name}`;

// The release for a book, created on first use. A published release is required:
// assets on a draft release are not downloadable without a token.
export async function loadClipRelease(headers: Record<string, string>, book: string) {
  const tag = clipTag(book);
  const found = await fetch(`https://api.github.com/repos/${AUDIO_REPO}/releases/tags/${tag}`, {
    headers,
    signal: AbortSignal.timeout(30000),
  });
  if (found.ok) return found.json();
  if (found.status !== 404) throw new Error(`Clip release lookup failed (${found.status})`);
  const created = await githubRequest(`https://api.github.com/repos/${AUDIO_REPO}/releases`, headers, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tag_name: tag, name: `Verse clips (${archiveBook(book)})`, draft: false, prerelease: false }),
  });
  return created.json();
}

// Uploads one verse. An asset that is already there is not an error: a re-run
// after a partial batch finds its earlier work and carries on.
export async function uploadClip(headers: Record<string, string>, release: any, name: string, bytes: Uint8Array) {
  const uploadUrl = release.upload_url.replace(/\{.*$/, '') + `?name=${encodeURIComponent(name)}`;
  const response = await fetch(uploadUrl, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'audio/mpeg' },
    body: bytes,
    signal: AbortSignal.timeout(60000),
  });
  if (response.ok) return response.json();
  if (response.status === 422) return null;
  throw new Error(`Clip upload failed (${response.status}): ${(await response.text()).slice(0, 160)}`);
}