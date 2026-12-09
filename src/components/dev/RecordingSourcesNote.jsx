import React from 'react';

// Where the pronunciations in the recorded library actually come from.
//
// The recordings are voiced by voiceToGithub -> speechText() -> synthesizeSpeech().
// A word in either dictionary table keeps its printed spelling and travels as an
// IPA phoneme tag: Wiktionary first (wiktionaryIpa.ts), then Moby Pronunciator II
// (mobyIpa.ts, public domain). Everything else falls back to the app's own
// respellings in speechText.ts. The note states all three, because the reader
// asked for cited sources throughout and needs to know exactly how far they go.

const FROM_WIKTIONARY = [
  '18 corrected words, sent as the dictionary transcription itself: Baal, doth, ephod, hallowed, jubile, maketh, omer, Pharaoh, Phoebe, saith, selah, shew, shewn, shibboleth, Sinai, sojourn, sojourner, teraphim. Each one records the page and revision it came from.',
  'The 22 Hebrew stanza names in Psalm 119, ALEPH through TAU, with entry and revision cited on the Credits page.',
];

const FROM_MOBY = [
  '89 corrected words that Wiktionary has no English pronunciation for, including Enos (ˈiːnəs), Hezekiah, Nebuchadnezzar, Melchizedek, Jehoshaphat and Isaiah. Transcribed from Moby Pronunciator II, 177,267 entries, released into the public domain as Project Gutenberg eBook 3205.',
  '302 Old Testament names the app had never corrected by hand, such as Sennacherib, Belteshazzar, Ahithophel and the cities of the nations. They are now said from the dictionary instead of being guessed from their letters.',
  'New Testament names are not in that table. Jonas, Booz, Esaias, Elisabeth, Thamar and the rest are Greek forms of older names, so they are read as they are written, from their letters, rather than given the older name’s reading.',
  'Moby is an American database from 1993 whose proper-name entries came from an unproofed synthesiser-generated list, so it is corroboration and coverage rather than a guarantee. Entries where it is wrong or too American to follow are recorded with the reason and keep KJB Reader’s own respelling instead.',
];

const NOT_FROM_A_DICTIONARY = [
  'Around 95 corrected words that neither dictionary covers, including Methuselah, Zerubbabel, Gamaliel and Gerah. These keep KJB Reader’s own respelling, and each one is marked here rather than presented as cited.',
  '22 context rules for words the Authorised Version spells alike: read, lead, bow, sow, tear, wound, learned, blessed, cursed.',
  '154 written syllable breaks for -eth verbs, plus the general -eth and -est split.',
];

const Section = ({ title, lines }) => (
  <div className="space-y-1.5">
    <p className="text-sm font-medium">{title}</p>
    <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
      {lines.map((line) => <li key={line}>{line}</li>)}
    </ul>
  </div>
);

export default function RecordingSourcesNote() {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4" aria-labelledby="kjb-sources-heading">
      <div className="space-y-1">
        <h2 id="kjb-sources-heading" className="text-base font-semibold">Pronunciation sources in the recorded library</h2>
        <p className="text-sm text-muted-foreground">
          Pronunciation is not fully verified. Wiktionary is the primary cited source, but many names still use unverified dictionary fallbacks or app-written respellings. Scanning the whole Bible and finishing recordings are not substitutes for reviewing the actual audio.
        </p>
      </div>

      <Section title="From Wiktionary (Creative Commons, revision cited)" lines={FROM_WIKTIONARY} />
      <Section title="From Moby Pronunciator II (public domain)" lines={FROM_MOBY} />
      <Section title="Not from a dictionary" lines={NOT_FROM_A_DICTIONARY} />

      <p className="text-sm text-muted-foreground">
        The whole-name audit checks all 66 books, all 31,102 verses, book announcements and the printed opening and closing notes without generating audio. Existing recordings remain unchanged until corrections are reviewed and a new recording pass is explicitly started.
      </p>
    </section>
  );
}