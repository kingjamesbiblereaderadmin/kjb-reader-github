// The -eth helper must not rewrite place names, people or ordinal numbers.
const NON_VERBS = /^(?:aijeleth|alameth|alemeth|azmaveth|chinnereth|dabbasheth|elisabeth|gennesareth|hammoleketh|hareth|harosheth|haraseth|hareseth|hazarmaveth|japheth|jerubbesheth|jetheth|mephibosheth|meshullemeth|mispereth|nazareth|peleth|beseth|pochereth|remeth|shallecheth|shibboleth|sibboleth|sophereth|tanhumeth|tebeth|topheth|zereth|zoheleth|zoheth|bosheth|ishbosheth|twentieth|thirtieth|fortieth|fiftieth|sixtieth|seventieth|eightieth|ninetieth)$/i;
export function splitVerbEndings(text, silentE, hasIpa) {
  return text.replace(/\b(\w{3,})eth\b/g, (word, stem) => {
    if (NON_VERBS.test(word) || hasIpa(word)) return word;
    return silentE[word.toLowerCase()] || `${stem}-eth`;
  });
}

// Second-person singular verbs in -est ("thou seest") are two syllables, but a
// neural voice reads the written form as one ("seest" like "ceased"). Only the
// listed KJV verb forms are split: most English words ending in -est are not
// these verbs (guest, priest, honest, forest, greatest), and breaking those
// would wreck them. Each value is the stem as it is spoken: a doubled final
// consonant comes off ("sittest" → "sit-est") and a long e is spelled out
// ("seest" → "see-est").
const EST_VERBS: Record<string, string> = {
  'seest': 'see-est', 'doest': 'do-est', 'goest': 'go-est', 'knowest': 'know-est',
  'sittest': 'sit-est', 'bearest': 'bear-est', 'standest': 'stand-est', 'dwellest': 'dwell-est',
  'comest': 'com-est', 'givest': 'giv-est', 'takest': 'tak-est', 'makest': 'mak-est',
  'speakest': 'speak-est', 'hearest': 'hear-est', 'thinkest': 'think-est', 'believest': 'believ-est',
  'lovest': 'lov-est', 'hatest': 'hat-est', 'keepest': 'keep-est', 'servest': 'serv-est',
  'walkest': 'walk-est', 'livest': 'liv-est', 'diest': 'di-est', 'sayest': 'say-est',
  'prayest': 'pray-est', 'layest': 'lay-est', 'teachest': 'teach-est', 'searchest': 'search-est',
  'receivest': 'receiv-est', 'bringest': 'bring-est', 'sendest': 'send-est', 'callest': 'call-est',
  'askest': 'ask-est', 'fearest': 'fear-est', 'workest': 'work-est', 'buildest': 'build-est',
  'turnest': 'turn-est', 'castest': 'cast-est', 'eatest': 'eat-est', 'drinkest': 'drink-est',
  'forgettest': 'forget-est', 'rememberest': 'remember-est', 'waitest': 'wait-est', 'hopest': 'hop-est',
  'trustest': 'trust-est', 'praisest': 'prais-est', 'worshippest': 'worship-est', 'offerest': 'offer-est',
  'reapest': 'reap-est', 'sowest': 'sow-est', 'leadest': 'lead-est', 'rulest': 'rul-est',
  'judgest': 'judg-est', 'killest': 'kill-est', 'savest': 'sav-est', 'healest': 'heal-est',
  'openest': 'open-est', 'shuttest': 'shut-est', 'hidest': 'hid-est', 'abidest': 'abide-est',
  'sojournest': 'sojourn-est', 'perceivest': 'perceiv-est', 'understandest': 'understand-est',
  'beholdest': 'behold-est', 'weepest': 'weep-est', 'rejoicest': 'rejoic-est', 'wouldest': 'would-est',
  'couldest': 'could-est', 'shouldest': 'should-est', 'mayest': 'may-est', 'mightest': 'might-est',
};

// Every word in the Bible that really does end in -est in modern English:
// superlatives (greatest, holiest) and nouns and adjectives that only look like
// these verbs (guest, priest, forest, rest). They are read as written. The list
// is exactly the Bible's own set, taken from a 370,105-word English list, so a
// verb form can never be mistaken for one of them. Archaic verbs that happen to
// appear in that word list (carest, diddest, leftest) are deliberately left out:
// they are two syllables and are split below.
const MODERN_EST = new Set(`barest basest best chest chiefest choicest closest detest dishonest
  earnest eldest faintest fairest fastest fattest fewest finest forest goodliest greatest guest
  harvest highest holiest honest hottest interest lest lightest lowest manifest meanest mightiest
  modest nest pest poorest priest protest request rest smallest stillest straitest strongest
  tempest test trimmest vest vilest west wrest youngest`.split(/\s+/));

// One -est verb as it is spoken: the stem, then its own final syllable. A
// doubled final consonant comes off ("abhorrest" → "abhor-est"), and a stem
// written with i takes y ("criest" → "cry-est").
function splitOneEst(word: string) {
  if (MODERN_EST.has(word.toLowerCase())) return word;
  const stem = word.slice(0, -3);
  if (stem.length < 3) return word;
  const short = stem.replace(/([bcdfghjklmnpqrstvwxz])\1$/i, '$1');
  const fixed = /i$/i.test(short) ? `${short.slice(0, -1)}y` : short;
  return `${fixed}-est`;
}

export function splitEstVerbs(text, hasIpa) {
  return text.replace(/\b([A-Za-z]{2,}est)\b/g, (word) => {
    if (hasIpa(word)) return word;
    return EST_VERBS[word.toLowerCase()] || splitOneEst(word);
  });
}

// The same verbs with the pronoun's -st added after the past tense: "calledst",
// "humbledst", "saidst", "didst". A neural voice runs the whole cluster
// together, so the stem keeps its own ending and the -st follows it.
export function splitPastSt(text, hasIpa) {
  return text.replace(/\b([A-Za-z]{3,}dst)\b/g, (word) => {
    if (hasIpa(word)) return word;
    if (!/edst$/i.test(word)) return `${word.slice(0, -2)}-st`;
    const stem = word.slice(0, -4).replace(/([bcdfghjklmnpqrstvwxz])\1$/i, '$1');
    return `${stem}-edst`;
  });
}