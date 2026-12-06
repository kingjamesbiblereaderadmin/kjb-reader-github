import React from 'react';

const SOURCES = [
  {
    title: 'Pure Cambridge Edition (PCE) of the King James Bible',
    url: null,
    body: 'The sole Bible-text corpus used to identify the names and archaic word forms being audited. No alternative Bible translations are used.',
  },
  {
    title: 'E. W. Bullinger — The Companion Bible, Appendix 52: Proper Names',
    url: 'https://berean-classroom.org/LIB_TCB_Appendices.pdf#page=188',
    body: 'Historical syllable divisions and stress guidance for difficult biblical proper names; Bullinger notes that original and established English pronunciations may differ.',
  },
  {
    title: 'Peter Oliver — The Scripture Lexicon (1797)',
    url: 'https://upload.wikimedia.org/wikipedia/commons/3/34/The_Scripture_lexicon%3B_or_a_dictionary_of_above_four_thousand_proper_names_of_persons_and_places%2C_mentioned_in_the_Bible_.._%28IA_scripturelexicon00oliviala%29.pdf',
    body: 'Public-domain Bible-name lexicon with syllable divisions and accent marks.',
  },
  {
    title: 'Henry Sweet — An Anglo-Saxon Primer (1892)',
    url: 'https://www.gutenberg.org/ebooks/34316',
    body: 'Public-domain historical-language and grammar reference for older English forms.',
  },
  {
    title: 'Henry Sweet — A Short Historical English Grammar',
    url: 'https://www.gutenberg.org/ebooks/19033',
    body: 'Historical English sound and grammar changes, including Early Modern English forms.',
  },
  {
    title: 'Noah Webster — An American Dictionary of the English Language (1828)',
    url: 'https://archive.org/details/americandictiona01websrich',
    body: 'Public-domain historical meanings, spelling and word history. American pronunciations are not treated as British pronunciation authority.',
  },
];

const Eyebrow = ({ children }) => (
  <p className="font-sans text-xs font-semibold text-foreground/70 uppercase tracking-wide mb-2.5">{children}</p>
);

export default function PronunciationSection() {
  return (
    <div>
      <Eyebrow>Open, public-domain historical references</Eyebrow>
      <ul className="space-y-2.5">
        {SOURCES.map((source) => (
          <li key={source.title} className="rounded-lg border border-border bg-card/60 px-3 py-2.5">
            <p className="font-sans text-sm font-semibold text-foreground leading-snug">
              {source.url ? <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{source.title}</a> : source.title}
            </p>
            <p className="font-sans text-xs text-muted-foreground leading-relaxed mt-1">{source.body}</p>
          </li>
        ))}
      </ul>
      <p className="font-sans text-xs text-muted-foreground leading-relaxed mt-3">
        Source policy: the PCE King James Bible is the only Bible-text corpus. No alternative translations, NET Bible, Thomas Nelson resources, Strong's numbering or commercial Bible-pronunciation services are used. Historical references guide pronunciation research only; uncertain entries remain unverified until individually reviewed.
      </p>
    </div>
  );
}
