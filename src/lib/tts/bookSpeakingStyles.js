import bookSpeakingRef from '@/lib/tts/bookSpeakingRef';

// One replaceable rule, outside the paginated scripture. No playback colour
// lives on a verse or in a carried page: only this exact reference can paint.
//
// The wash always lands on a BLOCK where it can — the verse's own printed
// paragraph, the book title, the chapter line, a note — so the number, the drop
// cap and every line share one continuous band with the same left rule the Read
// view draws.
export default function bookSpeakingStyles(spokenAt, chapterKey) {
  const ref = bookSpeakingRef(spokenAt, chapterKey);
  if (!ref) return '';
  const clip = `[data-fb-clip="${ref}"]`;
  const exclusions = ':not([data-fb-previous] *, [data-fb-next] *, [aria-hidden="true"] *)';
  const owner = `.kjb-flipbook ${clip}${exclusions}:not(${clip} ${clip})`;
  // Paragraph mode: a verse printed in the middle of a shared paragraph is an
  // inline run, and it cannot be turned into a box without reflowing the
  // measured page. It is painted as one continuous band instead: each line
  // fragment is grown by the half-leading on both sides (clone repeats that
  // growth on every fragment) so consecutive lines touch and the leading never
  // shows through between them.
  const run = `.kjb-flipbook .kjb-fb-verse:not(${clip}) span${clip}${exclusions}`;
  // The chapter announcement washes the printed title and chapter line as whole
  // blocks, never the inline spans inside them. Only a block is painted as one
  // box; an inline span is a run, painted below.
  const targets = spokenAt === 'intro'
    ? [`${owner} .kjb-fb-title`, `${owner} .kjb-fb-chapter`, `.kjb-flipbook .kjb-fb-titlewrap${exclusions}`]
    : [`${owner}:not(span)`];
  const paint = targets.map((selector) => `${selector}:not([data-kjb-measured-speaking], [data-kjb-measured-speaking] *)`);
  const note = /:(sub|col)$/.test(ref);
  const heading = /:(h\d+|end)$/.test(ref);
  const shade = note ? '0.14' : heading ? '0.22' : '0.10';
  const darkShade = note ? '0.34' : heading ? '0.42' : '0.28';
  const darkPaint = paint.map((selector) => `.dark ${selector}`).join(', ');
  return `
    ${paint.join(', ')} { background-color: hsl(var(--accent) / ${shade}) !important; box-shadow: inset 3px 0 0 hsl(var(--accent)); border-radius: 0.15rem; -webkit-box-decoration-break: slice !important; box-decoration-break: slice !important; }
    ${darkPaint} { background-color: hsl(var(--accent) / ${darkShade}) !important; box-shadow: inset 4px 0 0 hsl(var(--accent)); }
    ${run} { background-color: hsl(var(--accent) / ${shade}) !important; padding-block: 0.5em; box-shadow: none !important; border-radius: 0.15rem; -webkit-box-decoration-break: clone !important; box-decoration-break: clone !important; }
    .dark ${run} { background-color: hsl(var(--accent) / ${darkShade}) !important; }
    ${run} .kjb-fb-dropcap-group { background-color: hsl(var(--accent) / ${shade}) !important; box-shadow: inset 3px 0 0 hsl(var(--accent)); border-radius: 0.15rem; }
    .dark ${run} .kjb-fb-dropcap-group { background-color: hsl(var(--accent) / ${darkShade}) !important; box-shadow: inset 4px 0 0 hsl(var(--accent)); }
    ${run} .kjb-verse-text, ${run} .kjb-fb-dropcap, ${run} mark { background: transparent !important; color: inherit; }
    ${owner} ${clip},
    ${owner} .kjb-verse-text, ${owner} .kjb-fb-dropcap-group,
    ${owner} .kjb-fb-dropcap, ${owner} mark { background: transparent !important; color: inherit; }
  `;
}