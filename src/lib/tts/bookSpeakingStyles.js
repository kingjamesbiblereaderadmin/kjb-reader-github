import bookSpeakingRef from '@/lib/tts/bookSpeakingRef';

// One replaceable rule, outside the paginated scripture. No playback colour
// lives on a verse or in a carried page: only this exact reference can paint.
export default function bookSpeakingStyles(spokenAt, chapterKey) {
  const ref = bookSpeakingRef(spokenAt, chapterKey);
  if (!ref) return '';
  const exclusions = ':not([data-fb-previous] *, [data-fb-next] *, [aria-hidden="true"] *)';
  const owner = `.kjb-flipbook [data-fb-clip="${ref}"]${exclusions}:not([data-fb-clip="${ref}"] [data-fb-clip="${ref}"])`;
  const targets = spokenAt === 'intro'
    ? [`${owner} .kjb-fb-heading-text`, `.kjb-flipbook .kjb-fb-titlewrap${exclusions}`] : [owner];
  const paint = targets.map((selector) => `${selector}:not([data-kjb-measured-speaking], [data-kjb-measured-speaking] *)`);
  const note = /:(sub|col)$/.test(ref);
  const heading = /:(h\d+|end)$/.test(ref);
  return `
    ${paint.join(', ')} { background-color: hsl(var(--accent) / ${note ? '0.14' : heading ? '0.22' : '0.10'}) !important; box-shadow: none; border-radius: 0.15rem; }
    ${paint.map((selector) => `.dark ${selector}`).join(', ')} { background-color: hsl(var(--accent) / ${note ? '0.34' : heading ? '0.42' : '0.28'}) !important; }
    ${owner} [data-fb-clip="${ref}"],
    ${owner} .kjb-verse-text, ${owner} .kjb-fb-dropcap-group,
    ${owner} .kjb-fb-dropcap, ${owner} mark { background: transparent !important; color: inherit; }
    .kjb-flipbook .kjb-dropcap-playback-layer[data-kjb-playback-ref="${ref}"] { display: block; }
  `;
}