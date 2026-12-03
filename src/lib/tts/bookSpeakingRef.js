// Playback identity is independent of page copies and repeated verse numbers.
export default function bookSpeakingRef(spokenAt, chapterKey) {
  if (!/^[A-Z0-9]+:\d+$/.test(chapterKey || '') || !spokenAt) return '';
  if (spokenAt === 'intro' || spokenAt === 'end') return `${chapterKey}:${spokenAt}`;
  const verse = spokenAt.match(/^\[data-fbv="(\d+)"\]$/);
  if (verse) return `${chapterKey}:${verse[1]}`;
  const heading = spokenAt.match(/^\[data-fb-heading="(\d+)"\]$/);
  if (heading) return `${chapterKey}:h${heading[1]}`;
  const section = spokenAt.match(/^\[data-fb-sec="(sub|col)"\]$/);
  return section ? `${chapterKey}:${section[1]}` : '';
}