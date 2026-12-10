import bookSpeakingRef from '@/lib/tts/bookSpeakingRef';

// Heading and note paint only. Verses use the independent rectangle plane,
// whose full-height border cannot fragment with inline text or a floated cap.
export default function bookSpeakingStyles(spokenAt, chapterKey) {
  const ref = bookSpeakingRef(spokenAt, chapterKey);
  // Verse paint belongs to the independent per-column rectangle layer. Leaving
  // an inline wash here would reintroduce stepped edges and a cap-height rule.
  if (!ref || /:\d+$/.test(ref)) return '';
  const clip = `[data-fb-clip="${ref}"]`;
  const exclusions = ':not([data-fb-previous] *, [data-fb-next] *, [aria-hidden="true"] *)';
  const owner = `.kjb-flipbook ${clip}${exclusions}:not(${clip} ${clip})`;

  // The chapter announcement washes the printed title and chapter line as whole
  // blocks, never the inline spans inside them. Only a block is painted as one
  // box; an inline span is a run, painted below.
  // A front-matter cover page (`.kjb-fb-titlewrap`) is never painted: its paper
  // is wider than the text column and runs on under the right-hand tool rail, so
  // a wash on it both spilled into the tools and lit the facing title page up
  // while the text beside it was being read.
  const targets = spokenAt === 'intro'
    ? [`${owner} .kjb-fb-title`, `${owner} .kjb-fb-chapter`]
    : [`${owner}:not(span):not(.kjb-fb-para)`];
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
    ${owner} ${clip},
    ${owner} .kjb-verse-text, ${owner} .kjb-fb-dropcap-group,
    ${owner} .kjb-fb-dropcap, ${owner} mark { background: transparent !important; color: inherit; }
  `;
}