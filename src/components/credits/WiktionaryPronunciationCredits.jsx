import React from 'react';
import { wiktionaryStanzaSources } from '@/components/credits/wiktionaryStanzaSources';

export default function WiktionaryPronunciationCredits() {
  return (
    <details className="mt-4 border-t border-border pt-4 text-sm font-sans">
      <summary className="cursor-pointer font-semibold text-foreground">Psalm 119 stanza headings &amp; other pronunciation sources</summary>
      <div className="mt-3 space-y-3 text-muted-foreground leading-relaxed">
        <p>These references cover the 22 Hebrew-letter names used as stanza headings in Psalm 119, as well as separate proper-name guidance such as “Sinai”. The list is not limited to Psalm 119, and it is not a claim that every word in the Bible has a verified dictionary pronunciation.</p>\n        <p>Adapted from Wiktionary contributors, checked 8 and 9 December 2026. Wiktionary is the only dictionary source used for these letter names. Each link opens the exact revision consulted, with contributor history available there.</p>
        <p>The IPA below is transcribed from the linked entries; where an entry carries none, that is stated. CHETH, TETH and SAMECH have no English IPA, so the matching Modern Israeli Hebrew letter-name nouns are cited beside them, not individual consonant sounds, unrelated Hebrew words or claimed Biblical-era pronunciations. Unlabelled English IPA is not claimed as verified Received Pronunciation.</p>
        <p>Each name is spoken as the printed English letter name, never as a Hebrew word that would sound like a different name: CHETH is said “keth” and TETH “teth”, keeping the -th ending the KJB prints, although the Hebrew source ends in /t/. Where no English IPA is cited, the “spoken” reading shown below is an app-authored English phone string, not a dictionary transcription, and its recordings are not listening-verified.</p>
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {wiktionaryStanzaSources.map(([label, entry, revision, ipa, language = 'English', variety, spokenIpa, hebrew]) => (
            <li key={label}>
              <a href={`https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(entry)}&oldid=${revision}#${language}`} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                <span className="notranslate" translate="no">{label} ({entry})</span>
              </a>
              {ipa ? <span className="notranslate" translate="no"> /{ipa}/</span> : <span> : no IPA in this entry</span>}
              {variety && <span> ({variety} {language})</span>}
              {spokenIpa && spokenIpa !== ipa && <span className="notranslate" translate="no">, spoken /{spokenIpa}/</span>}
              {hebrew && (
                <span>
                  , Hebrew letter name{' '}
                  <a href={`https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(hebrew.entry)}&oldid=${hebrew.revision}#Hebrew`} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                    <span className="notranslate" translate="no">{hebrew.entry} /{hebrew.ipa}/</span>
                  </a>
                </span>
              )}
            </li>
          ))}
        </ul>
        <p>Sinai is also sent as a whole-word IPA instruction, /ˈsaɪˌnaɪ/, from Wiktionary’s <a href="https://en.wiktionary.org/w/index.php?title=Sinai&oldid=93795786#English" target="_blank" rel="noopener noreferrer" className="text-primary underline">Sinai entry, revision 93795786</a>, checked 9 December 2026. This replaces the app’s earlier guessed respelling.</p>
        <p>The printed KJB spellings remain unchanged. Their correspondence to Wiktionary letter names follows its <a href="https://en.wiktionary.org/w/index.php?title=Appendix%3AHebrew_alphabet&oldid=87851183" target="_blank" rel="noopener noreferrer" className="text-primary underline">Hebrew alphabet appendix</a>; variant spelling and IPA-to-speech adaptation are changes made by KJB Reader.</p>
        <p>The reproduced IPA and adaptations are credited to Wiktionary contributors and shared under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="license noopener noreferrer" className="text-primary underline">Creative Commons Attribution-ShareAlike 4.0</a>. This attribution does not imply endorsement.</p>
      </div>
    </details>
  );
}