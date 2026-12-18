// Pure SSML construction, shared by synthesis and the no-spend name audit.
import { splitPossessive, possessiveIpa, POSSESSIVE_ROOT_IPA } from './speechPossessives.ts';
import { STANZA_PRONUNCIATIONS } from './stanzaPronunciations.ts';
import { LIVE_ADJECTIVE_IPA, LIVE_ADJECTIVE_SPOKEN } from './liveAdjectiveRepair.ts';
import { isOriginalCalveWord } from './calveFamilyOriginal.ts';
import { approvedIpaFor, isApprovedWord } from './approvedContextSsml.ts';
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
    const lower = word.toLowerCase();
    // A compound name ("Kirjath-jearim", "Beth-el", "Ezion-gaber") is pinned
    // under its joined spelling, so looking it up as printed missed the reading
    // and the voice read each half off its letters ("JEER-im").
    const direct = approvedIpaFor(lower, text.slice(0, match.index), text.slice(match.index + word.length));
    const wholeIpa = isApprovedWord(lower) ? direct : (lower === LIVE_ADJECTIVE_SPOKEN ? LIVE_ADJECTIVE_IPA : (ipa[lower] || (lower.includes('-') ? ipa[lower.replace(/-/g, '')] : undefined)));
    const rootIpa = suffix ? ipa[root.toLowerCase()] || POSSESSIVE_ROOT_IPA[root.toLowerCase()] : undefined;
    const said = isApprovedWord(lower) ? direct : (isOriginalCalveWord(root) ? undefined : (wholeIpa || (rootIpa ? possessiveIpa(rootIpa, suffix) : undefined)));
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
  // separate syllable clips, and always the printed English name.
  const reading = stanza?.spokenIpa || stanza?.ipa;
  const pins = reading ? { ...ipa, [key]: reading.replace(/\u0361/g, '').replace(/ɹ/g, 'r') } : ipa;
  return `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-GB'><voice name='${xmlEscape(voice)}'>${ssmlBody(clean, pins)}</voice></speak>`;
}