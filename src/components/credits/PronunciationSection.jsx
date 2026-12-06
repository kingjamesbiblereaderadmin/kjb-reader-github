import React from 'react';

const SOURCE = {
  title: 'Cambridge Dictionary — UK English',
  url: 'https://dictionary.cambridge.org/dictionary/english/',
  body: 'The sole external pronunciation reference for British-English IPA, syllable stress and spoken forms. If Cambridge has no entry for a biblical name or archaic form, KJB Reader marks it unverified rather than borrowing from another source or guessing.',
};

export default function PronunciationSection() {
  return (
    <div>
      <p className="font-sans text-xs font-semibold text-foreground/70 uppercase tracking-wide mb-2.5">Single pronunciation authority</p>
      <div className="rounded-lg border border-border bg-card/60 px-3 py-2.5">
        <p className="font-sans text-sm font-semibold text-foreground leading-snug">
          <a href={SOURCE.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{SOURCE.title}</a>
        </p>
        <p className="font-sans text-xs text-muted-foreground leading-relaxed mt-1">{SOURCE.body}</p>
      </div>
      <p className="font-sans text-xs text-muted-foreground leading-relaxed mt-3">
        The Pure Cambridge Edition (PCE) of the King James Bible remains the sole Bible-text authority for spellings and context. Cambridge Dictionary is freely accessible but proprietary, not open-source or public-domain. No other dictionaries, Bible translations, NET Bible, Thomas Nelson resources, Strong's numbering or commercial pronunciation services are used.
      </p>
    </div>
  );
}
