import React from 'react';
import { wiktionaryStanzaSources } from '@/components/credits/wiktionaryStanzaSources';

export default function WiktionaryPronunciationCredits() {
  return (
    <details className="mt-4 border-t border-border pt-4 text-sm font-sans">
      <summary className="cursor-pointer font-semibold text-foreground">Psalm 119 pronunciation sources</summary>
      <div className="mt-3 space-y-3 text-muted-foreground leading-relaxed">
        <p>Adapted from Wiktionary contributors, checked 8 and 9 December 2026. Wiktionary is the only dictionary source used for these letter names. Each link opens the exact revision consulted, with contributor history available there.</p>
        <p>The source IPA below is transcribed from the linked entries. Nineteen readings use English entries. CHETH, TETH and SAMECH use matching Modern Israeli Hebrew letter-name nouns, not individual consonant sounds, unrelated Hebrew words or claimed Biblical-era pronunciations. Unlabelled English IPA is not claimed as verified Received Pronunciation.</p>
        <p>The English narrator reads each name as one word. Its sound set cannot reproduce every Hebrew sound, so those three readings use clearly identified English-voice adaptations: the Hebrew guttural is approximated by a hard k, with the nearest available English vowels. The original Hebrew IPA remains unchanged below; these adaptations are not exact Hebrew pronunciation or independently verified recordings.</p>
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {wiktionaryStanzaSources.map(([label, entry, revision, ipa, language = 'English', variety]) => (
            <li key={label}>
              <a href={`https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(entry)}&oldid=${revision}#${language}`} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                <span className="notranslate" translate="no">{label} ({entry})</span>
              </a>
              {ipa ? <span className="notranslate" translate="no"> /{ipa}/</span> : <span> : no complete IPA</span>}
              {variety && <span> ({variety} {language})</span>}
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