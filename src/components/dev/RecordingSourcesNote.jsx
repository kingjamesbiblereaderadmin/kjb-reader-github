import React from 'react';

// Where the pronunciations in the recorded library actually come from.
//
// The recordings are voiced by voiceToGithub -> speechText() -> synthesizeSpeech().
// New dictionary-backed inputs use Wiktionary only. Unverified app-authored
// fallbacks and historical recordings are described separately, not approved.

const FROM_WIKTIONARY = [
  '180 additional name readings now use English IPA from inspected Wiktionary entries, each with a permanent revision. British/RP and unlabelled English are distinguished.',
  'The existing individually cited corrected words and archaic-word entries remain attributed to Wiktionary. A citation alone does not verify every grammatical sense or the resulting recording.',
  '19 of the 22 Psalm 119 stanza names have cited English IPA. CHETH, TETH and SAMECH have none in their English entries, so matching Modern Israeli Hebrew letter-name nouns are cited beside them; those are not presented as sourced English or Biblical-era pronunciations.',
];



const NOT_FROM_A_DICTIONARY = [
  'Where Wiktionary supplies no usable English pronunciation, app-authored IPA, respellings or voice defaults remain unverified. No other external dictionary supplies new speech inputs.',
  'Every stanza name is spoken as the printed English name, so a listener hears the letter rather than a Hebrew word that sounds like a different name: CHETH is said “keth” and TETH “teth”, keeping the -th the KJB prints even though the Hebrew source ends in /t/. The four readings without English IPA use app-authored English phone strings, not dictionary quotations.',
  'Context rules select grammatical senses, including read, lead, bow, sow, tear, wound, learned, blessed and cursed. These rules are app logic, not dictionary quotations.',
  'Moby readings are excluded from new speech inputs. Historical recordings may still contain them until the replacement pass actually finishes.',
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
          Wiktionary is the only external dictionary used for new speech inputs. Pronunciation is not fully verified: missing English entries, app-authored fallbacks and contextual review remain clearly separate from sourced readings.
        </p>
      </div>

      <Section title="From Wiktionary (Creative Commons, revision cited)" lines={FROM_WIKTIONARY} />
      <Section title="Not from a dictionary" lines={NOT_FROM_A_DICTIONARY} />

      <p className="text-sm text-muted-foreground">
        The whole-name audit includes all 66 books, all 31,102 verses, book announcements and the printed opening and closing notes. Updated inputs are queued as replacement recordings, not presented as completed audio.
      </p>
    </section>
  );
}