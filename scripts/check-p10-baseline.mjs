// A build must not silently pick up a different pronunciation source.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const gitBlob = bytes => createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
const manifest = 'reports/pronunciation-audit/canonical-pronunciation-baseline.json';
const { sources, bundleSha256, revision } = JSON.parse(readFileSync(new URL(manifest, root)));
const snapshot = 'reports/pronunciation-audit/audio-pronunciation-snapshot-45b6ebea.json';
const expected = '7a6acbe69f4c4fc04f5488a3ce729c7c80ee6a78';
for (const [path, sha] of Object.entries({...sources, [snapshot]: expected})) {
  if (gitBlob(readFileSync(new URL(path, root))) !== sha) {
    throw new Error('Pronunciation baseline mismatch: ' + path + '. Reconcile and test explicitly before repinning.');
  }
}
for (const path of ['ios/App/App/bible/pronunciation.json', 'ios/Watch/KJBWatch/bible/pronunciation.json']) {
  const bytes = readFileSync(new URL(path, root));
  if (createHash('sha256').update(bytes).digest('hex') !== bundleSha256 || JSON.parse(bytes).revision !== revision) {
    throw new Error('Canonical pronunciation bundle mismatch: ' + path);
  }
}
console.log('Verified canonical pronunciation source, both native bundles and the unchanged p10 backup.');
