// Compare exact expected takes. Neither duplicate rows nor an older revision
// can satisfy a missing correction. Every query is bounded and paginated.
export async function recordingCoverage(db, targets) {
  const candidates = Array.from(new Map(targets.map(item => [item.expected, item])).values());
  const found = new Map();
  for (let at = 0; at < candidates.length; at += 400) {
    let cursor;
    do {
      const refs = candidates.slice(at, at + 400).map(item => item.expected);
      const page = await db.entities.TtsClip.filter({
        voice: 'en-GB-RyanNeural', ref: { $in: refs },
      }, { limit: 500, sort: '-updated_date', cursor });
      for (const row of page.items || page) {
        if (/^https:\/\//.test(row.url || '') && !found.has(row.ref)) found.set(row.ref, row);
      }
      cursor = page.has_more ? page.next_cursor : null;
    } while (cursor);
  }
  const pending = candidates.filter(item => !found.has(item.expected));
  const latestByBook = {};
  let untimed = 0;
  for (const item of candidates) {
    const row = found.get(item.expected);
    if (!row) continue;
    if (row.timing_version !== 1) untimed += 1;
    const book = item.ref.split(':')[0];
    const stamp = row.updated_date || row.created_date;
    if (/^\d+$/.test(item.ref.split(':')[2]) && stamp && (!latestByBook[book] || stamp > latestByBook[book])) latestByBook[book] = stamp;
  }
  return { total: candidates.length, pending, untimed, latestByBook, complete: pending.length === 0 };
}