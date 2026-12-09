// The "-ed" words the Authorised Version gives a syllable of their own.
//
// English adds -ed to a verb without another syllable ("blessed" → "blest"),
// but the AV prints these as adjectives — "Blessed be the LORD", "cursed be
// Canaan", "a learned man" — where the ending keeps its own syllable and takes
// the vowel of "id" (/ɪd/), not the vowel of the word "ed" (/ɛd/).
//
// speechText.ts already respells them with a hyphen, which was meant to give
// that syllable. A hyphen alone does not: the engine reads it as two words,
// "bless" + "ed", so a listener hears "BLESS-ed" (the vowel of "bed") instead
// of "BLESS-id". These pins are what actually set the vowel. They are keyed by
// the hyphenated form, because that is the token the spoken text carries by the
// time it reaches the engine.
//
// The readings are the ordinary dictionary ones for the adjectives (Wiktionary
// lists blessed /ˈblɛsɪd/, cursed /ˈkɜːsɪd/, learned /ˈlɜːnɪd/).

export const ED_SYLLABLE_WORDS = [
  'blessed', 'blessedness', 'cursed', 'learned', 'aged', 'crooked', 'beloved', 'hallowed',
  // Found by the sweep, not by memory: "unlearned" never matched the "learned"
  // rule, so it was reaching the engine as printed and coming out "un-learnd".
  'unlearned',
];

// Keyed by the respelled form speechText.ts produces, not the printed spelling.
export const ED_SYLLABLE_IPA: Record<string, string> = {
  'bless-ed': 'ˈblɛsɪd',
  'bless-ed-ness': 'ˈblɛsɪdnɪs',
  'curs-ed': 'ˈkɜːsɪd',
  'learn-ed': 'ˈlɜːnɪd',
  'ay-jed': 'ˈeɪdʒɪd',
  'crook-ed': 'ˈkrʊkɪd',
  'be-lov-ed': 'bɪˈlʌvɪd',
  'hal-low-ed': 'ˈhæləʊɪd',
  // No respelling carries this one, so it is keyed by its printed form.
  unlearned: 'ʌnˈlɜːnɪd',
};

// A verse that prints one of these words was voiced before the vowel was
// pinned, so it is recorded again under this key. Its own revision, so the rest
// of the corrected-name pass is not re-voiced along with it.
export const ED_REVISION = 'p6';

export const ED_SYLLABLE_RE = new RegExp(`\\b(?:${ED_SYLLABLE_WORDS.join('|')})\\b`, 'i');