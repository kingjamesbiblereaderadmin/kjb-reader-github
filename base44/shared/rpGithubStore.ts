// Keeps the grouped RP batch's audio on GitHub release assets, so storing it
// costs no Base44 integration credits. Uses the app's GitHub connector.
import { AUDIO_REPO, githubHeaders, githubRequest } from './audioArchive.ts';
import { clipUrl, loadClipRelease, uploadClip } from './githubClips.ts';

async function headersFor(db: any) {
  const { accessToken } = await db.connectors.getConnection('github');
  return githubHeaders(accessToken);
}

// True only when the connector can write to the audio repository.
export async function githubStoreReady(db: any) {
  const headers = await headersFor(db);
  const repo = await (await githubRequest('https://api.github.com/repos/' + AUDIO_REPO, headers)).json();
  return repo?.permissions?.push === true;
}

// Every name is unique to its bytes or attempt, so earlier takes are never replaced.
export async function storeOnGithub(db: any, group: string, name: string, bytes: Uint8Array) {
  const headers = await headersFor(db);
  const release = await loadClipRelease(headers, group);
  await uploadClip(headers, release, name, bytes);
  return clipUrl(release.tag_name, name);
}
