import { repairVerbStem } from './verbStemRepairs.ts';

// The -eth helper must not rewrite place names, people, ordinal numbers, or
// words with an explicit whole-word speech respelling (doeth → dooeth).
const NON_VERBS = /^(?:doeth|dooeth|aijeleth|alameth|alemeth|azmaveth|chinnereth|dabbasheth|elisabeth|gennesareth|hammoleketh|hareth|harosheth|haraseth|hareseth|hazarmaveth|japheth|jerubbesheth|jetheth|mephibosheth|meshullemeth|mispereth|moresheth|nazareth|peleth|beseth|pochereth|remeth|shallecheth|shibboleth|sibboleth|sophereth|tanhumeth|tebeth|topheth|zareth|zereth|zoheleth|zoheth|bosheth|ishbosheth|teeth|twentieth|thirtieth|fortieth|fiftieth|sixtieth|seventieth|eightieth|ninetieth)$/i;
// The same words as a plain list, so the native apps' pronunciation table can
// carry them without parsing the pattern above.
export const NON_VERB_WORDS = NON_VERBS.source
  .replace(/^\^\(\?:/, '')
  .replace(/\)\$$/, '')
  .split('|');

// The few verbs whose base form really is spelled with a doubled consonant.
// Everywhere else the doubling only keeps the vowel short ("sitteth",
// "putteth", "committeth"), so it comes off before the new syllable is added.
const DOUBLED_BASE = /^(?:add|err)$/i;

// A stem left with a syllabic l ("rattl-", "trickl-", "trembl-") is not
// something the voice can say: the l has no vowel of its own, so the e the
// printed word left out is put back. A single consonant before the l is a
// normal coda ("whirl-eth"), and a doubled l is spelling only ("call-eth"), so
// neither is touched. This is the same fault "trembl-ith" was, found by rule
// instead of listing the words one by one.
const withVowel = (stem: string) => stem.replace(/([^aeiouy]{2})l$/i, '$1le');

export function splitVerbEndings(text, silentE, hasIpa) {
  return text.replace(/\b([A-Za-z]{2,})eth\b/gi, (word, stem) => {
    if (NON_VERBS.test(word) || hasIpa(word)) return word;
    const listed = silentE[word.toLowerCase()];
    if (listed) return listed;
    // A stem left doubled ("sitt-eth", "putt-eth") is not the word: the voice
    // has to read a made-up spelling. Written "sit-eth" it reads the base form
    // the Authorised Version says.
    const base = DOUBLED_BASE.test(stem) ? stem : stem.replace(/([bdgmnprt])\1$/i, '$1');
    const repaired = repairVerbStem(base);
    // A stem printed with i is really -y ("studieth" → "study-eth"), the same
    // repair the -est rule below already makes. Left as "studi-eth" the engine
    // has no word to read ("studi"), so it guessed the vowel.
    const fixed = /[^aeiou]i$/i.test(repaired) ? `${repaired.slice(0, -1)}y` : repaired;
    return `${withVowel(fixed)}-eth`;
  });
}

