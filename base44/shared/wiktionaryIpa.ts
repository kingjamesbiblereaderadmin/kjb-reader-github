// Pronunciations taken from Wiktionary, the app's only dictionary source.
//
// Each entry records the page it was read from and the revision it was read at,
// so the value can be inspected later even after the page changes. Where an
// entry prints more than one British (RP) or UK transcription, the first one
// printed is used, without exception, so the choice is a rule and not a
// preference.
//
// Two characters are rewritten for the speech engine only: the tie bar (U+0361)
// is dropped and ɹ is written r. Nothing else is altered.
//
// Coverage is the honest limit, not a shortcut: most King James names have no
// English pronunciation on Wiktionary at all. Enos has no pronunciation
// section, and Methuselah is marked {{rfp|en}} (request for pronunciation), so
// both are still respelled by hand in speechText.ts. This file holds only what
// the dictionary actually gives.
export type WiktionaryIpa = { ipa: string; entry: string; revision: number };

export const WIKTIONARY_IPA: Record<string, WiktionaryIpa> = {
  baal: { ipa: 'ˈbɑːl', entry: 'Baal', revision: 95940679 },
  doth: { ipa: 'dʌθ', entry: 'doth', revision: 95709255 },
  ephod: { ipa: 'ˈiːfɒd', entry: 'ephod', revision: 91820452 },
  hallowed: { ipa: 'ˈhæləʊd', entry: 'hallowed', revision: 96178203 },
  jubile: { ipa: 'ˈdʒuːbɪliː', entry: 'jubile', revision: 95938883 },
  lasciviousness: { ipa: 'ləˈsɪvɪ.əsnəs', entry: 'lasciviousness', revision: 95938751 },
  maketh: { ipa: 'ˈmeɪkɪθ', entry: 'maketh', revision: 95938547 },
  omer: { ipa: 'ˈəʊmə', entry: 'omer', revision: 93711535 },
  pharaoh: { ipa: 'ˈfɛːrəʊ', entry: 'Pharaoh', revision: 95937885 },
  phoebe: { ipa: 'ˈfiːbi', entry: 'Phoebe', revision: 92166781 },
  saith: { ipa: 'sɛθ', entry: 'saith', revision: 95976826 },
  selah: { ipa: 'ˈsiːlə', entry: 'selah', revision: 95939203 },
  shew: { ipa: 'ʃəʊ', entry: 'shew', revision: 95937411 },
  shewn: { ipa: 'ʃəʊn', entry: 'shewn', revision: 89389007 },
  shibboleth: { ipa: 'ˈʃɪbəlɛθ', entry: 'shibboleth', revision: 95963871 },
  sinai: { ipa: 'ˈsaɪˌnaɪ', entry: 'Sinai', revision: 93795786 },
  sojourn: { ipa: 'ˈsɒdʒən', entry: 'sojourn', revision: 95937923 },
  sojourner: { ipa: 'ˈsɒdʒənə', entry: 'sojourner', revision: 92156908 },
  teraphim: { ipa: 'ˈtɛrəfɪm', entry: 'teraphim', revision: 95939065 },
};

// Entries that exist but carry no English pronunciation. Checked at the
// revision below, so the absence is a recorded fact and not a guess. These
// words therefore keep the app's own respelling in speechText.ts.
//
// Enos: the English entry has a proper-noun section, a translations table and
// anagrams, and no pronunciation section at all (the only one on the page
// belongs to Old Czech). Methuselah: the pronunciation section holds nothing
// but {{rfp|en}}, Wiktionary's own marker for a pronunciation still wanted.
export type WiktionaryAbsence = { entry: string; revision: number; note: string };

export const WIKTIONARY_NO_ENGLISH_PRONUNCIATION: Record<string, WiktionaryAbsence> = {
  enos: {
    entry: 'Enos',
    revision: 96194133,
    note: 'English entry has no pronunciation section (only Old Czech does)',
  },
  methuselah: {
    entry: 'Methuselah',
    revision: 95938488,
    note: 'pronunciation section contains only {{rfp|en}}, a request for pronunciation',
  },
};

// Words with no English pronunciation of their own, kept so the gap is visible
// rather than assumed. Everything else the app corrects is in this position:
// no dictionary entry exists, so the respelling in speechText.ts is the app's
// own and is labelled as such on the Recording Status page.
export const NO_WIKTIONARY_PRONUNCIATION = [
  'enos',
  'methuselah',
  'hezekiah',
  'sennacherib',
  'nebuchadnezzar',
  'melchizedek',
  'zerubbabel',
  'mephibosheth',
  'jehoshaphat',
];