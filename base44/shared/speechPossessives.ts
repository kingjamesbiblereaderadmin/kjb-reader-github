// Inflection only, not a name-pronunciation generator.
export function splitPossessive(word) {
  const match = word.match(/^(.+?)('s|(?<=s)')$/i);
  return match ? { root: match[1], suffix: match[2].toLowerCase() } : { root: word, suffix: '' };
}
export function possessiveIpa(ipa, suffix) {
  if (suffix !== "'s") return ipa; // Jesus', Moses', kings': no second S.
  return ipa + (/(?:s|z|ʃ|ʒ|tʃ|dʒ)$/.test(ipa) ? 'ɪz' : /(?:p|t|k|f|θ)$/.test(ipa) ? 's' : 'z');
}
export function possessiveRespelling(reading, suffix) {
  if (suffix !== "'s") return reading;
  // Attach the English ending to the final syllable, never "name + letter S".
  return reading + (/(?:s|z|sh|zh|ch|j)$/.test(reading) ? 'iz' : /(?:p|t|k|f|th)$/.test(reading) ? 's' : 'z');
}
// Ordinary words do not need their own pronunciation pins, but their possessive
// forms get one atomic phoneme so capitalization/apostrophe markup cannot split S.
export const POSSESSIVE_ROOT_IPA = {
  lord: 'lɔːd', god: 'ɡɒd', king: 'kɪŋ', wife: 'waɪf', man: 'mæn', men: 'men',
  father: 'ˈfɑːðə', mother: 'ˈmʌðə', brother: 'ˈbrʌðə', master: 'ˈmɑːstə',
  servant: 'ˈsɜːvənt', priest: 'priːst', son: 'sʌn', daughter: 'ˈdɔːtə',
  child: 'tʃaɪld', children: 'ˈtʃɪldrən', neighbour: 'ˈneɪbə', name: 'neɪm',
  jesus: 'ˈdʒiːzəs', moses: 'ˈməʊzɪz', christ: 'kraɪst', aaron: 'ˈeərən',
  abraham: 'ˈeɪbrəhæm', isaac: 'ˈaɪzək', jacob: 'ˈdʒeɪkəb', david: 'ˈdeɪvɪd',
  joseph: 'ˈdʒəʊzɪf', saul: 'sɔːl', noah: 'ˈnəʊə',
};