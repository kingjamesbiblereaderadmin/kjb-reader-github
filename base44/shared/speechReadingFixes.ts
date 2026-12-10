// Whole-word readings for words a listener reported as wrong, written directly
// as IPA so nothing converts them a second time.
//
// The respellings already in the tables were right ("grape-gatherers",
// "ZAIR-uh-fath", "fih-LISS-teenz"); it was the respelling-to-IPA step that
// mangled them into "grap-guh-thuhs", "zeh-uh-uh-fuhth" and "fih-LEES-tinz".
// Written here as phonemes, the reading reaches the voice exactly as intended.
//
// This table is spread LAST into IPA_NAMES (speechText.ts), so it beats every
// other source for these words. A verse printing one is voiced again under
// READING_FIXED_REVISION (pinTargets.ts), which the audio index serves above
// the takes recorded with the old reading.
// Only words the dictionary cannot supply. Wiktionary has a pronunciation for
// "lasciviousness" (RP /ləˈsɪvɪ.əsnəs/) and for "Philistine" (RP /ˈfɪlɪstaɪn/),
// and both are read from there (wiktionaryIpa.ts); it has none for these two, so
// their readings are the app's own, written as phonemes.
//
// "grapegatherers" is one word in the Authorised Version, so it is read as one
// word: a single stress mark per half, no second word boundary, and no hyphen
// for the engine to break on ("grape" + "gatherers" came out as two words).
export const SPEECH_READING_FIXES: Record<string, { ipa: string; soundsLike: string }> = {
  grapegatherers: { ipa: 'ˈɡreɪpˌɡæðərəz', soundsLike: 'GRAYP-gath-uh-rerz' },
  zarephath: { ipa: 'ˈzærəfæθ', soundsLike: 'ZAIR-uh-fath' },
  // "tares" (the weeds of the parable) is "tairz", rhyming with airs — the
  // voice read it as "tears", the weeping sense. Not a dictionary entry the
  // engine picks between, so the reading is written in.
  tares: { ipa: 'teəz', soundsLike: 'TAIRZ (rhymes with airs)' },
  // "hereunto" is "heer-un-TOO", not the letters run together the voice made
  // of it. The stress falls on the last syllable, as in "unto".
  hereunto: { ipa: 'ˌhɪərʌnˈtuː', soundsLike: 'heer-un-TOO' },
};

export const SPEECH_READING_FIX_IPA: Record<string, string> = Object.fromEntries(
  Object.entries(SPEECH_READING_FIXES).map(([word, entry]) => [word, entry.ipa]),
);

// Every word whose reading was added or corrected after the library was voiced.
// The dictionary entries for "lasciviousness" and "Philistine" are read from
// wiktionaryIpa.ts, but they arrived late too, so their verses need the same
// fresh take.
export const READING_REVOICE_WORDS = [...Object.keys(SPEECH_READING_FIXES), 'lasciviousness', 'philistines', 'philistine', 'chesed', 'hough', 'houghed', 'hai', 'salah', 'sala'];

export const READING_FIXED_REVISION = 'p15';

// Three names a listener heard being spelled out: "Chaldeans" and "Syriack"
// (Daniel 2:4) came out "cal-DANZ" and "Sir-EAK", and "Abed-nego" came out
// "Abednegar". Their readings now come from Wiktionary (wiktionaryIpa.ts), but
// the takes the app serves were voiced before those entries existed, so a verse
// printing one is voiced again under this key. It is the newest key, so the new
// take is served above every take already filed for those verses.
export const NAME_READING_WORDS = ['chaldean', 'chaldeans', 'syriack', 'abednego'];
export const NAME_READING_REVISION = 'p17';