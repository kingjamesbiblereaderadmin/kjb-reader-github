// App-authored whole-word English readings for the names reported by the
// listener. These are not dictionary quotations or claims of listening approval.
// Existing Wiktionary pins still take priority when an entry is already sourced.
export const SPOKEN_NAME_CORRECTIONS = {
  abram: { ipa: 'ˈeɪbrəm', soundsLike: 'AY-brum' },
  nahor: { ipa: 'ˈneɪhɔː', soundsLike: 'NAY-hor' },
  sarai: { ipa: 'ˈseəraɪ', soundsLike: 'SAIR-eye' },
  milcah: { ipa: 'ˈmɪlkə', soundsLike: 'MIL-kuh' },
  haran: { ipa: 'ˈheərən', soundsLike: 'HAIR-un' },
  iscah: { ipa: 'ˈɪskə', soundsLike: 'IS-kuh' },
  terah: { ipa: 'ˈtɪərə', soundsLike: 'TEER-uh' },
  lot: { ipa: 'lɒt', soundsLike: 'LOT' },
  enos: { ipa: 'ˈiːnəs', soundsLike: 'EE-nus' },
  methuselah: { ipa: 'məˈθjuːzələ', soundsLike: 'muh-THYOO-zuh-luh' },
  selah: { ipa: 'ˈsiːlə', soundsLike: 'SEE-luh' },
  benaiah: { ipa: 'bəˈneɪə', soundsLike: 'buh-NAY-uh' },
};
export const SPOKEN_NAME_IPA = Object.fromEntries(
  Object.entries(SPOKEN_NAME_CORRECTIONS).map(([word, entry]) => [word, entry.ipa]),
);
export const WHOLE_WORD_REVISION = 'p6';
const CORRECTED_NAME = new RegExp(`\\b(?:${Object.keys(SPOKEN_NAME_CORRECTIONS).join('|')})\\b`, 'i');
// Input is normalized source text, not a respelling. Include common nouns and
// plural possessives too; an apostrophe must never create a standalone S.
export const needsWholeWordRepair = (text) => CORRECTED_NAME.test(text)
  || /\b[A-Za-z]+(?:-[A-Za-z]+)*(?:'s\b|s'(?=\W|$))/i.test(text);