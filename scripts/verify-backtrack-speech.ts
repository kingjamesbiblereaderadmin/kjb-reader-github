// The owner restored p10; the later approval verifications remain in the pre-p10 backup.
import { nativePronunciationTables } from '../base44/shared/nativePronunciation.ts';
import assert from 'node:assert/strict';

const snapshot = JSON.parse(await Deno.readTextFile('reports/pronunciation-audit/audio-pronunciation-snapshot-45b6ebea.json'));
assert.deepEqual(nativePronunciationTables(), snapshot);
for (const path of ['ios/Watch/KJBWatch/bible/pronunciation.json', 'ios/App/App/bible/pronunciation.json']) {
  assert.deepEqual(JSON.parse(await Deno.readTextFile(path)), snapshot);
}
await Deno.mkdir('audit-output', {recursive: true});
await Deno.writeTextFile('audit-output/backtrack-speech.json', JSON.stringify({revision: snapshot.revision, ipa: Object.keys(snapshot.ipa).length, exactSnapshot: true, scope: 'p10 source and native data equality; no listening certification'}, null, 2));
console.log('p10 source and native table equality verified');
