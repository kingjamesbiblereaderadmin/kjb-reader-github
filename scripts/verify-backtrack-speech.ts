// Verify emitted speech markup and native data, without network, credits or playback claims.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { nativePronunciationTables } from '../base44/shared/nativePronunciation.ts';
import { speechText, IPA_NAMES } from '../base44/shared/speechText.ts';
import { buildSsml } from '../base44/shared/speechSsml.ts';
import { verifyContextualTextApprovals } from './verify-contextual-text-approvals.ts';

const read = (path: string) => readFileSync(new URL('../' + path, import.meta.url));
const backup = read('reports/pronunciation-audit/audio-pronunciation-snapshot-45b6ebea.json');
assert.equal(createHash('sha1').update('blob ' + backup.length + '\0').update(backup).digest('hex'), '7a6acbe69f4c4fc04f5488a3ce729c7c80ee6a78');
const active = nativePronunciationTables();
const generated = Buffer.from(JSON.stringify(active) + '\n');
for (const path of ['ios/Watch/KJBWatch/bible/pronunciation.json', 'ios/App/App/bible/pronunciation.json']) {
  assert.deepEqual(read(path), generated, path);
}
const report = JSON.parse(read('reports/pronunciation-audit/contextual-listener-approvals.json').toString());
const approved = report.entries.filter((row: {status: string}) => row.status === 'listener-approved');
assert.equal(approved.length, report.approved_sample_count);
const escape = (s: string) => s.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&');
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/'/g, '&apos;');
for (const {word, text, ipa, method, reference, occurrence} of approved) {
  const printed: string = text || word;
  const plain = speechText(printed).text;
  const tokens = [...plain.matchAll(/[A-Za-z]+(?:[-'][A-Za-z]+)*(?:(?<=[sS])'(?=\W|$))?/g)];
  const hits = tokens.filter(m => m[0].toLowerCase() === word.toLowerCase());
  const label = [word, reference, occurrence].filter(Boolean).join(' ');
  assert.ok(hits.length > 0, label + ': printed word missing in synthesis text');
  const markup = buildSsml(plain, report.voice, IPA_NAMES);
  const tags = [...markup.matchAll(new RegExp('<phoneme alphabet="ipa" ph="([^"]+)">(' + escape(xml(word)) + ')</phoneme>', 'gi'))];
  if (method === 'ssml-ipa') {
    if (occurrence != null) {
      assert.ok(occurrence >= 1 && occurrence <= hits.length, label);
      assert.equal(tags.length, hits.length, label);
      assert.equal(tags[occurrence - 1][1], xml(ipa), label);
    } else {
      assert.ok(tags.some(tag => tag[1] === xml(ipa)), label + ': approved IPA not emitted');
    }
  } else {
    assert.equal(method, 'original-spelling', label);
    assert.equal(tags.length, 0, label + ': unexpected IPA');
  }
}
const contextualText = verifyContextualTextApprovals();
console.log('Accursed/Accusation full verse approvals: ' + JSON.stringify(contextualText));
mkdirSync('audit-output', {recursive: true});
writeFileSync('audit-output/backtrack-speech.json', JSON.stringify({
  revision: active.revision, ipa: Object.keys(active.ipa).length, approvedSamples: approved.length,
  contextualText, preservedP10: true, exactNativeBundleCopies: true, scope: 'Committed listener samples rendered as SSML; no listening or device playback certification',
}, null, 2) + '\n');
console.log(`${active.revision}: ${approved.length} approved SSML samples, pinned p10 backup and exact native bundle copies verified.`);
