// Pure SSML construction, shared by synthesis and the no-spend name audit.
const xmlEscape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
function ssmlBody(text: string, ipa: Record<string, string>) {
  // Match complete tokens, not pieces of a generated hyphenated respelling.
  // Otherwise a name's syllable such as "ben" can inherit another name's IPA.
  const re = /[A-Za-z]+(?:[-'][A-Za-z]+)*/g;
  let out = '';
  let last = 0;
  let match;
  while ((match = re.exec(text)) !== null) {
    const word = match[0];
    const possessive = word.match(/^(.+)('s)$/i);
    const wholeIpa = ipa[word.toLowerCase()];
    const rootIpa = possessive ? ipa[possessive[1].toLowerCase()] : undefined;
    // Keep the possessive inside the same phoneme as the name. A separate
    // </phoneme>'s can be read as the letter S instead of an English ending.
    const ending = rootIpa && /(?:s|z|ʃ|ʒ|tʃ|dʒ)$/.test(rootIpa) ? 'ɪz'
      : rootIpa && /(?:p|t|k|f|θ)$/.test(rootIpa) ? 's' : 'z';
    const said = wholeIpa || (rootIpa ? `${rootIpa}${ending}` : undefined);
    out += xmlEscape(text.slice(last, match.index));
    out += said ? `<phoneme alphabet="ipa" ph="${xmlEscape(said)}">${xmlEscape(word)}</phoneme>` : xmlEscape(word);
    last = match.index + word.length;
  }
  return out + xmlEscape(text.slice(last));
}

export function buildSsml(text: string, voice: string, ipa: Record<string, string> = {}) {
  return `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-GB'><voice name='${xmlEscape(voice)}'>${ssmlBody(text, ipa)}</voice></speak>`;
}