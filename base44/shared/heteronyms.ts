// Words the Authorised Version spells the same but says differently.
//
// A neural voice reads the letters, so it has to guess which sense a word
// carries: it says "leed" for the metal in Exodus 15:10 and "boh" for the bow
// that is bent in Genesis 37:7. The verse on screen keeps its printed spelling;
// only the text handed to the engine is respelled here, and only where the
// surrounding words settle the meaning.
//
// Kept in one module because both speech functions (the player and the bulk
// run) must build a clip from exactly the same words, or the cache would hand
// back one pronunciation for a verse and make another for the same verse.

const WORD = /\b(?:lead|leadeth|leadest|leading|leads|bow|bows|bowed|boweth|bowing|sow|soweth|sowest|sowed|tear|tears|read|readeth|readest|reading|live|wound|wounds|blessed|blessedness|learned|naked|cursed|aged|crooked|beloved)\b/gi;

// Words that settle which sense a spelling carries. Every branch below returns
// an explicit respelling — never the bare word — because leaving it bare let the
// engine guess the other tense ("whoso readeth" came out as the past "red").
const MODAL = /^(?:shall|shalt|will|wilt|would|may|might|must|can|could|should|to|let|do|doth|dost|didst)$/;
const PAST_MARK = /^(?:have|hast|has|hath|had|having|did|never|not|ye|we|they|he|she|it|i|thou|and|then|when|after|afterward|also|which|that|who|whosoever|as|so|thus|but|if|because|wherefore|for|therefore)$/;
const OBJECT_AFTER = /^(?:it|in|all|before|therein|them|out|the|unto|from|their|his|her|this|that|of|thereout|thereof)$/;

// Spellings the engine reads wrongly whatever the sentence says around them:
// the priority names from the app's own pronunciation audit, plus the archaic
// forms it still gets wrong. Lower-case, because an all-caps syllable can make
// a neural voice spell the word out letter by letter.
export const RESPELL: Record<string, string> = {
  ahasuerus: 'uh-haz-yoo-air-us',
  artaxerxes: 'ar-tuh-zurk-seez',
  chedorlaomer: 'ked-or-lay-oh-mer',
  mephibosheth: 'meh-fib-oh-sheth',
  sennacherib: 'sen-ak-uh-rib',
  shalmaneser: 'shal-muh-nee-zer',
  tirhakah: 'tir-hay-kuh',
  melchisedec: 'mel-kiz-uh-dek',
  mizpah: 'miz-pah',
  mizpeh: 'miz-peh',
  shibboleth: 'shib-oh-leth',
  esaias: 'ee-zay-us',
  selah: 'see-lah',
  urim: 'yoo-rim',
  thummim: 'thum-im',
  jubile: 'joo-buh-lee',
  hallowed: 'hal-low-ed',
  // Keep the "mark" stem distinct from "make", including through the proxy.
  marketh: 'mahr-keth',
  // Unambiguous tokens also carry IPA through both direct Azure and the proxy.
  maketh: 'maykith',
  imputeth: 'impyootith',
};

// Plain mode: no pinned IPA. Azure reads the printed text as it is.
export const CORRECTED_IPA: Record<string, string> = {};

const RESPELL_RE = new RegExp(
  `\\b(${Object.keys(RESPELL).sort((a, b) => b.length - a.length).join('|')})\\b`,
  'gi',
);

const wordBefore = (before: string) => {
  const m = before.match(/([A-Za-z']+)[^A-Za-z']*$/);
  return m ? m[1].toLowerCase() : '';
};

const wordAfter = (after: string) => {
  const m = after.match(/^[^A-Za-z']*([A-Za-z']+)/);
  return m ? m[1].toLowerCase() : '';
};

const secondAfter = (after: string) => {
  const m = after.match(/^[^A-Za-z']*([A-Za-z']+)[^A-Za-z']*([A-Za-z']+)/);
  return m ? m[2].toLowerCase() : '';
};

