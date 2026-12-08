import React from 'react';

// Where the pronunciations in the recorded library actually come from.
//
// The recorded clips are voiced by voiceToGithub -> speechText(), which applies
// hand-written respellings (base44/shared/speechText.ts), the context rules in
// base44/shared/heteronyms.ts, and the "-eth"/"-est" syllable breaks. Its IPA
// table is empty, so no recorded verse carries a dictionary transcription. The
// one place Wiktionary data reaches the recordings is the Psalm 119 stanza
// names (base44/shared/stanzaPronunciations.ts). This note states that plainly,
// because the reader has asked for Wiktionary throughout and needs to know
// which audio does and does not follow it.

const FROM_WIKTIONARY = [
  'The 22 Hebrew stanza names in Psalm 119, ALEPH through TAU. Each entry and its revision is cited on the Credits page.',
];

const NOT_FROM_WIKTIONARY = [
  '201 word respellings, such as Enos as EE-nos and Methuselah as muh-THYOO-zuh-luh.',
  '22 context rules for words the Authorised Version spells alike: read, lead, bow, sow, tear, wound, learned, blessed, cursed.',
  '154 written syllable breaks for -eth verbs, plus the general -eth and -est split.',
  'No dictionary IPA at all: the recorder’s IPA table is empty, so every other word is voiced from its letters or from the respellings above.',
];

export default function RecordingSourcesNote() {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4" aria-labelledby="kjb-sources-heading">
      <div className="space-y-1">
        <h2 id="kjb-sources-heading" className="text-base font-semibold">Pronunciation sources in the recorded library</h2>
        <p className="text-sm text-muted-foreground">
          Every verse recorded so far is voiced the same way, so this applies to the whole library, not to part of it.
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
        In short: only the Psalm 119 stanza names come from Wiktionary. Every other pronunciation in the recordings is KJB Reader’s own respelling, and any name outside the list is read off its letters.
      </p>
      <p className="text-sm text-muted-foreground">
        The in-app voice, used only for verses with no recording and currently switched off, holds 68 IPA pins written against the British entry on Wiktionary. Those are not used for the recorded library.
      </p>
    </section>
  );
}