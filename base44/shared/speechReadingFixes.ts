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
// "lasciviousness" (RP /ləˈsɪvɪ.əsnəs/) and it is read from there
// (wiktionaryIpa.ts); it has none for these three, so their readings are the
// app's own, written as phonemes.
export const SPEECH_READING_FIXES: Record<string, { ipa: string; soundsLike: string }> = {
  grapegatherers: { ipa: 'ˈɡreɪpˌɡæðərəz', soundsLike: 'GRAYP-gath-uh-rerz' },
  zarephath: { ipa: 'ˈzærəfæθ', soundsLike: 'ZAIR-uh-fath' },
  philistines: { ipa: 'fɪˈlɪstɪnz', soundsLike: 'fih-LISS-tinz' },
};

export const SPEECH_READING_FIX_IPA: Record<string, string> = Object.fromEntries(
  Object.entries(SPEECH_READING_FIXES).map(([word, entry]) => [word, entry.ipa]),
);

// Every word whose reading was added or corrected after the library was voiced.
// The dictionary entry for "lasciviousness" is read from wiktionaryIpa.ts, but
// it arrived late too, so its verses need the same fresh take.
export const READING_REVOICE_WORDS = [...Object.keys(SPEECH_READING_FIXES), 'lasciviousness'];

export const READING_FIXED_REVISION = 'p15';