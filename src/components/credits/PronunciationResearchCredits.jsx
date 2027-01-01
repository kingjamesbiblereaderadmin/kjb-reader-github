import React from 'react';

const REFERENCES = [
  {name:'Thomas Browne — The Union Dictionary',href:'https://books.google.com.sg/books?id=EL0wAQAAMAAJ'},
  {name:'William Kenrick — A New Dictionary of the English Language (1773)',href:'https://books.google.com.sg/books?id=HJtWAAAAcAAJ'},
  {name:'Thomas Sheridan — A General Dictionary of the English Language (1780)',href:'https://archive.org/details/generaldictionar00sher'},
  {name:'William Perry — The Royal Standard English Dictionary, fifth edition (1788)',href:'https://archive.org/details/10797901bsb'},
  {name:'John Walker — A Critical Pronouncing Dictionary, fourth edition (1806)',href:'https://upload.wikimedia.org/wikipedia/commons/5/5d/Critical_Pronouncing_Dictionary_%28Walker%2C_4th_edition%2C_London%2C_1806%29.pdf',alternate:{name:'Additional Walker scan',href:'https://archive.org/details/acriticalpronou04walkgoog'},principles:{name:'Pronunciation principles (Wikisource)',href:'https://en.wikisource.org/wiki/A_Critical_Pronouncing_Dictionary_(4th_edition)/Principles'}},
  {name:'Benjamin Humphrey Smart — A Practical Grammar of English Pronunciation (1810)',href:'https://upload.wikimedia.org/wikipedia/commons/2/26/California_Digital_Library_%28IA_practicalgrammar00smarrich%29.pdf'},
];

function SourceLink({href,children}){
  return <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">{children}</a>;
}

export default function PronunciationResearchCredits(){
  return <div className="space-y-4 font-sans text-sm text-foreground/85 leading-relaxed">
    <p>The pronunciation audit aims to use common British Received Pronunciation (RP). International Phonetic Alphabet (IPA) transcriptions are checked against documented sources, and historic pronunciation dictionaries and grammar references help distinguish meanings, parts of speech, word stress and archaic forms.</p>
    <div className="space-y-2">
      <h3 className="font-semibold text-foreground">Modern and supplementary references</h3>
      <ul className="list-disc pl-5 space-y-2">
        <li><SourceLink href="https://en.wiktionary.org/">Wiktionary</SourceLink> — English UK and RP IPA, word forms, grammar, and proper-name or Hebrew-letter pronunciation where documented. Content is credited to Wiktionary contributors under the <SourceLink href="https://creativecommons.org/licenses/by-sa/4.0/">Creative Commons Attribution-ShareAlike 4.0 Licence</SourceLink>.</li>
        <li><SourceLink href="https://www.gutenberg.org/ebooks/3205">Moby Pronunciator II</SourceLink> by Grady Ward — a public-domain supplementary reference used in the recorded audio library when other entries are unavailable. Its American pronunciations are not direct RP evidence; adaptations to British speech are distinguished from dictionary transcriptions.</li>
      </ul>
    </div>
    <div className="space-y-2">
      <h3 className="font-semibold text-foreground">Historical dictionaries and pronunciation grammar</h3>
      <ul className="list-disc pl-5 space-y-2">
        {REFERENCES.map(ref=><li key={ref.href}><SourceLink href={ref.href}>{ref.name}</SourceLink>{ref.alternate&&<span className="block text-xs text-muted-foreground"><SourceLink href={ref.alternate.href}>{ref.alternate.name}</SourceLink>{' · '}<SourceLink href={ref.principles.href}>{ref.principles.name}</SourceLink></span>}</li>)}
      </ul>
    </div>
    <div className="space-y-2">
      <h3 className="font-semibold text-foreground">How pronunciations are prepared</h3>
      <ul className="list-disc pl-5 space-y-2">
        <li>Direct IPA is preferred where a suitable modern UK or RP transcription is available. Historical pronunciation notation is interpreted and compared, rather than automatically reproduced as modern RP.</li>
        <li>Derived IPA is prepared from documented base forms and applicable pronunciation rules, including archaic verb endings such as -eth and -est, inflections and compounds. The meaning and grammatical use of a word in each verse guide the reading of heteronyms.</li>
        <li>Research, transcription, comparisons, derivations and audit tooling are assisted by Claude, ChatGPT and Copilot. AI-assisted references and derived readings are not necessarily direct dictionary quotations or human listening approvals.</li>
        <li>The Pure Cambridge Edition text remains unchanged. Pronunciation instructions affect the narrated audio only. References and regenerated recordings do not by themselves imply that every occurrence has been independently checked or approved by listening.</li>
      </ul>
    </div>
  </div>;
}
