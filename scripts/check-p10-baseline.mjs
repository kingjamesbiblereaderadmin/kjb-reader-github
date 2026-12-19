// A build must not silently pick up a different pronunciation source.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const gitBlob = bytes => createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
const files = {
  "base44/shared/verseTone.ts": "b3369e48b80654a36ab7374055e721e85718767f",
  "base44/shared/approvedContextSsml.ts": "698d4727170b023fac16b76f32971e790912c063",
  "base44/shared/calveFamilyOriginal.ts": "0347c9ad1993643199586ae456e7792581c2b091",
  "base44/shared/bibleNameReadings.ts": "62152e2ddf12b3fc6260b6764eca17938075e649",
  "base44/shared/bibleNameReadingsRest.ts": "82107b39c0949855454afd2fd4ab166b702f9c2f",
  "base44/shared/bibleNameReadingsRest2.ts": "6008c0865bcc8a53c15902ffff68cdcb18ecc11e",
  "base44/shared/bibleNameReadingsRest3.ts": "8e293cd5d5f04066af628b680ecc9547ef908bea",
  "base44/shared/commonNameReadings.ts": "2ee3ead91500d80b70fabf9fa6ada6a55389d1b8",
  "base44/shared/edSyllableIpa.ts": "f9ae1363778028dcddb98cf8319649a29b3a5c1d",
  "base44/shared/heteronyms.ts": "6f0b857401084f72927a2cf712c04f5d0dd933b5",
  "base44/shared/liveAdjectiveRepair.ts": "f4b8d4b342fc0f9d7dad30c259b5240212af348c",
  "base44/shared/joinedWordReadings.ts": "1dd0b753b70311b1b807135d3d67d5e1306ebba5",
  "base44/shared/mobyIpa.ts": "1940dee893ebc1654f6ebea38b579adda400fbfc",
  "base44/shared/mobyIpaNames.ts": "1e864f2da3c11ab12dd62d3c288c8b8c9655f48a",
  "base44/shared/nativePronunciation.ts": "0cea9a615c874957fd305e498789fe7bbbe60771",
  "base44/shared/normalizeSpeechText.ts": "28dbda77373ea58edcd05fb06cc686c692564ae8",
  "base44/shared/pinTargets.ts": "e9a03c8d98a1f0194eba893e3a7fce7aced320a0",
  "base44/shared/rareWordReadings.ts": "d7993685bbe3bae6ca3b3b9555c3126f293ac268",
  "base44/shared/respellToIpa.ts": "8758648ff6cf761690fb230ad6af65a967d6fa22",
  "base44/shared/senseReadings.ts": "2240aa3502c98e7a43c2f9b32d794ad931d78026",
  "base44/shared/senseRecordingRevision.ts": "6e27413408b192fd2beca64f99945bccc16f749f",
  "base44/shared/shortAIpa.ts": "ce2fe66904f82a6edb620f53c524768fbd06497c",
  "base44/shared/speechInputRevision.ts": "0098e51fdc4848503b58e857bec3caea5c3cff6b",
  "base44/shared/speechPossessives.ts": "12e3aac96a2d3a25b6acf9efc06fb3a7cd520fa3",
  "base44/shared/speechReadingFixes.ts": "aa87362ea04b5eaa6d5dbd74373abbf0c3bfe15a",
  "base44/shared/speechSenseRepairs.ts": "f0a713981e191cfb5ca98f8813d51bbc407e2f4c",
  "base44/shared/speechSsml.ts": "b92f853921bb4a3be88102a57d18f6c6051fe5d3",
  "base44/shared/speechText.ts": "fe8b25db5f6a25f7c99b9fc32ad4bb6ff4327e02",
  "base44/shared/spokenNameCorrections.ts": "2c4f35327d8d613dd546fad1182957df24978364",
  "base44/shared/stanzaPronunciations.ts": "417e86bf13daa6c05cb09d4ad0fcb803850e01a5",
  "base44/shared/verbEndings.ts": "f780757da5eebb5cf5b44c297c9b77663cdfa291",
  "base44/shared/verbStemRepairs.ts": "5d0b1e85b07e6fbce93a3599e0c6094e68316fd2",
  "base44/shared/wiktionaryArchaic.ts": "4e1db31fdf2aafe6b1475bd62ce0f928895f46cc",
  "base44/shared/wiktionaryGreekNames.ts": "3381dab884d7eaa0103661d96d9ec38895de06c5",
  "base44/shared/wiktionaryIpa.ts": "84de75eae61b6b16907dbcfbf5127e3fe3b4b641",
  "base44/shared/wiktionaryReviewedNames.ts": "8b0495dec17db7ef9611ea4d03b29f838b69b432"
};
const snapshot = 'reports/pronunciation-audit/audio-pronunciation-snapshot-45b6ebea.json';
const expected = '7a6acbe69f4c4fc04f5488a3ce729c7c80ee6a78';
for (const [path, sha] of Object.entries({...files, [snapshot]: expected,
  'ios/App/App/bible/pronunciation.json': expected,
  'ios/Watch/KJBWatch/bible/pronunciation.json': expected})) {
  if (gitBlob(readFileSync(new URL(path, root))) !== sha) {
    throw new Error('Active p10 baseline mismatch: ' + path + '. Review the pronunciation change explicitly before updating the build baseline.');
  }
}
console.log('Verified active pronunciation source and preserved p10 snapshot hashes for this build.');
