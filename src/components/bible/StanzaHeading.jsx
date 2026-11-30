import React, { useMemo } from 'react';
import useActiveStanza from '@/hooks/useActiveStanza';
import { useSpeaking } from '@/lib/tts/speaking';

// The Hebrew stanza name printed with the chapter number (Psalm 119's ALEPH,
// BETH, GIMEL…). It names the stanza the reader is in, and changes only once
// that stanza's printed name has scrolled up behind the band, so the name is
// never shown twice at once. Its own state lives here, so following the page
// never re-renders the chapter's verses.
export default function StanzaHeading({ stanzas, fontFamily, zoomLevel, columnMode = false }) {
  const { active, columns } = useActiveStanza(stanzas, columnMode);
  const spoken = useSpeaking();

  const current = useMemo(() => {
    if (!stanzas.length) return null;
    let found = stanzas[0];
    for (const s of stanzas) if (active != null && s.verse <= active) found = s;
    return found;
  }, [stanzas, active]);

  if (!current) return null;

  const name = (stanza, key) => {
    if (!stanza) return <p key={key} aria-hidden="true" />;
    // The name being read is washed here as well as in the text: once its printed
    // copy has scrolled up behind the band, this is the only one on screen.
    const reading = !!spoken && spoken.kind === 'heading' && Number(spoken.verse) === stanza.verse;
    return (
      <p
        key={key}
        data-kjb-stanza={stanza.verse}
        data-kjb-speaking={reading ? 'true' : undefined}
        className={`notranslate kjb-stanza-heading font-bold text-foreground select-none not-italic tracking-wide mt-1 ${fontFamily === 'cursive' ? 'cursive-em-style' : 'font-serif'}`}
        style={{ fontSize: `${zoomLevel / 100 * 1.2}rem` }}
      >
        {String(stanza.heading).toUpperCase()}
      </p>
    );
  };

  // Two columns: each gets the name of the stanza it is showing.
  if (columnMode && columns) {
    const find = (verse) => stanzas.find((s) => s.verse === verse) || null;
    return (
      <div className="grid grid-cols-2 text-center print:hidden">
        {name(find(columns.left), 'left')}
        {name(find(columns.right), 'right')}
      </div>
    );
  }

  return name(current, 'single');
}
