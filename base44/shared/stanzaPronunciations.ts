// Adapted from Wiktionary contributors, CC BY-SA 4.0.
// English entries checked 2026-12-08; three Hebrew entries checked 2026-12-09.
// https://creativecommons.org/licenses/by-sa/4.0/
// ipa preserves the cited transcription. Entries without language use English;
// language: 'Hebrew' is explicitly Modern Israeli, not English or Biblical Hebrew.
// The Hebrew noun entries identify the 8th, 9th and 15th letter names, not merely
// consonant sounds or the unrelated samakh verb. KJB printed spelling is unchanged.
// engineIpa is a disclosed en-GB adaptation: Hebrew χ -> k, e -> ɛ, a -> ɑː.
// Ryan's documented phone set lacks χ/x/e/a. This keeps the same narrator and
// one continuous word, but is NOT an exact Hebrew realization or sourced English IPA.
export const STANZA_PRONUNCIATIONS = {
  aleph: { spoken: 'ah-lef', ipa: 'ˈɑˌlɛf', entry: 'aleph', revision: 93668318 },
  beth: { spoken: 'beth', ipa: 'bɛθ', entry: 'beth', revision: 93667308 },
  gimel: { spoken: 'gih-muhl', ipa: 'ˈɡɪ.məl', entry: 'gimel', revision: 96015302 },
  daleth: { spoken: 'dah-lidh', ipa: 'ˈdɑː.lɪð', entry: 'dalet', revision: 89283694 },
  he: { spoken: 'hay', ipa: 'heɪ', entry: 'he', revision: 96158387 },
  vau: { spoken: 'vahv', ipa: 'vɑːv', entry: 'vav', revision: 95498594 },
  zain: { spoken: 'zah-yin', ipa: 'ˈzɑːjɪn', entry: 'zayin', revision: 90345899 },
  cheth: { spoken: 'khet', ipa: 'χet', engineIpa: 'kɛt', language: 'Hebrew', variety: 'Modern Israeli', recordingRevision: 'h45', entry: 'חי״ת', revision: 95499955 },
  teth: { spoken: 'tet', ipa: 'tet', engineIpa: 'tɛt', language: 'Hebrew', variety: 'Modern Israeli', recordingRevision: 'h45', entry: 'טי״ת', revision: 95499962 },
  jod: { spoken: 'yode', ipa: 'jəʊd', entry: 'yodh', revision: 92420393 },
  caph: { spoken: 'kahf', ipa: 'kɑːf', entry: 'kaph', revision: 95812010 },
  lamed: { spoken: 'lah-med', ipa: 'ˈlɑːmɛd', entry: 'lamed', revision: 95499532 },
  mem: { spoken: 'mem', ipa: 'mɛm', entry: 'mem', revision: 95842762 },
  nun: { spoken: 'noon', ipa: 'nuːn', entry: 'nun', revision: 95828861 },
  samech: { spoken: 'samekh', ipa: 'ˈsa.meχ', engineIpa: 'ˈsɑː.mɛk', language: 'Hebrew', variety: 'Modern Israeli', recordingRevision: 'h45', entry: 'סמ״ך', revision: 95499552 },
  ain: { spoken: 'eye-in', ipa: 'ˈaɪ.ɪn', entry: 'ayin', revision: 93678587 },
  pe: { spoken: 'pay', ipa: 'peɪ', entry: 'pe', revision: 96018081 },
  tzaddi: { spoken: 'tsah-dee', ipa: 'ˈtsɑːdi', entry: 'tsade', revision: 95497996 },
  koph: { spoken: 'cough', ipa: 'kɒf', entry: 'qoph', revision: 92944372 },
  resh: { spoken: 'resh', ipa: 'ɹɛʃ', entry: 'resh', revision: 93626012 },
  schin: { spoken: 'shin', ipa: 'ʃɪn', entry: 'shin', revision: 95613500 },
  tau: { spoken: 'taw', ipa: 'tɔː', entry: 'tau', revision: 96167191 },
};