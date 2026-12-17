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

import { readSense, learnedSense, blessedSense, cursedSense } from './speechSenseRepairs.ts';
import { SENSE_WORD_IPA } from './senseReadings.ts';

const WORD = /\b(?:lead|leadeth|leadest|leading|leads|bow|bows|bowed|boweth|bowing|sow|soweth|sowest|sowed|tear|tears|read|readeth|readest|reading|live|wound|wounds|blessed|blessedness|learned|naked|cursed|aged|crooked|beloved|present|record|rebel|uses|use|increase|perfect|close|torment|excuse|separate|object|refuse)\b/gi;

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
  doeth: 'dooeth',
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
function say(word: string, prev: string, next: string, next2: string, before = '', after = ''): string {
  switch (word) {
    // ── read: present "reed", past "red" ──
    // "he that readeth" is the present; "have ye not read" is the past.
    case 'read':
      return readSense(before, after);
    case 'readeth':
    case 'readest':
    case 'reading':
      return `reed${word.slice(4)}`;
    // ── live: the verb is liv, the adjective in "a live coal" is lyve ──
    case 'live':
      return /^(?:coal|coals|ox|goat)$/.test(next) ? 'lyve' : 'liv';
    // ── lead: the metal is led, the verb is leed ──
    case 'lead':
      if (next === 'captive') return 'leed';
      if (/\b(?:gold|silver|brass|iron|tin|pen|weight|talent)\b[^.!?;:]{0,90}$/i.test(before)) return 'led';
      if (prev === 'the' || /\biron pen and\s*$/i.test(before)) return 'led';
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
      if (/\b(?:bent|bendeth|draw)\s+(?:their|his|the)\s*$/i.test(before) || prev === 'by') return 'boh';
      // Weapon nouns may be followed by 'at' (1 Kings 22:34). A bare
      // 'bow and arrows' is also a weapon (2 Kings 13:15), not bending.
      if (/^\s+and\s+(?:arrows|spear|shield)\b/i.test(after)) return 'boh';
      if (/^(?:bent|battle|deceitful)$/.test(prev)) return 'boh';
      if (/^(?:down|yourselves|yourself|thyself|himself|themselves|unto|to|before)$/.test(next)) return 'bough';
      if (next === 'the' && /^(?:knee|knees)$/.test(next2)) return 'bough';
      if (/^(?:my|his|her|their|thy|our|your|the|a|this|that|with|whose)$/.test(prev)) return 'boh';
      return 'bough';
    case 'bows': return 'bohz';
    case 'bowed': return 'boughd';
    case 'boweth':
    case 'bowing':
      return `bough${word.slice(3)}`;
    // ── sow: scattering seed is soh, the pig is sau ──
    case 'sow':
      return prev === 'the' && next === 'that' ? 'sau' : 'soh';
    case 'sowed': return 'sohd';
    case 'soweth':
    case 'sowest':
      return `soh${word.slice(3)}`;
    // ── tear: weeping is teer, rending is tair ──
    case 'tears': return 'teerz';
    case 'tear': return 'tair';
    // ── wound: an injury is woond, "wound about" is the past of wind ──
    case 'wound': return /^\s*(?:(?:it|him|them)\s+)?(?:about|round|roundabout|up|in\s+linen)\b/i.test(after) ? 'wownd' : 'woond';
    case 'wounds': return 'woondz';
    // ── present: the gift and the adjective are PREZ-ent, the verb pre-ZENT ──
    // "present thyself there to me" (Exodus 34:2), "he shall present the man"
    // (Leviticus 14:11), "present yourselves before the LORD" (1 Samuel 10:19)
    // against "a present for Esau" (Genesis 32:13) and "were all present"
    // (1 Samuel 13:15). The verb takes a reflexive or a person as its object,
    // or follows a modal; a gift follows an article or a possessive.
    case 'present':
      // PCE verb objects: reflexives, persons, the man/beast, and supplications/bodies.
      // "shall the present be brought" and "the time then present" are not verbs.
      if (/^(?:thyself|yourselves|yourself|himself|herself|themselves|them|him|her|thee|me|you|us|it)$/.test(next)) return 'pre-sent';
      if (next === 'the' && /^(?:man|beast)$/.test(next2)) return 'pre-sent';
      if (/^(?:their|your|our)$/.test(next) && /^(?:supplication|supplications|bodies)$/.test(next2)) return 'pre-sent';
      if (next === 'every' && next2 === 'man') return 'pre-sent';
      return word;
    // ── record: the infinitive and "I record my name" (Exodus 20:24).
    // "bare record", "the record that God gave" are the noun (REK-ord). ──
    case 'record':
      return /^(?:to|i)$/.test(prev) ? 're-cord' : word;
    // ── rebel: every one in the AV is the verb ("that ye might rebel",
    // re-BEL). The noun is printed "rebels" and keeps its own reading. ──
    case 'rebel':
      return 're-bel';
    // ── use: the noun takes the hiss ("the use of the bow", "the natural use",
    // "by reason of use"), the verb the buzz ("use hospitality"). ──
    case 'use':
      if (/^(?:the|a|an|any|no|other|unclean|natural|master's|necessary|every|of|its|their|his|her|thy|my|our|your)$/.test(prev)) return 'yoos';
      return 'yooz';
    case 'uses': return 'yoos-es';
    // ── increase: the noun keeps the stress on the first syllable — the crop
    // ("the increase of thy kine") and the interest taken on a loan ("usury and
    // increase") — while the verb puts it on the last ("thou shalt increase the
    // price", "if riches increase"). ──
    case 'increase':
      if (/\busury\b/i.test(before)) return word;
      if (prev === 'that' && next === 'vanity') return 'in-crease';
      if (/^(?:the|a|an|her|his|its|their|thy|my|our|your|thine|mine|of|much|any|no|all|such|this|that|every|great|for|with)$/.test(prev)) return word;
      if (/^(?:shall|shalt|will|would|may|might|must|should|didst|not|greatly|riches|field|they|righteous|goods|that|ye|and|to)$/.test(prev)) return 'in-crease';
      if (/^(?:thine|our)$/.test(next) && /^(?:army|faith)$/.test(next2)) return 'in-crease';
      return word;
    // ── perfect: "the LORD will perfect that which concerneth me" and "might
    // perfect that which is lacking" are the verb (per-FECT); every other one
    // is the adjective (PER-fect). ──
    case 'perfect':
      if (/^(?:will|shall|would|may|might|to|and|doth|did)$/.test(prev)
        && /^(?:that|it|them|him|thee|me|us|his|her|thy|my)$/.test(next)) return 'per-fect';
      return word;
    // ── close: "close up the breaches" is the verb (cloze); "kept close",
    // "close places", "come close unto" are the adjective and adverb. ──
    case 'close':
      return next === 'up' && /^(?:and|to|will|shall|then)$/.test(prev) ? 'cloze' : word;
    // ── torment: "art thou come hither to torment us" is the verb; "the
    // torment of a scorpion" is the noun. ──
    case 'torment':
      return /^(?:us|me|them|him|her|thee|you)$/.test(next) ? 'tor-ment' : word;
    // ── excuse: "began to make excuse" is the noun (the hiss); "we excuse
    // ourselves unto you" is the verb and keeps the printed word. ──
    case 'excuse':
      return /^(?:make|made|without)$/.test(prev) ? 'ex-kyoos' : word;
    // ── separate: "the separate place", "the separate cities" and "be ye
    // separate" are the adjective (SEP-uh-rut); "separate thyself", "shall
    // separate us" are the verb and keep the printed word. ──
    case 'separate':
      if (/^(?:place|places|cities|city)$/.test(next)) return 'sep-rat';
      if (prev === 'undefiled' || /\b(?:be|is|are|was|were|am|being)\s+(?:ye\s+)?$/i.test(before)) return 'sep-rat';
      return word;
    // ── object: "and object, if they had ought against me" is the verb
    // (ob-JECT); the noun keeps the printed word. ──
    case 'object':
      return /^(?:and|to|shall|will|may|might|can|could|would)$/.test(prev) ? 'ob-ject' : word;
    // ── refuse: the noun is REF-yoos ("the refuse of the wheat", "the
    // offscouring and refuse"), the verb re-FYOOZ ("if they refuse to take the
    // cup"). Only the noun is followed by "of" or "in"; every verb use takes
    // "to" ("refuse to let him go"). ──
    case 'refuse':
      return /\b(?:vile and|offscouring and)\s*$/i.test(before) || /^\s+of the wheat\b/i.test(after) ? 'reffyooss' : word;
    // ── -ed words the AV gives a syllable of their own ──
    case 'blessed':
      return blessedSense(before, after);
    case 'blessedness': return 'bless-ed-ness';
    case 'learned':
      return learnedSense(before, after);
    // Keep the spelling intact so CORRECTED_IPA supplies NAY-kid.
    case 'naked': return word;
    // "cursed be Canaan" and "cursed is the ground" carry their own syllable;
    // "he cursed the LORD's anointed" is the plain past and does not.
    case 'cursed': return cursedSense(before, after);
    case 'aged': return 'ay-jid';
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
  const updated = /\bmarketh\b|\btheir\s+deserts?\b|\bbow\s+down\b/i.test(text);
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
  // What is deserved ("render to them their desert", "according to their
  // deserts"), not the wilderness. The plural was missed before, so Ezekiel
  // 7:27 said "their DEZ-erts".
  const source = joined
    .replace(/\b(their\s+)deserts\b/gi, '$1desserts')
    .replace(/\b(their\s+)desert\b/gi, '$1dessert')
    .replace(/\bdesert(s?)\b/gi, 'dezert$1');
  if (source !== text) changed = true;
  const fixed = source.replace(RESPELL_RE, (word: string) => {
    // An explicit dictionary pin must survive this earlier legacy respeller.
    if (word.toLowerCase() !== 'doeth' && preserveWord(word)) return word;
    const replacement = RESPELL[word.toLowerCase()];
    if (!replacement) return word;
    changed = true;
    return replacement;
  });
  const out = fixed.replace(WORD, (word: string, offset: number, whole: string) => {
    const before = whole.slice(Math.max(0, offset - 160), offset);
    const after = whole.slice(offset + word.length, offset + word.length + 80);
    const replacement = say(word.toLowerCase(), wordBefore(before), wordAfter(after), secondAfter(after), before, after);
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
    || /\blive\s+(?:coals?|ox|goat)\b/i.test(text);
  // The words whose part of speech the verse settles, beyond the list above
  // (present, record, rebel, use, increase, perfect, close, torment), plus the
  // single-sense words pinned as printed (content, increased, clave, drave).
  // Only a verse whose reading actually changed is filed under the newer key:
  // a gift ("a present for Esau") or a whole heart ("with a perfect heart")
  // already plays correctly and is not voiced again.
  const senseUpdated = /\b(?:pre-sent|re-cord|re-bel|yoos|yoos-es|yooz|in-crease|per-fect|cloze|tor-ment|dih-zurt|dih-zurts|desserts?|dezerts?|reffyooss|ex-kyoos|sep-rat|ob-ject|ref-use)\b/i.test(out)
    || (() => {
      for (const match of text.matchAll(/[A-Za-z']+/g)) {
        if (Object.prototype.hasOwnProperty.call(SENSE_WORD_IPA, match[0].toLowerCase())) return true;
      }
      return false;
    })();
  const britishUpdated = /\b(?:judaea|judæa)\b/i.test(text);
  return { text: out, changed, revision: senseUpdated ? 'h37' : enosUpdated ? 'h36' : pronounIUpdated ? 'h35' : liveUpdated ? 'h34' : britishUpdated ? 'h32' : contextUpdated ? 'h31' : lucreUpdated ? 'h30' : propheciesUpdated ? 'h29' : elijahUpdated ? 'h28' : hyphenatedName ? 'h27' : repinnedUpdated ? 'h26' : siteNamesUpdated ? 'h24' : namesUpdated ? 'h23' : heretickUpdated ? 'h20' : sowUpdated ? 'h19' : baptizeUpdated ? 'h18' : sosthenesUpdated ? 'h17' : cainanUpdated ? 'h16' : nakedUpdated ? 'h14' : satUpdated ? 'h13' : adarUpdated ? 'h12' : cursedUpdated ? 'h10' : blessedUpdated ? 'h8' : auditUpdated ? 'h7' : tearsUpdated ? 'h6' : evilUpdated ? 'h5' : newlyUpdated ? 'h4' : updated ? 'h3' : changed ? 'h2' : '' };
}