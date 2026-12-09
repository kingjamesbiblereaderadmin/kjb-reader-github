import React from 'react';
import { wiktionaryStanzaSources } from '@/components/credits/wiktionaryStanzaSources';

export default function WiktionaryPronunciationCredits() {
  return (
    <details className="mt-4 border-t border-border pt-4 text-sm font-sans">
      <summary className="cursor-pointer font-semibold text-foreground">Psalm 119 pronunciation sources</summary>
      <div className="mt-3 space-y-3 text-muted-foreground leading-relaxed">
        <p>Adapted from Wiktionary contributors, checked 8 December 2026. Wiktionary is the only dictionary source used for these letter names. Each link opens the exact revision consulted, with contributor history available there.</p>
        <p>The English IPA below is transcribed from the linked entries. Where alternatives are listed, the selected variant is shown. Speech-engine respellings are KJB Reader adaptations of this IPA, not dictionary quotations or independently verified recordings. Unlabelled English IPA is not claimed as verified Received Pronunciation.</p>
        <p>CHETH has rhyme information but no complete English IPA in the checked entry; TETH and SAMECH also lack complete English IPA there. For these three the app supplies its own approximate respelling, so the voice says a word rather than spelling the letters out. That approximation is not taken from Wiktionary, and its pronunciation is unverified.</p>
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {wiktionaryStanzaSources.map(([label, entry, revision, ipa]) => (
            <li key={label}>
              <a href={`https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(entry)}&oldid=${revision}#English`} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                <span className="notranslate" translate="no">{label} ({entry})</span>
              </a>
              {ipa ? <span className="notranslate" translate="no"> /{ipa}/</span> : <span> : no complete English IPA</span>}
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