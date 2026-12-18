// Contextual overlay on the unchanged p10 pronunciation tables.
// Wiktionary, English "live", adjective /laɪv/ versus verb /lɪv/:
// https://en.wiktionary.org/wiki/live#English
// PCE adjective contexts: Exodus 21:35, Leviticus 16:20–21, Isaiah 6:6.
// Listener approved the continuous speech-only respelling lighve in Edge Ryan.
export const LIVE_ADJECTIVE_SPOKEN = 'lighve';
export const LIVE_ADJECTIVE_IPA = 'laɪv';
export const LIVE_ADJECTIVE_REVISION = 'p20';
export const isLiveAdjectiveNext = (next: string) => /^(?:coals?|ox|goat)$/i.test(next);
export const needsLiveAdjectiveRepair = (text: string) => /\blive\s+(?:coals?|ox|goat)\b/i.test(text);
