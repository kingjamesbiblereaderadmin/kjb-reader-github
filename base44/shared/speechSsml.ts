// Pure SSML construction, shared by synthesis and the no-spend name audit.
import { splitPossessive, possessiveIpa, POSSESSIVE_ROOT_IPA } from './speechPossessives.ts';
import { STANZA_PRONUNCIATIONS } from './stanzaPronunciations.ts';
const xmlEscape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
function ssmlBody(text: string, ipa: Record<string, string>) {
  // Match complete tokens, not pieces of a generated hyphenated respelling.
  // Otherwise a name's syllable such as "ben" can inherit another name's IPA.
  const re = /[A-Za-z]+(?:[-'][A-Za-z]+)*(?:(?<=[sS])'(?=\W|$))?/g;
  let out = '';
  let last = 0;
  let match;
  while ((match = re.exec(text)) !== null) {
    const word = match[0];
    const { root, suffix } = splitPossessive(word);
    const wholeIpa = ipa[word.toLowerCase()];
    const rootIpa = suffix ? ipa[root.toLowerCase()] || POSSESSIVE_ROOT_IPA[root.toLowerCase()] : undefined;
    const said = wholeIpa || (rootIpa ? possessiveIpa(rootIpa, suffix) : undefined);
    out += xmlEscape(text.slice(last, match.index));
    out += said ? `<phoneme alphabet="ipa" ph="${xmlEscape(said)}">${xmlEscape(word)}</phoneme>` : xmlEscape(word);
    last = match.index + word.length;
  }
  return out + xmlEscape(text.slice(last));
}

export function buildSsml(text: string, voice: string, ipa: Record<string, string> = {}) {
  const clean = text.replace(/[\u2018\u2019\u02BC]/g, "'");
  const key = clean.trim().toLowerCase();
  const stanza = Object.values(STANZA_PRONUNCIATIONS).find(entry => entry.spoken === key);
  // Standalone labels are one phonetic word, never individual letters or
  // separate syllable clips. A disclosed English-voice adaptation is kept
  // separate from its original Hebrew source IPA. Verses are untouched.
  const reading = stanza?.engineIpa || stanza?.ipa;
  const pins = reading ? { ...ipa, [key]: reading.replace(/\u0361/g, '').replace(/ɹ/g, 'r') } : ipa;
  return `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-GB'><voice name='${xmlEscape(voice)}'>${ssmlBody(clean, pins)}</voice></speak>`;
}