// The respelling is returned in the same case as the printed word, so a word
// that opens a sentence stays a capital and is never spelled out letter by
// letter by the engine.
function say(word: string, prev: string, next: string, next2: string): string {
  switch (word) {
    // ── read: present "reed", past "red" ──
    // "he that readeth" is the present; "have ye not read" is the past.
    case 'read':
      if (MODAL.test(prev)) return 'reed';
      if (PAST_MARK.test(prev)) return 'red';
      if (OBJECT_AFTER.test(next)) return 'red';
      return 'reed';
    case 'readeth':
    case 'readest':
    case 'reading':
      return `reed${word.slice(4)}`;
    // ── live: the verb is liv, the adjective in "a live coal" is lyve ──
    case 'live':
      return /^(?:coal|coals)$/.test(next) ? 'lyve' : 'liv';
    // ── lead: the metal is led, the verb is leed ──
    case 'lead':
      if (/^(?:as|like|of|with|than|from|upon)$/.test(prev)) return 'led';
      if (/^(?:and|or)$/.test(prev) && !/^(?:the|a|an|his|her|their|thy|my|your|our|them|me|thee|you|him|it|us|forth|away|up|out|into|unto|to|through|in|about)$/.test(next)) return 'led';
      return 'leed';
    case 'leadeth':
    case 'leadest':
    case 'leading':
    case 'leads':
      return `leed${word.slice(4)}`;
    // ── bow: bending is bough, the weapon and the rainbow are boh ──
    case 'bow':
      if (/^(?:down|yourselves|yourself|thyself|himself|themselves|unto|to|before|at)$/.test(next)) return 'bough';
      if (next === 'the' && /^(?:knee|knees)$/.test(next2)) return 'bau';
      if (/^(?:my|his|her|their|thy|our|your|the|a|this|that|with|whose)$/.test(prev)) return 'boh';
      return 'bough';
    case 'bows': return 'bohz';
    case 'bowed': return 'boughd';
    case 'boweth':
    case 'bowing':
      return `bough${word.slice(3)}`;
    // ── sow: scattering seed is soh, the pig is sau ──
    case 'sow':
      return /^(?:a|the|that)$/.test(prev) ? 'sau' : 'soh';
    case 'sowed': return 'sohd';
    case 'soweth':
    case 'sowest':
      return `soh${word.slice(3)}`;
    // ── tear: weeping is teer, rending is tair ──
    case 'tears': return 'teers';
    case 'tear': return 'tair';
    // ── wound: an injury is woond, "wound about" is the past of wind ──
    case 'wound': return /^(?:about|round|roundabout)$/.test(next) ? 'wownd' : 'woond';
    case 'wounds': return 'woondz';
    // ── -ed words the AV gives a syllable of their own ──
    case 'blessed':
      // "hath blessed" is the plain past; "Blessed be the LORD" takes the second.
      return /^(?:have|hast|has|hath|had|having)$/.test(prev) ? 'blest' : 'bless-ed';
    case 'blessedness': return 'bless-ed-ness';
    case 'learned':
      // "a learned man", "learned in all wisdom" are the adjective;
      // "I have learned" is the past.
      if (/^(?:have|hast|has|hath|had|having|never|ye|we|they|he|she|i|thou)$/.test(prev)) return 'learnd';
      if (/^(?:a|an|the|was|were|is|are|being|most|very|more)$/.test(prev)) return 'learn-ed';
      if (/^(?:in|of|man|men)$/.test(next)) return 'learn-ed';
      return 'learnd';
    // Keep the spelling intact so CORRECTED_IPA supplies NAY-kid.
    case 'naked': return word;
    // "cursed be Canaan" and "cursed is the ground" carry their own syllable;
    // "he cursed the LORD's anointed" is the plain past and does not.
    case 'cursed': return /^(he|she|they|we|ye|i|thou|it|had|have|hath|hast)$/.test(prev) && /^(the|his|her|their|thy|my|your|our|him|them|me|thee|this|that|a)$/.test(next) ? word : 'curs-ed';
    case 'aged': return 'ay-jed';
    case 'crooked': return 'crook-ed';
    case 'beloved': return 'be-lov-ed';
    default: return word;
  }
}

/**
 * Respell the words whose meaning the verse settles.
 * `changed` is true when at least one word was rewritten, which is what tells
 * the cache that this verse needs a fresh clip.
 */
