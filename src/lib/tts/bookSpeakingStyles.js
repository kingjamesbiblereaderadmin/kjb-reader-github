import bookSpeakingRef from '@/lib/tts/bookSpeakingRef';

// One replaceable rule, outside the paginated scripture. No playback colour
// lives on a verse or in a carried page: only this exact reference can paint.
//
// The wash always lands on a BLOCK — the verse's own printed paragraph, the
// book title, the chapter line, a note — so the number, the drop cap and every
// line share one continuous band. An inline span painted with the book's
// cloned decoration broke into a separate bar on each line, which is what made
// a heading or a drop-cap verse look striped.
export default function bookSpeakingStyles(spokenAt, chapterKey) {
  const ref = bookSpeakingRef(spokenAt, chapterKey);
  if (!ref) return '';
  const clip = `[data-fb-clip="${ref}"]`;
  const exclusions = ':not([data-fb-previous] *, [data-fb-next] *, [aria-hidden="true"] *)';
  const owner = `.kjb-flipbook ${clip}${exclusions}:not(${clip} ${clip})`;
  // The chapter announcement washes the printed title and chapter line as whole
  // blocks, never the inline spans inside them.
  const targets = spokenAt === 'intro'
    ? [`${owner} .kjb-fb-title`, `${owner} .kjb-fb-chapter`, `.kjb-flipbook .kjb-fb-titlewrap${exclusions}`]
    : [owner];
  const paint = targets.map((selector) => `${selector}:not([data-kjb-measured-speaking], [data-kjb-measured-speaking] *)`);
  const note = /:(sub|col)$/.test(ref);
  const heading = /:(h\d+|end)$/.test(ref);
  return `
    ${paint.join(', ')} { background-color: hsl(var(--accent) / ${note ? '0.14' : heading ? '0.22' : '0.10'}) !important; box-shadow: inset 3px 0 0 hsl(var(--accent)); border-radius: 0.15rem; -webkit-box-decoration-break: slice !important; box-decoration-break: slice !important; }
    ${paint.map((selector) => `.dark ${selector}`).join(', ')} { background-color: hsl(var(--accent) / ${note ? '0.34' : heading ? '0.42' : '0.28'}) !important; box-shadow: inset 4px 0 0 hsl(var(--accent)); }
    ${owner} ${clip},
    ${owner} .kjb-verse-text, ${owner} .kjb-fb-dropcap-group,
    ${owner} .kjb-fb-dropcap, ${owner} mark { background: transparent !important; color: inherit; }
  `;
}