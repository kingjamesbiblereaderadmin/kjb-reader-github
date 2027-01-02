// Keeps the grouped RP batch's audio on GitHub release assets, so storing it
// costs no Base44 integration credits. Uses the app's GitHub connector.
import { AUDIO_REPO, githubHeaders, githubRequest } from './audioArchive.ts';
import { clipUrl, loadClipRelease, uploadClip } from './githubClips.ts';

async function headersFor(db: any, githubToken?: string) {
  if (githubToken !== undefined) {
    if (!githubToken.trim()) throw new Error('Independent GitHub storage token is missing');
    return githubHeaders(githubToken);
  }
  const { accessToken } = await db.connectors.getConnection('github');
  return githubHeaders(accessToken);
}

// True only when the connector can write to the audio repository.
export async function githubStoreReady(db: any, githubToken?: string) {
  const headers = await headersFor(db, githubToken);
  const repo = await (await githubRequest('https://api.github.com/repos/' + AUDIO_REPO, headers)).json();
  return repo?.permissions?.push === true;
}

// Every name is unique to its bytes or attempt, so earlier takes are never replaced.
export async function storeOnGithub(db: any, group: string, name: string, bytes: Uint8Array, githubToken?: string) {
  const headers = await headersFor(db, githubToken);
  const release = await loadClipRelease(headers, group);
  if (githubToken !== undefined) {
    // Independent writes use a fresh immutable asset name; never replace a prior take.
    const uniqueName = name.replace(/\.mp3$/i, '') + '-' + crypto.randomUUID() + '.mp3';
    const asset = await uploadClip(headers, release, uniqueName, bytes);
    const url = clipUrl(release.tag_name, uniqueName);
    const downloaded = await fetch(url, {signal:AbortSignal.timeout(60000)});
    if (!downloaded.ok) throw new Error('Published asset readback failed ('+downloaded.status+')');
    const digest = async (value:BufferSource) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',value))).join(',');
    if (await digest(await downloaded.arrayBuffer()) !== await digest(bytes)) throw new Error('Published asset checksum mismatch');
    return url;
  }
  await uploadClip(headers, release, name, bytes);
  return clipUrl(release.tag_name, name);
}