export function applyHeteronyms(text: string, preserveWord = (_word: string) => false): { text: string; changed: boolean; revision: string } {
  let changed = false;
  // Only these corrections get a new recording key. Existing h2 recordings for
  // other settled pronunciations are retained and are not generated again.
  const auditUpdated = /\b(?:goeth|doeth|seeth|lieth|dieth|useth|oweth|loveth|moveth|giveth|crieth|flieth|trieth|drieth|aijeleth|alameth|alemeth|azmaveth|chinnereth|dabbasheth|elisabeth|gennesareth|hammoleketh|hareth|harosheth|haraseth|hareseth|hazarmaveth|japheth|jerubbesheth|jetheth|mephibosheth|meshullemeth|mispereth|nazareth|peleth|beseth|pochereth|remeth|shallecheth|shibboleth|sibboleth|sophereth|tanhumeth|tebeth|topheth|zereth|zoheleth|zoheth|bosheth|ishbosheth|twentieth|thirtieth|fortieth|fiftieth|sixtieth|seventieth|eightieth|ninetieth)\b/i.test(text);
  // "I John" and "I Daniel" are the speaker, not the book: the engine read the
  // "I" as the book's numeral and said "First John". The spoken input now keeps
  // a comma after the pronoun, and these verses are voiced once more under this
  // revision so the old takes are not served from the cache.
  const pronounIUpdated = /(?:^|[^A-Za-z])I,\s+(?:John|Daniel)\b/.test(text);
  // Elijah is now pinned with a long "ee" before the stress (ee-LY-juh), so
  // every verse that prints the name is voiced once more.
  const elijahUpdated = /\belijah\b/i.test(text);
  // "livest" and "liveth" were voiced as the adjective ("LYVE-est") before they
  // were pinned in IPA, so every verse that prints one is voiced once more.
  const liveUpdated = /\b(?:livest|liveth)\b/i.test(text);
  // "prophecies" was voiced as the verb ("pro-FEE-seez") before the plural noun
  // was pinned in IPA, so every verse that prints it is voiced once more.
  const propheciesUpdated = /\bprophecies\b/i.test(text);
  // "lucre" was read off the letters, so it is voiced again from the pin.
  const lucreUpdated = /\blucre\b/i.test(text);
  const cainanUpdated = /\bcainan\b/i.test(text);
  // Enos was voiced as "EN-nas" from the letters; it is pinned to "EE-nos" now,
  // so every verse that prints the name is voiced once more.
  const enosUpdated = /\benos\b/i.test(text);
  const nakedUpdated = /\bnaked\b/i.test(text);
  const blessedUpdated = /\bblessed\b/i.test(text);
  const tearsUpdated = /\btears\b/i.test(text);
  const evilUpdated = /\bevildoers?\b/i.test(text);
  // Sosthenes was spelled out letter by letter in its old recordings, and the
  // file name a clip is uploaded under is derived from its key — so the verse
  // needs a key of its own rather than the plain reference it already used.
  const sosthenesUpdated = /\bsosthenes\b/i.test(text);
  // "baptize" and its inflections were voiced as "bap-tees", with the stress on
  // the first syllable, before they were pinned in IPA (which moves it to the
  // last), so every verse that prints one needs a recording of its own.
  const baptizeUpdated = /\bbaptiz(?:e|ed|est|eth|ing)\b/i.test(text);
  const newlyUpdated = /\b(?:maketh|imputeth)\b/i.test(text);
  // The sowing forms were voiced from the unpinned letters, which came out as
  // "sow-eth" (the animal) rather than "SOH-ith". Only verses that print one
  // are recorded again.
  const sowUpdated = /\b(?:soweth|sowest|sowed|sower|sowers|sowing)\b/i.test(text);
  // Verses printing "heretick" were voiced from the unpinned letters.
  const heretickUpdated = /\bhereticks?\b/i.test(text);
  const updated = /\bmarketh\b|\btheir\s+desert\b|\bbow\s+down\b/i.test(text);
  // The Authorised Version hyphenates compound names ("Beth-lehem", "Beth-el",
  // "En-gedi", "Kirjath-jearim"). A hyphen makes the voice read two words, so
  // the printed hyphen is dropped and the name is spoken as one word — which is
  // also what lets its pinned form (BETH-li-hem, BETHEL) apply.
  // Every hyphen in the name goes, not just the first: "Abel-beth-maachah",
  // "Beth-lehem-judah" and "Maher-shalal-hash-baz" are one name each. A capital
  // after a hyphen ("Meribah-Kadesh") is folded to lower case, because a capital
  // inside a word makes the voice pause as if it were two.
  const joined = String(text || '').replace(
    /\b[A-Z][A-Za-z']*(?:-[A-Za-z']+)+\b/g,
    (name) => name.replace(/-([A-Za-z'])/g, (_, letter) => letter.toLowerCase()),
  );
  const source = joined.replace(/\b(their\s+)desert\b/gi, '$1dih-zurt');
  if (source !== text) changed = true;
  const fixed = source.replace(RESPELL_RE, (word: string) => {
    // An explicit dictionary pin must survive this earlier legacy respeller.
    if (preserveWord(word)) return word;
    const replacement = RESPELL[word.toLowerCase()];
    if (!replacement) return word;
    changed = true;
    return replacement;
  });
  const out = fixed.replace(WORD, (word: string, offset: number, whole: string) => {
    const before = whole.slice(Math.max(0, offset - 48), offset);
    const after = whole.slice(offset + word.length, offset + word.length + 48);
    const replacement = say(word.toLowerCase(), wordBefore(before), wordAfter(after), secondAfter(after));
    if (replacement === word.toLowerCase()) return word;
    changed = true;
    return /^[A-Z]/.test(word) ? replacement.charAt(0).toUpperCase() + replacement.slice(1) : replacement;
  });
  // Only the verses where "cursed" really takes the second syllable are
  // recorded again; the plain past ("he cursed the ground") keeps its clip.
  // The names pinned above (Tychicus, Onesimus, Timotheus, Cenchrea,
  // Pacatiana) were voiced from the unpinned letters, so every verse and
  // closing note that prints one is recorded again under this revision.
  const namesUpdated = /\b(?:tychicus|onesimus|timotheus|cenchrea|pacatiana)\b/i.test(text);
  // The names the recorded library was heard to get wrong — checked against the
  // word timings of the clips already made (Euodias as "Io Dias", Puteoli as
  // "Peolti Olli", Zerubbabel as "Zurubbabel") — are recorded again too.
  const siteNamesUpdated = /\b(?:euodias|epaphras|sopater|belteshazzar|jozadak|zerubbabel|ahaziah|mishael|mattaniah|puteoli|syracuse|trogyllium|gallio|paphos|pamphylia|pisidia|galatia|antioch|laodicea)\b/i.test(text);
  const cursedUpdated = /\bcurs-ed\b/i.test(out);
  const adarUpdated = /\badar\b/i.test(text);
  const satUpdated = /\bsatest\b/i.test(text);
  // Bernice was pinned to the wrong reading, and Galatia, Antioch and Laodicea
  // had no pin at all although their verses were re-recorded. Those four are
  // voiced once more so the corrected pins are what actually plays.
  const repinnedUpdated = /\b(?:bernice|galatia|antioch|laodicea)\b/i.test(text);
  // A compound name the text hyphenates ("Beth-lehem", "Beth-el", "En-gedi") is
  // now spoken as one word, so those verses are voiced once more without the
  // break the hyphen was making.
  const hyphenatedName = /[A-Z][a-z]+-[a-z]/.test(String(text || ''));
  // Every word the AV spells the same but says differently by part of speech
  // ("read" reed/red, "lead" leed/led, "bow" boh/bough, "sow" soh/sau, "tear",
  // "wound", "learned"), plus the forms the engine reads with the other part of
  // speech ("prophesy" as the noun, "incense" as the verb, "shew" as "shoo"),
  // is voiced again under ONE revision — so each affected verse is recorded
  // once, not once per word.
  const contextUpdated = /\b(?:read|readeth|readest|reading|lead|leadeth|leadest|leading|leads|bow|bows|bowed|boweth|bowing|sow|soweth|sowest|sowed|tear|tears|wound|wounds|learned|prophesy|prophesied|prophesieth|prophesying|prophesyings|prophesyest|prophecy|incense|shew|shewed|shewedst|shewest|sheweth|shewing|shewn|shewbread|shewbreads|victuals|blessedness)\b/i.test(text)
    || /\blive\s+coals?\b/i.test(text);
  const britishUpdated = /\b(?:judaea|judæa)\b/i.test(text);
  return { text: out, changed, revision: enosUpdated ? 'h36' : pronounIUpdated ? 'h35' : liveUpdated ? 'h34' : britishUpdated ? 'h32' : contextUpdated ? 'h31' : lucreUpdated ? 'h30' : propheciesUpdated ? 'h29' : elijahUpdated ? 'h28' : hyphenatedName ? 'h27' : repinnedUpdated ? 'h26' : siteNamesUpdated ? 'h24' : namesUpdated ? 'h23' : heretickUpdated ? 'h20' : sowUpdated ? 'h19' : baptizeUpdated ? 'h18' : sosthenesUpdated ? 'h17' : cainanUpdated ? 'h16' : nakedUpdated ? 'h14' : satUpdated ? 'h13' : adarUpdated ? 'h12' : cursedUpdated ? 'h10' : blessedUpdated ? 'h8' : auditUpdated ? 'h7' : tearsUpdated ? 'h6' : evilUpdated ? 'h5' : newlyUpdated ? 'h4' : updated ? 'h3' : changed ? 'h2' : '' };
}