// Listener selected original spellings after comparing the British calve
// sound with Wiktionary. Suppress legacy p10 short-A and suffix overrides,
// without editing the historical p10 dictionary or printed Bible.
const FAMILY = new Set(['calf', 'calves', 'calve', 'calved', 'calveth']);
export const isOriginalCalveWord = (word: string) => FAMILY.has(word.toLowerCase());
// Only contexts whose active input changes need replacement clips later.
// Calve and calved were already spoken as printed.
export const CALVE_ORIGINAL_REVISION = 'p21';
export const needsCalveOriginalRecording = (text: string) => /\b(?:calf|calves|calveth)\b/i.test(text);
