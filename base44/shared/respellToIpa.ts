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
  ['ah', 'ɑː', 'ə'],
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

// A vowel, then one consonant, then a silent e ("rite", "nites"): the vowel
// keeps its long sound and the e is not spoken.
const LONG: Record<string, string> = { a: 'eɪ', e: 'iː', i: 'aɪ', o: 'əʊ', u: 'juː' };

function syllableToIpa(syllable: string, markStress: boolean) {
  let s = syllable.toLowerCase().replace(/[^a-z]/g, '');
  if (!s) return '';
  let longVowelAt = -1;
  if (/[aeiou][bcdfgklmnprstvz]es?$/.test(s)) {
    const match = s.match(/([aeiou])([bcdfgklmnprstvz])s?$/);
    if (match) longVowelAt = match.index ?? -1;
  }
  if (s.length > 2 && s.endsWith('e') && /[aeiou]/.test(s.slice(0, -1))) s = s.slice(0, -1);

  let out = '';
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    if (i === longVowelAt) { out += LONG[rest[0]]; i += 1; continue; }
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
      if (i === 0 && isVowelLetter(rest[1] ?? '')) out += 'j';
      else out += markStress ? 'aɪ' : 'i';
      i += 1;
      continue;
    }
    const pair = CONSONANTS.find(([spelling]) => rest.startsWith(spelling));
    if (pair) { out += pair[1]; i += pair[0].length; continue; }
    if (rest[0] === 'c') { out += /^[eiy]/.test(rest.slice(1)) ? 's' : 'k'; i += 1; continue; }
    if (rest[0] === 'g' && /^[eiy]/.test(rest.slice(1))) { out += 'dʒ'; i += 1; continue; }
    out += SINGLE[rest[0]] ?? '';
    i += 1;
  }
  return markStress ? `ˈ${out}` : out;
}

// "mel-KIZ-uh-dek" -> "melˈkɪzədek"
export function respellToIpa(respelling: string) {
  const syllables = respelling.split('-').map(part => part.trim()).filter(Boolean);
  if (!syllables.length) return '';
  const stressed = syllables.findIndex(syllable => /[A-Z]/.test(syllable));
  return syllables
    .map((syllable, index) => syllableToIpa(syllable, index === (stressed === -1 ? 0 : stressed)))
    .join('');
}