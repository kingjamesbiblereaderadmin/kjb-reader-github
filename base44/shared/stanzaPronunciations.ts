// Adapted from Wiktionary contributors, CC BY-SA 4.0.
// English entries checked 2026-12-08; three Hebrew entries checked 2026-12-09.
// https://creativecommons.org/licenses/by-sa/4.0/
// ipa preserves the cited transcription and is null where the cited entry has none.
// hebrew cites the Modern Israeli letter-name noun beside the English entry.
// spokenIpa is the phone string actually sent, and it always reads the PRINTED
// English name, never a Hebrew word that would sound like a different name:
// CHETH is said "keth" and TETH "teth", keeping the -th the KJB prints even
// though the Hebrew source ends in /t/. So spokenIpa is an app-authored English
// reading where the entry gives no English IPA; it is not a dictionary quotation.
// KJB printed spelling is unchanged.
export const STANZA_PRONUNCIATIONS = {
  aleph: { spoken: 'ah-lef', ipa: 'ˈɑˌlɛf', entry: 'aleph', revision: 93668318 },
  beth: { spoken: 'beth', ipa: 'bɛθ', entry: 'beth', revision: 93667308 },
  gimel: { spoken: 'gih-muhl', ipa: 'ˈɡɪ.məl', entry: 'gimel', revision: 96015302 },
  daleth: { spoken: 'dah-leth', ipa: 'ˈdɑː.lɪð', spokenIpa: 'ˈdɑː.lɛθ', entry: 'dalet', revision: 89283694, recordingRevision: 'h45' },
  he: { spoken: 'hay', ipa: 'heɪ', entry: 'he', revision: 96158387 },
  vau: { spoken: 'vahv', ipa: 'vɑːv', entry: 'vav', revision: 95498594 },
  zain: { spoken: 'zah-yin', ipa: 'ˈzɑːjɪn', entry: 'zayin', revision: 90345899 },
  cheth: { spoken: 'keth', ipa: null, spokenIpa: 'kɛθ', entry: 'cheth', revision: 95985759, hebrew: { ipa: 'χet', entry: 'חי״ת', revision: 95499955, variety: 'Modern Israeli' }, recordingRevision: 'h45' },
  teth: { spoken: 'teth', ipa: null, spokenIpa: 'tɛθ', entry: 'teth', revision: 93461236, hebrew: { ipa: 'tet', entry: 'טי״ת', revision: 95499962, variety: 'Modern Israeli' }, recordingRevision: 'h45' },
  jod: { spoken: 'yode', ipa: 'jəʊd', entry: 'yodh', revision: 92420393 },
  caph: { spoken: 'kahf', ipa: 'kɑːf', entry: 'kaph', revision: 95812010 },
  lamed: { spoken: 'lah-med', ipa: 'ˈlɑːmɛd', entry: 'lamed', revision: 95499532 },
  mem: { spoken: 'mem', ipa: 'mɛm', entry: 'mem', revision: 95842762 },
  nun: { spoken: 'noon', ipa: 'nuːn', entry: 'nun', revision: 95828861 },
  samech: { spoken: 'sah-meck', ipa: null, spokenIpa: 'ˈsɑː.mɛk', entry: 'samech', revision: 85577774, hebrew: { ipa: 'ˈsa.meχ', entry: 'סמ״ך', revision: 95499552, variety: 'Modern Israeli' }, recordingRevision: 'h45' },
  ain: { spoken: 'eye-in', ipa: 'ˈaɪ.ɪn', entry: 'ayin', revision: 93678587 },
  pe: { spoken: 'pay', ipa: 'peɪ', entry: 'pe', revision: 96018081 },
  tzaddi: { spoken: 'tsah-dee', ipa: 'ˈtsɑːdi', entry: 'tsade', revision: 95497996 },
  koph: { spoken: 'cough', ipa: 'kɒf', entry: 'qoph', revision: 92944372 },
  resh: { spoken: 'resh', ipa: 'ɹɛʃ', entry: 'resh', revision: 93626012 },
  schin: { spoken: 'shin', ipa: 'ʃɪn', entry: 'shin', revision: 95613500 },
  tau: { spoken: 'taw', ipa: 'tɔː', entry: 'tau', revision: 96167191 },
};