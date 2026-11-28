// The app footer's one shared preference, read by the phone's bottom nav, the
// desktop footer and the pages that reserve room for them. The footer starts
// as a thin strip at the foot of the screen and opens upwards on the first tap.
const KEY = 'kjb-footer-mode';
const MIGRATED = 'kjb-footer-thin-v1';

const MODES = ['two', 'one', 'bar'];

// Older builds treated the expanded one-row nav as the default and saved it,
// so phones kept showing a tall footer after the thin default shipped. Run
// once: unless the reader had deliberately opened the extra row ('two'), start
// thin. Anyone who then opens it gets their choice saved as before.
try {
  if (!localStorage.getItem(MIGRATED)) {
    localStorage.setItem(MIGRATED, '1');
    if (localStorage.getItem(KEY) !== 'two') localStorage.setItem(KEY, 'bar');
  }
} catch {}

export function readFooterMode() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'none') return 'bar';
    return MODES.includes(saved) ? saved : 'bar';
  } catch { return 'bar'; }
}

export function writeFooterMode(mode) {
  try { localStorage.setItem(KEY, mode); } catch {}
}