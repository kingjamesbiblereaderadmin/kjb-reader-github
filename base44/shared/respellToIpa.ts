// A reading, written in English spelling, turned into IPA.
//
// The app writes a name's reading as syllables in English letters ("uh-bag-thuh",
// "mel-KIZ-uh-dek") because no dictionary transcribes those names. Spoken as
// text, a syllable that happens to be a word of its own is read as that word:
// "AN-tee-ok" came out "AN-tee-okay", and "OK-ran" came out "okay-ran". Given
// as IPA, the same reading is phonemes, so no syllable can be read as a word.
//
// This follows the same English spelling patterns the syllables are written in:
// the capitals mark the stressed syllable, a silent final e lengthens the vowel
// before it ("rite" is "raɪt"), and an unstressed short vowel is a schwa. It
// derives a reading; it does not consult a dictionary.
const VOWELS: Array<[string, string, string]> = [
  // spelling, stressed, unstressed
  ['eye', 'aɪ', 'aɪ'],
  ['eigh', 'eɪ', 'eɪ'],
  ['yoo', 'juː', 'ju'],
  ['air', 'eə', 'eə'],
  ['are', 'eə', 'ə'],
  ['ear', 'ɪə', 'ɪə'],
  ['eer', 'ɪə', 'ɪə'],
  ['ee', 'iː', 'i'],
  ['ea', 'iː', 'i'],
  ['ie', 'iː', 'i'],
  ['ay', 'eɪ', 'eɪ'],
  ['ai', 'eɪ', 'ɪ'],
  ['ey', 'eɪ', 'i'],
  ['oh', 'əʊ', 'əʊ'],
  ['oa', 'əʊ', 'əʊ'],
  ['oe', 'əʊ', 'əʊ'],
  ['oo', 'uː', 'u'],
  ['ou', 'aʊ', 'ə'],
  ['ow', 'aʊ', 'əʊ'],
  ['oy', 'ɔɪ', 'ɔɪ'],
  ['oi', 'ɔɪ', 'ɔɪ'],
  ['aw', 'ɔː', 'ɔː'],
  ['au', 'ɔː', 'ɔː'],
  ['ew', 'juː', 'ju'],
  ['ue', 'juː', 'ju'],
  ['er', 'ɜː', 'ə'],
  ['ir', 'ɜː', 'ə'],
  ['ur', 'ɜː', 'ə'],
  ['ar', 'ɑː', 'ə'],
  ['or', 'ɔː', 'ə'],
  // "ah" is always the open vowel, stressed or not. The tables write "uh" for
  // a schwa, so a written "ah" is deliberate — and an unstressed one used to
  // collapse to "ə", which is what turned "SAY-lah" into "SAY-luh".
  ['ah', 'ɑː', 'ɑː'],
  ['uh', 'ʌ', 'ə'],
  ['i', 'ɪ', 'ɪ'],
  ['e', 'e', 'ɪ'],
  ['a', 'æ', 'ə'],
  ['o', 'ɒ', 'ə'],
  ['u', 'ʌ', 'ə'],
];
const CONSONANTS: Array<[string, string]> = [
  ['tch', 'tʃ'], ['sh', 'ʃ'], ['ch', 'tʃ'], ['th', 'θ'], ['ph', 'f'], ['wh', 'w'],
  ['ck', 'k'], ['ng', 'ŋ'], ['qu', 'kw'], ['dj', 'dʒ'], ['zh', 'ʒ'], ['kh', 'x'], ['gh', ''],
  ['bb', 'b'], ['cc', 'k'], ['dd', 'd'], ['ff', 'f'], ['gg', 'ɡ'], ['ll', 'l'], ['mm', 'm'],
  ['nn', 'n'], ['pp', 'p'], ['rr', 'r'], ['ss', 's'], ['tt', 't'], ['zz', 'z'],
];
const SINGLE: Record<string, string> = {
  b: 'b', d: 'd', f: 'f', g: 'ɡ', h: 'h', j: 'dʒ', k: 'k', l: 'l', m: 'm',
  n: 'n', p: 'p', q: 'k', r: 'r', s: 's', t: 't', v: 'v', w: 'w', x: 'ks', z: 'z',
};
const isVowelLetter = (c: string) => 'aeiou'.includes(c);

// The syllables whose written e is English's short /ɪ/: the AV verb and plural
// endings ("sojourn-eth", "bless-ed", "Hitt-ites"). A syllable that merely
// CONTAINS those letters ("beth", "reth") is not one of them.
export const SHORT_I_E = new Set(['eth', 'est', 'ed', 'es']);

// A vowel, then one consonant, then a silent e ("rite", "nites"): the vowel
// keeps its long sound and the e is not spoken.
const LONG: Record<string, string> = { a: 'eɪ', e: 'iː', i: 'aɪ', o: 'əʊ', u: 'juː' };

