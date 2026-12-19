import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const audit = read(process.argv[2] ?? 'reports/pronunciation-audit/genesis-29-30-narration-approval-2026-12-19.json');
const book = read(audit.source);
let checked = 0, cues = 0, continued = 0;
for (const { chapter, verses } of audit.chapters) {
  const source = book[chapter - 1];
  assert.equal(verses.length, source.length);
  let previous;
  for (const [i, { n, spans }] of verses.entries()) {
    const { t, n: number } = source[i];
    const ref = chapter + ':' + n;
    assert.equal(n, number, ref);
    assert.equal(spans[0][0], 0, ref);
    if (spans[0][1] !== 'Narrator') {
      assert.equal(spans[0][1], previous, ref + ' unexpected continuation');
      continued++;
    }
    for (const [j, [start, speaker]] of spans.entries()) {
      const end = spans[j+1]?.[0] ?? t.length;
      assert.ok(audit.voices[speaker] && start < end && end <= t.length, ref);
      const part = t.slice(start, end);
      if (speaker === 'Narrator') {
        assert.doesNotMatch(part, /\b(?:I|my|me|thou|thee|thy|we|our|ye)\b/i, ref + ' check direct speech');
        if (/\bsaid\b/.test(part)) {
          assert.match(part, /\bsaid(?: (?:unto|to) \w+)?, $/, ref);
          const named = part.match(/\b(Jacob|Rachel|Leah|Laban) said\b/);
          if (named) assert.equal(spans[j+1]?.[1], named[1], ref);
        }
      } else {
        assert.doesNotMatch(part, /\b(?:said|told|she called|called she|was his name called|he abode|he lay with her)\b/, ref + ' check return to narration');
        if (start) {
          assert.match(t.slice(0,start), /\bsaid(?: (?:unto|to) \w+)?, $/, ref);
          cues++;
        }
      }
      previous = speaker;
    }
    checked++;
  }
}
console.log({checked, cues, continued});