// Second-person singular verbs in -est ("thou seest") are two syllables, but a
// neural voice reads the written form as one ("seest" like "ceased"). Only the
// listed KJV verb forms are split: most English words ending in -est are not
// these verbs (guest, priest, honest, forest, greatest), and breaking those
// would wreck them. Each value is the stem as it is spoken: a doubled final
// consonant comes off ("sittest" → "sit-est") and a long e is spelled out
// ("seest" → "see-est").
export const EST_VERBS: Record<string, string> = {
  'seest': 'see-est', 'liest': 'lie-est', 'owest': 'owe-est', 'closest': 'close-est', 'doest': 'do-est', 'goest': 'go-est', 'knowest': 'know-est',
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
  // The rest of the Authorised Version's -est verbs, in the same spoken form the
  // watchOS app already uses (ios/App/App/bible/pronunciation.json), so both
  // apps read the same words the same way. A stem that ends in a silent e keeps
  // it ("camest" → "came-est", "brakest" → "brake-est"), which the generic rule
  // below cannot know on its own.
  'sawest': 'saw-est', 'camest': 'came-est', 'madest': 'made-est', 'gavest': 'gav-est',
  'wentest': 'went-est', 'fleddest': 'fled-est', 'visitest': 'visit-est', 'liftest': 'lift-est',
  'settest': 'set-est', 'preparest': 'prepare-est', 'heardest': 'heard-est',
  'forgavest': 'forgav-est', 'desirest': 'desire-est', 'waterest': 'water-est',
  'broughtest': 'brought-est', 'brakest': 'brake-est', 'holdest': 'hold-est', 'leddest': 'led-est',
  'knewest': 'knew-est', 'oughtest': 'ought-est', 'tillest': 'till-est', 'findest': 'find-est',
  'seekest': 'seek-est', 'begettest': 'beget-est', 'defendest': 'defend-est',
  'maintainest': 'maintain-est', 'fillest': 'fill-est', 'preventest': 'prevent-est',
  'inhabitest': 'inhabit-est', 'anointest': 'anoint-est', 'deliverest': 'deliver-est',
  'preservest': 'preserve-est', 'favourest': 'favour-est', 'upholdest': 'uphold-est',
  'sellest': 'sell-est', 'sleepest': 'sleep-est', 'breakest': 'break-est',
  'slanderest': 'slander-est', 'thoughtest': 'thought-est', 'delightest': 'delight-est',
  'boastest': 'boast-est', 'tellest': 'tell-est', 'renderest': 'render-est',
  'choosest': 'choose-est', 'causest': 'cause-est', 'enrichest': 'enrich-est',
  'settlest': 'settle-est', 'blessest': 'bless-est', 'crownest': 'crown-est', 'awakest': 'awake-est',
  'withdrawest': 'withdraw-est', 'feedest': 'feed-est', 'spakest': 'spake-est',
  'swarest': 'sware-est', 'carriest': 'carry-est', 'chastenest': 'chasten-est',
  'executest': 'execute-est', 'tookest': 'took-est', 'coverest': 'cover-est',
  'stretchest': 'stretch-est', 'renewest': 'renew-est', 'puttest': 'put-est',
  'compassest': 'compass-est', 'satisfiest': 'satisfy-est', 'considerest': 'consider-est',
  'savourest': 'savour-est', 'carest': 'care-est', 'regardest': 'regard-est', 'stonest': 'stone-est',
  'answerest': 'answer-est', 'destroyest': 'destroy-est', 'readest': 'read-est',
  'tarriest': 'tarry-est', 'commandest': 'command-est', 'revilest': 'revile-est',
  'persuadest': 'persuade-est', 'sufferest': 'suffer-est', 'exceedest': 'exceed-est',
  'rebellest': 'rebel-est', 'chargest': 'charge-est', 'meetest': 'meet-est', 'meanest': 'mean-est',
  'huntest': 'hunt-est', 'belongest': 'belong-est', 'fellest': 'fell-est',
  // The silent-e stems this table was missing, from the same sweep of the text:
  // without them "writest" was split "writ-est" (short i) and "risest"
  // "riz-est", the same closing of the vowel that made "ruleth" say "rawleth".
  'abodest': 'abide-est', 'approvest': 'approve-est', 'baptizest': 'baptize-est',
  'barest': 'bare-est', 'becamest': 'became-est', 'blasphemest': 'blaspheme-est',
  'despisest': 'despise-est', 'hirest': 'hire-est', 'inquirest': 'inquire-est',
  'opposest': 'oppose-est', 'persecutest': 'persecute-est', 'requirest': 'require-est',
  'risest': 'rise-est', 'smitest': 'smite-est', 'usest': 'use-est', 'writest': 'write-est',
  // From the same sweep: a stem left without its vowel ("smot-ist", "weav-ist",
  // "treasur-ist") is not a word the voice can read.
  'smotest': 'smote-est', 'weavest': 'weave-est', 'treasurest': 'treasure-est',
  'valuest': 'value-est',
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
  tempest test trimmest valiantest vest vilest west wrest youngest`.split(/\s+/));

// One -est verb as it is spoken: the stem, then its own final syllable. A
// doubled final consonant comes off ("abhorrest" → "abhor-est"), and a stem
// written with i takes y ("criest" → "cry-est").
function splitOneEst(word: string) {
  if (MODERN_EST.has(word.toLowerCase())) return word;
  const stem = word.slice(0, -3);
  if (stem.length < 3 && repairVerbStem(stem) === stem) return word;
  // A doubled final consonant comes off only where doubling was just spelling
  // ("abhorrest" → "abhor", "committest" → "commit"). A doubled l, s or f is
  // kept: "callest" is "call-est", never "cal-est", which would be read with a
  // short a.
  const short = stem.replace(/([bdgmnprt])\1$/i, '$1');
  const fixed = /i$/i.test(short) ? `${short.slice(0, -1)}y` : short;
  return `${withVowel(repairVerbStem(fixed))}-est`;
}

export function splitEstVerbs(text, hasIpa) {
  return text.replace(/\b([A-Za-z]{2,}est)\b/g, (word) => {
    if (hasIpa(word)) return word;
    if (MODERN_EST.has(word.toLowerCase())) return word;
    const listed = EST_VERBS[word.toLowerCase()];
    return listed ? listed.replace(/^(.+)-est$/, (_all, stem) => `${repairVerbStem(stem)}-est`) : splitOneEst(word);
  });
}

// The past tense with the pronoun's -st on the end: "calledst", "humbledst",
// "multipliedst". These are two syllables, but a neural voice runs the whole
// cluster together, so the stem keeps its own ending and the -st follows it.
// The one-syllable forms ("didst", "hadst", "saidst") are left as written:
// they are a single syllable and splitting them would add one.
// "-edst" verbs whose stem ends in a silent e, from the same sweep of the text:
// without them "desiredst" was split "desir-idst", which is read "de-sir".
export const PAST_ST_SILENT_E: Record<string, string> = {
  'promisedst': 'promise-edst', 'desiredst': 'desire-edst', 'defiledst': 'defile-edst',
  'chargedst': 'charge-edst', 'provokedst': 'provoke-edst', 'sacrificedst': 'sacrifice-edst',
  'executedst': 'execute-edst', 'humbledst': 'humble-edst', 'preparedst': 'prepare-edst',
  'refusedst': 'refuse-edst', 'receivedst': 'receive-edst',
  'movedst': 'move-edst', 'subduedst': 'subdue-edst',
};

export function splitPastSt(text, hasIpa) {
  return text.replace(/\b([A-Za-z]{3,}edst)\b/g, (word) => {
    if (hasIpa(word)) return word;
    const listed = PAST_ST_SILENT_E[word.toLowerCase()];
    if (listed) return listed;
    const stem = word.slice(0, -4).replace(/([bdgmnprt])\1$/i, '$1');
    // "multipliedst", "testifiedst", "driedst": the stem is really -fy.
    const fixed = /i$/i.test(stem) ? `${stem.slice(0, -1)}y` : stem;
    return `${withVowel(repairVerbStem(fixed))}-edst`;
  });
}

// The split ending is written with the vowel of "it", not of "bet". Written
// "come-eth" the engine reads the fragment as the word "eth" (/ɛθ/), so every
// archaic verb came out "cum-eth"; "come-ith" gives the Authorised reading
// (/ɪθ/). The same for "-est" (/ɪst/) and "-edst" (/ɪdst/).
export function splitEndingVowel(text) {
  return text.replace(/([A-Za-z])-(eth|est|edst)\b/g, (_all, letter, ending) => {
    const vowel = ending === 'eth' ? 'ith' : ending === 'est' ? 'ist' : 'idst';
    return `${letter}-${vowel}`;
  });
}

// True for a printed word whose spoken form the two rules above change. The
// verse it stands in can then be voiced again, so the corrected reading is what
// a listener hears instead of the take recorded from the letters
// (pinTargets.ts).
export function isSplitVerbForm(word: string) {
  const w = word.toLowerCase();
  if (/^[a-z]{3,}edst$/.test(w)) return true;
  // "sitteth", "putteth", "committeth": their spoken form lost the doubled
  // consonant, so the verses printing them need a take from the new reading.
  // ("addeth" and "erreth" keep their doubling and are unchanged.)
  if (/^[a-z]{4,}eth$/.test(w) && /([bdgmnprt])\1eth$/.test(w) && !/^(?:addeth|erreth)$/.test(w)) return true;
  if (!/^[a-z]{6,}est$/.test(w)) return false;
  return !MODERN_EST.has(w) && !EST_VERBS[w];
}