function syllableToIpa(syllable: string, markStress: boolean, pinned = false) {
  let s = syllable.toLowerCase().replace(/[^a-z]/g, '');
  if (!s) return '';
  let longVowelAt = -1;
  // A vowel, one consonant, then a silent e ("rite", "grape", "grapes"): the
  // vowel keeps its long sound. The test and the capture here have to agree —
  // they did not, so "grape" fell through to the short vowel and came out
  // "ɡræp" instead of "ɡreɪp".
  const long = s.match(/([aeiou])([bcdfgklmnprstvz])es?$/);
  if (long) longVowelAt = long.index ?? -1;
  // Only a consonant before the final e makes it silent. Stripping it after a
  // vowel turned "eye" into "ey" and read it "ee" instead of "eye".
  if (s.length > 2 && s.endsWith('e') && /[bcdfgklmnprstvz]$/.test(s.slice(0, -1)) && /[aeiou]/.test(s.slice(0, -1))) s = s.slice(0, -1);
  // A y before the final e is already the vowel ("lye", "bye", "dye"), so that
  // e is silent. Left in, it became a second, wrong vowel: "e-LYE-juh" was
  // "ɪˈlaɪedʒə" instead of "ɪˈlaɪdʒə".
  // Only when a consonant comes before the y: "eye" and "keye" open with a
  // vowel, and their e belongs to the vowel the table already reads.
  if (!pinned && s.length > 2 && s.endsWith('ye') && /[bcdfgklmnprstvz]$/.test(s.slice(0, -2))) s = s.slice(0, -1);

  let out = '';
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    if (i === longVowelAt) { out += LONG[rest[0]]; i += 1; continue; }
    // A written e in an unstressed syllable is /e/, not the /ɪ/ English reduces
    // it to: these tables already write "ih" wherever /ɪ/ is meant. Only the AV
    // endings above, and an e that closes its own open syllable ("je", "me"),
    // keep /ɪ/. Without this "Elizabeth" was "ɪlɪzəbɪθ", "Melchizedek"
    // "mɪlˈkɪzədɪk", "Hezekiah" "hɪzəˈkaɪə" and "Mizpeh" "ˈmɪzpɪ".
    if (!markStress && rest[0] === 'e' && !/^(?:ee|ea|ey|er)/.test(rest)) {
      const shortI = SHORT_I_E.has(s) || s.endsWith('es');
      const open = !/[bcdfghjklmnpqrstvwxyz]/.test(rest.slice(1));
      out += shortI || open ? 'ɪ' : 'e';
      i += 1;
      continue;
    }
    const vowel = VOWELS.find(([spelling]) => rest.startsWith(spelling));
    if (vowel && isVowelLetter(rest[0])) {
      out += markStress ? vowel[1] : vowel[2];
      i += vowel[0].length;
      continue;
    }
    if (rest[0] === 'y') {
      // A y before a vowel opens the syllable ("yuh", "yoo"); anywhere else it
      // is the vowel itself, long when stressed ("NY", "JY") and short when not
      // ("ly", "ny").
      // Also after a consonant ("nyoo", "kyoo"): a y that opens a syllable
      // with a vowel is the consonant /j/, and reading it as the vowel gave
      // "naɪuː" for "njuː".
      // The next letter must actually exist: an empty string counts as a
      // vowel in JS, which turned a syllable-final y ("ly") into /j/.
      if (pinned ? i === 0 && isVowelLetter(rest[1] ?? '') : rest[1] && isVowelLetter(rest[1]) && (i === 0 || !isVowelLetter(s[i - 1]))) out += 'j';
      else out += markStress ? 'aɪ' : 'i';
      i += 1;
      continue;
    }
    const pair = CONSONANTS.find(([spelling]) => rest.startsWith(spelling));
    if (pair) { out += pair[1]; i += pair[0].length; continue; }
    if (rest[0] === 'c') { out += /^[eiy]/.test(rest.slice(1)) ? 's' : 'k'; i += 1; continue; }
    // A written g is /ɡ/ wherever it stands. The tables write "j" (or "dj")
    // when /dʒ/ is meant — "rhegium" is "REE-jee-um", "jehovah" is "je-HO-vuh"
    // — so softening a g merely because an e, i or y follows turned every
    // Hebrew and Greek name with one into the English word pattern: "Gibeon"
    // was "dʒɪbiən", "Gilgal" "dʒɪlɡəl", "Gethsemane" "dʒeθˈseməni" and even
    // "hunger" "hʌndʒə".
    out += SINGLE[rest[0]] ?? '';
    i += 1;
  }
  // An h written after a vowel ("fih", "tih") is the tables' spelling of /ɪ/,
  // not a sound of its own. Sent as phonemes it left a breathy gap —
  // "fɪhˈlɪstinz" for Philistines, heard as "fih-LEES-tinz". Done per syllable,
  // so the h that BEGINS the next syllable ("el-ih-hoh") is kept.
  const cleaned = out.replace(new RegExp(`([${VOWEL_SYMBOLS}])h`, 'g'), '$1');
  return markStress ? `ˈ${cleaned}` : cleaned;
}

// The vowel symbols this converter can produce.
const VOWEL_SYMBOLS = 'aeiouɪɛæʌɒɔəɜːuː';

// Two faults the respelling's own spelling invites, corrected once for every
// derived reading so no mangled phoneme can reach the voice:
//  - an h written after a vowel ("fih", "tih", "nih") is how the tables spell
//    /ɪ/, not a sound of its own. Sent as phonemes it left a breathy gap —
//    "fɪhˈlɪstinz" for Philistines, heard as "fih-LEES-tinz".
//  - a schwa followed by another schwa is a lost linking r ("jer-uh" became
//    "dʒəə"). English says the r before a vowel: "dʒərə", "ˈfeərəsiz".
function tidy(ipa: string) {
  return ipa.replace(/əə/g, 'ərə');
}

// "mel-KIZ-uh-dek" -> "melˈkɪzədek"
export function respellToIpa(respelling: string, pinned = false) {
  const syllables = respelling.split('-').map(part => part.trim()).filter(Boolean);
  if (!syllables.length) return '';
  const stressed = syllables.findIndex(syllable => /[A-Z]/.test(syllable));
  return tidy(
    syllables
      .map((syllable, index) => syllableToIpa(syllable, index === (stressed === -1 ? 0 : stressed), pinned))
      .join(''),
  );
}