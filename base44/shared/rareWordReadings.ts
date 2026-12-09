// The Authorised Version's odd spellings: the handful of words left after the
// dictionaries (wiktionaryIpa.ts, wiktionaryArchaic.ts, mobyIpa.ts,
// mobyIpaNames.ts) and the app's own name readings (bibleNameReadings.ts) had
// covered every word in the text.
//
// What is in it, and why each one is here: the printed spelling misleads the
// voice, so the word would be said from its letters.
//   hough       "hough" is an alternative form of hock - Wiktionary gives UK
//               /hɒk/ and US /hɑk/, both homophones of hock, so "hock". "How"
//               is not a current reading: Wiktionary's etymology notes /haʊ/
//               is what the word would have become by regular sound change,
//               but that was replaced by /hɒk/ from the old hamstring compound.
//               The obsolete /hʌf/ is where a "huffed" reading comes from; it is
//               not the standard one. (Joshua 11:6 prints it bare; the three
//               "houghed" verses are the same word as its past tense.)
//   houghed     the same word as its past tense, "hocked".
//
// The reading is spelled as the ordinary word it sounds like (hock, hocked)
// rather than a made-up "hok", so the voice cannot guess a long vowel and say
// "hoke".
//   withs       withes, the cords of Samson's binding - "withz"
//   pourtrayed  the old spelling of portrayed - "por-TRAYD"
//   ospray      the osprey - "OSS-pray"
//   gier        the gier eagle - "JY-er"
//   tekel       Daniel 5, "mene mene tekel upharsin" - "TEE-kel"
//   sabachthani the cry from the cross - "suh-BAK-thah-ny"
//   eleloheisrael  El-elohe-Israel, the altar Jacob named - said whole
//   meribahkadesh  Meribah-kadesh, the joined place name
//   cumi        "talitha cumi" - "KOO-mee"
//   broided     the old spelling of braided - "BROY-did"
//   sodering    the old spelling of soldering - "SOD-er-ing"
//   putrifying  the old spelling of putrefying - "PYOO-trih-fy-ing"
//   laidst      the pronoun ending on a one-syllable past - "laydst"
//
// What is deliberately NOT in it: the plurals and -ings forms built from a
// word the voice already knows (groanings, revilings, threatenings,
// disputings, scourgings), which it says correctly as they are written; the
// compounds of two ordinary words (womenservants, sheepshearers,
// clovenfooted, snuffdishes, dwellingplace), for the same reason; and the
// Hebrew stanza names (jod, tzaddi, schin), which stanzaPronunciations.ts
// already gives, with their Wiktionary entries.
//
// These have no dictionary entry to cite - they are the app's own readings,
// like the respellings already in speechText.ts (PRONOUNCE). Capitals mark the
// stressed syllable for whoever edits this file; the engine is sent the word
// in lower case, because capitals make a neural voice spell a word out.
export const RARE_WORD_READINGS: Record<string, string> = {
  hough: 'hock',
  houghed: 'hocked',
  withs: 'withz',
  pourtrayed: 'por-TRAYD',
  ospray: 'OSS-pray',
  gier: 'JY-er',
  // Daniel 9:27, "the overspreading of abominations". Wiktionary has the plain
  // "overspread" (/ˌəʊvəˈspred/) but not the -ing form the verse prints, so the
  // voice read it from its letters; this carries that same stress onto it.
  overspreading: 'oh-vuh-SPRED-ing',
  tekel: 'TEE-kel',
  sabachthani: 'suh-BAK-thah-ny',
  eleloheisrael: 'el-el-oh-hay-IZ-ray-el',
  meribahkadesh: 'mer-ih-bah-KAY-desh',
  cumi: 'KOO-mee',
  broided: 'BROY-did',
  sodering: 'SOD-er-ing',
  putrifying: 'PYOO-trih-fy-ing',
  laidst: 'laydst',
};