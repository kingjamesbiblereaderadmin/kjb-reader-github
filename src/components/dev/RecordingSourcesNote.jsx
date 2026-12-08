import React from 'react';

// Where the pronunciations in the recorded library actually come from.
//
// The recordings are voiced by voiceToGithub -> speechText() -> synthesizeSpeech().
// Words Wiktionary gives a pronunciation for travel as an IPA phoneme tag, from
// base44/shared/wiktionaryIpa.ts (entry and revision recorded). Words it has no
// pronunciation for fall back to the app's own respellings in speechText.ts.
// The note states both, because the reader asked for Wiktionary throughout and
// needs to know exactly how far that reaches.

const FROM_WIKTIONARY = [
  '17 corrected words, sent as the dictionary transcription itself: Baal, doth, ephod, hallowed, jubile, maketh, omer, Pharaoh, Phoebe, saith, selah, shew, shewn, shibboleth, sojourn, sojourner, teraphim. Each one records the page and revision it came from.',
  'The 22 Hebrew stanza names in Psalm 119, ALEPH through TAU, with entry and revision cited on the Credits page.',
];

const NOT_FROM_WIKTIONARY = [
  '204 of the 221 corrected words, including Enos and Methuselah. Their Wiktionary entries exist but give no English pronunciation, which was checked at a named revision: Enos (revision 96194133) has no pronunciation section at all, and Methuselah (revision 95938488) has only the marker for a pronunciation still wanted. Those keep KJB Reader’s own respelling.',
  '22 context rules for words the Authorised Version spells alike: read, lead, bow, sow, tear, wound, learned, blessed, cursed.',
  '154 written syllable breaks for -eth verbs, plus the general -eth and -est split.',
];

export default function RecordingSourcesNote() {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4" aria-labelledby="kjb-sources-heading">
      <div className="space-y-1">
        <h2 id="kjb-sources-heading" className="text-base font-semibold">Pronunciation sources in the recorded library</h2>
        <p className="text-sm text-muted-foreground">
          Wiktionary is now the first source. Where it has a pronunciation, that is what the voice says; where it has none, the app’s own respelling is used and listed as such below.
        </p>
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-medium">From Wiktionary</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {FROM_WIKTIONARY.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-medium">Not from Wiktionary</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {NOT_FROM_WIKTIONARY.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </div>

      <p className="text-sm text-muted-foreground">
        Clips already recorded keep the audio they were made with. The Wiktionary values apply to every clip made from now on, and any earlier verse can be re-voiced on its own when it is fixed.
      </p>
    </section>
  );
}