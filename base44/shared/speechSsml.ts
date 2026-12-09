// Pure SSML construction, shared by synthesis and the no-spend name audit.
const xmlEscape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const escapeRe = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function ssmlBody(text: string, ipa: Record<string, string>) {
  const words = Object.keys(ipa || {}).sort((a, b) => b.length - a.length);
  if (!words.length) return xmlEscape(text);
  const re = new RegExp(`\\b(${words.map(escapeRe).join('|')})\\b`, 'gi');
  let out = '';
  let last = 0;
  let match;
  while ((match = re.exec(text)) !== null) {
    out += xmlEscape(text.slice(last, match.index));
    out += `<phoneme alphabet="ipa" ph="${xmlEscape(ipa[match[0].toLowerCase()])}">${xmlEscape(match[0])}</phoneme>`;
    last = match.index + match[0].length;
  }
  return out + xmlEscape(text.slice(last));
}

export function buildSsml(text: string, voice: string, ipa: Record<string, string> = {}) {
  return `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-GB'><voice name='${xmlEscape(voice)}'>${ssmlBody(text, ipa)}</voice></speak>`;
}