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
  abednego: { ipa: 'əˈbednɪˌɡəʊ', entry: 'Abednego', revision: 95939163 },
  baal: { ipa: 'ˈbɑːl', entry: 'Baal', revision: 95940679 },
  // The Authorised Version prints the plural ("the Chaldeans"), and the entry
  // gives one reading for both forms: /kælˈdi.ən/, first printed, with the
  // stress on "dee". The app's respelling was being converted to a schwa on the
  // first syllable ("kul-DEE-unz"), which is what a listener heard as the word
  // being spelled out.
  chaldean: { ipa: 'kælˈdi.ən', entry: 'Chaldean', revision: 93813782 },
  chaldeans: { ipa: 'kælˈdi.ənz', entry: 'Chaldean', revision: 93813782 },
  // Chesed is one word in Hebrew whether it names the man (Genesis 22:22) or the
  // attribute, so one reading covers both. The entry prints /ˈxɛsɛd/ with the
  // chet and /ˈhɛsɛd/ beside it as the English form. The chet is not a phoneme
  // of English and this is an English voice, so the English transcription is the
  // one used: "HESS-ed". It was the only /x/ in the whole library, which is a
  // sound the voice has no English model for. The app used to say "KEE-sid",
  // which is not the word at all.
  chesed: { ipa: 'ˈhɛsɛd', entry: 'chesed', revision: 89640094 },
  doth: { ipa: 'dʌθ', entry: 'doth', revision: 95709255 },
  ephod: { ipa: 'ˈiːfɒd', entry: 'ephod', revision: 91820452 },
  // "Hough" is the dictionary's own word (to hamstring a horse), so its reading
  // is the verse's reading. The app had none, and the engine was reading the
  // letters of Joshua 11:6 as "how". The past form is the entry with its -ed
  // ending, as the dictionary forms it.
  hough: { ipa: 'hɒk', entry: 'hough', revision: 95844570 },
  houghed: { ipa: 'hɒkt', entry: 'hough', revision: 95844570 },
  // The place the Authorised Version prints as "Hai" (Genesis 12:8) is the same
  // letters the dictionary transcribes /haɪ/, and the app was saying "HAY-eye".
  hai: { ipa: 'haɪ', entry: 'hai', revision: 96027199 },
  hallowed: { ipa: 'ˈhæləʊd', entry: 'hallowed', revision: 96178203 },
  jubile: { ipa: 'ˈdʒuːbɪliː', entry: 'jubile', revision: 95938883 },
  lasciviousness: { ipa: 'ləˈsɪvɪ.əsnəs', entry: 'lasciviousness', revision: 95938751 },
  maketh: { ipa: 'ˈmeɪkɪθ', entry: 'maketh', revision: 95938547 },
  omer: { ipa: 'ˈəʊmə', entry: 'omer', revision: 93711535 },
  pharaoh: { ipa: 'ˈfɛːrəʊ', entry: 'Pharaoh', revision: 95937885 },
  // The RP transcription, /ˈfɪlɪstaɪn/, is the one this voice is built for; the
  // plural follows it with the ordinary /z/ (speechText.ts), so "Philistines" is
  // "ˈfɪlɪstaɪnz" and never the letters.
  philistine: { ipa: 'ˈfɪlɪstaɪn', entry: 'Philistine', revision: 95937703 },
  phoebe: { ipa: 'ˈfiːbi', entry: 'Phoebe', revision: 92166781 },
  saith: { ipa: 'sɛθ', entry: 'saith', revision: 95976826 },
  selah: { ipa: 'ˈsiːlə', entry: 'selah', revision: 95939203 },
  shew: { ipa: 'ʃəʊ', entry: 'shew', revision: 95937411 },
  shewn: { ipa: 'ʃəʊn', entry: 'shewn', revision: 89389007 },
  shibboleth: { ipa: 'ˈʃɪbəlɛθ', entry: 'shibboleth', revision: 95963871 },
  sinai: { ipa: 'ˈsaɪˌnaɪ', entry: 'Sinai', revision: 93795786 },
  sojourn: { ipa: 'ˈsɒdʒən', entry: 'sojourn', revision: 95937923 },
  sojourner: { ipa: 'ˈsɒdʒənə', entry: 'sojourner', revision: 92156908 },
  // The Authorised spelling of Syriac (Daniel 2:4): "SIR-ee-ak". The respelling
  // was converted to "sɜːiək", which lost the short i and the final æ.
  syriack: { ipa: 'ˈsɪriˌæk', entry: 'Syriac', revision: 92965488 },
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