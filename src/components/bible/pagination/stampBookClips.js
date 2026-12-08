// Stamp static, full references BEFORE splitting columns. Clones and verse
// tails then retain their real chapter even when shown beside another chapter.
export default function stampBookClips(source) {
  for (const passage of source.children) {
    const key = passage.dataset.fbCurrent || passage.dataset.fbNext;
    if (!/^[A-Z0-9]+:\d+$/.test(key || '')) continue;
    for (const verse of passage.querySelectorAll('[data-fbv], [data-fbv-tail]')) {
      verse.dataset.fbClip = `${key}:${verse.dataset.fbv ?? verse.dataset.fbvTail}`;
    }
    for (const paragraph of passage.querySelectorAll('.kjb-fb-verse')) {
      const refs = new Set([...paragraph.querySelectorAll('[data-fbv], [data-fbv-tail]')].map((el) => el.dataset.fbClip));
      if (refs.size === 1) paragraph.dataset.fbClip = [...refs][0];
      else delete paragraph.dataset.fbClip;
    }
    for (const [selector, suffix] of [
      ['[data-fb-sec="head"]', 'intro'], ['[data-fb-sec="sub"]', 'sub'],
      ['[data-fb-sec="col"]', 'col'], ['.kjb-fb-endmark', 'end'],
    ]) passage.querySelectorAll(selector).forEach((el) => { el.dataset.fbClip = `${key}:${suffix}`; });
    passage.querySelectorAll('[data-fb-heading]').forEach((el) => {
      el.dataset.fbClip = `${key}:h${el.dataset.fbHeading}`;
    });
  }
}