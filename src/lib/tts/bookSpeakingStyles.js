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
  // measured page. It is painted as one flush shape instead: the tint is mixed
  // with the paper, so the line fragments can overlap enough to meet with no
  // seam, no darker patch where two of them touch, and no rounded corner of its
  // own on any line.
  const run = `.kjb-flipbook .kjb-fb-verse:not(${clip}) span${clip}${exclusions}`;
  // A title page's paper is wider than the text column, so it runs on under the
  // right-hand tool rail. A wash painted across the whole wrapper therefore lit
  // the rail up as well. The band is drawn as a sized layer that stops short of
  // the rail, so the wash stays on the paper's own side of the tools.
  const titlePage = `.kjb-flipbook .kjb-fb-titlewrap${exclusions}`;
  // The chapter announcement washes the printed title and chapter line as whole
  // blocks, never the inline spans inside them. Only a block is painted as one
  // box; an inline span is a run, painted below.
  const targets = spokenAt === 'intro'
    ? [`${owner} .kjb-fb-title`, `${owner} .kjb-fb-chapter`, `.kjb-flipbook .kjb-fb-titlewrap${exclusions}`]
    : [`${owner}:not(span)`];
  const paint = targets.map((selector) => `${selector}:not([data-kjb-measured-speaking], [data-kjb-measured-speaking] *)`);
  const note = /:(sub|col)$/.test(ref);
  const heading = /:(h\d+|end)$/.test(ref);
  const pct = note ? 14 : heading ? 22 : 10;
  const darkPct = note ? 34 : heading ? 42 : 28;
  const shade = (pct / 100).toFixed(2);
  const darkShade = (darkPct / 100).toFixed(2);
  // Opaque, so overlapping fragments paint the same colour instead of stacking.
  const flush = (percent) => `color-mix(in srgb, hsl(var(--accent)) ${percent}%, var(--fb-paper))`;
  const darkPaint = paint.map((selector) => `.dark ${selector}`).join(', ');
  return `
    ${paint.join(', ')} { background-color: hsl(var(--accent) / ${shade}) !important; background-color: ${flush(pct)} !important; background-image: var(--kjb-speaking-rule) !important; box-shadow: inset 3px 0 0 hsl(var(--accent)); border-radius: 0; -webkit-box-decoration-break: slice !important; box-decoration-break: slice !important; }
    ${darkPaint} { background-color: hsl(var(--accent) / ${darkShade}) !important; background-color: ${flush(darkPct)} !important; box-shadow: inset 4px 0 0 hsl(var(--accent)); }
    ${titlePage} { background-color: transparent !important; background-image: var(--kjb-speaking-rule), linear-gradient(${flush(pct)}, ${flush(pct)}) !important; background-repeat: no-repeat, no-repeat !important; background-size: 100% 100%, calc(100% - 48px) 100% !important; background-position: left top, left top !important; box-shadow: none !important; }
    .dark ${titlePage} { background-image: var(--kjb-speaking-rule), linear-gradient(${flush(darkPct)}, ${flush(darkPct)}) !important; }
    ${run} { background-color: hsl(var(--accent) / ${shade}) !important; background-color: ${flush(pct)} !important; padding-block: 0.3em; box-shadow: none !important; border-radius: 0 !important; -webkit-box-decoration-break: clone !important; box-decoration-break: clone !important; }
    .dark ${run} { background-color: hsl(var(--accent) / ${darkShade}) !important; background-color: ${flush(darkPct)} !important; }
    ${run} .kjb-fb-dropcap-group { background-color: hsl(var(--accent) / ${shade}) !important; background-color: ${flush(pct)} !important; background-image: var(--kjb-speaking-rule) !important; padding-block: 0.3em; margin-block: -0.3em; border-radius: 0; }
    .dark ${run} .kjb-fb-dropcap-group { background-color: hsl(var(--accent) / ${darkShade}) !important; background-color: ${flush(darkPct)} !important; }
    ${owner}.kjb-fb-para { padding-block: 0.25em !important; margin-block: -0.25em !important; }
    ${run} .kjb-verse-text, ${run} .kjb-fb-dropcap, ${run} mark { background: transparent !important; color: inherit; }
    ${owner} ${clip},
    ${owner} .kjb-verse-text, ${owner} .kjb-fb-dropcap-group,
    ${owner} .kjb-fb-dropcap, ${owner} mark { background: transparent !important; color: inherit; }
  `;
}