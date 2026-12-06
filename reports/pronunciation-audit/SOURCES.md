# KJB Reader pronunciation audit — source register

## Bible-text authority

- **Pure Cambridge Edition (PCE) of the King James Bible** — the only Bible text used to extract names, archaic forms, spellings and verse contexts. No other Bible translation is used as a comparison corpus.

## Biblical proper-name references

1. **E. W. Bullinger, _The Companion Bible_, Appendix 52, “Proper Names.”** Historical name list with syllable divisions and stress marks. The appendix explicitly cautions that original pronunciation and established English usage can differ. Public-domain historical work.
   - Free scan: https://berean-classroom.org/LIB_TCB_Appendices.pdf#page=188
2. **Peter Oliver, _The Scripture Lexicon; or a Dictionary of Above Four Thousand Proper Names of Persons and Places, Mentioned in the Bible_ (1797).** Historical Bible-name lexicon with syllable divisions and accents. Public-domain 1797 edition.
   - Free scan: https://upload.wikimedia.org/wikipedia/commons/3/34/The_Scripture_lexicon%3B_or_a_dictionary_of_above_four_thousand_proper_names_of_persons_and_places%2C_mentioned_in_the_Bible_.._%28IA_scripturelexicon00oliviala%29.pdf

## Archaic English references

3. **Henry Sweet, _An Anglo-Saxon Primer_ (1892).** Public-domain historical grammar and language reference.
   - Project Gutenberg: https://www.gutenberg.org/ebooks/34316
4. **Henry Sweet, _A Short Historical English Grammar_.** Public-domain historical account of English sound and grammar development, including Early Modern English forms.
   - Project Gutenberg: https://www.gutenberg.org/ebooks/19033
5. **Noah Webster, _An American Dictionary of the English Language_ (1828).** Public-domain period dictionary used for historical meanings, spelling and word history only. Its American pronunciation is not treated as British pronunciation authority.
   - Internet Archive: https://archive.org/details/americandictiona01websrich

## Excluded sources

No NET Bible or NET Ministries materials; no Thomas Nelson publications or services; no Strong's Concordance, Strong's numbers or Strong's-derived datasets; no commercial pronunciation services; and no alternative Bible translations.

## Audit rules

- Keep the PCE KJB spelling and displayed text unchanged.
- Audit every distinct proper-name form found in the 66-book PCE corpus, including compounds, hyphenated forms, inflections, gentilic forms and variant spellings.
- Audit archaic vocabulary and context-sensitive homographs separately from proper names.
- Record the exact KJB verse references and enough context to disambiguate the sense.
- Record British-English pronunciation, syllable division, primary stress, source work/page or entry, confidence, and status.
- Do not mark an entry certified solely because a heuristic or automated voice produced an output.
- Batch all candidate review and source-backed dictionary changes, then run the validation/build workflow once after the batch is ready.
- If the historical sources conflict or do not cover an item, retain it as unresolved for explicit review rather than inventing certainty.

## Licensing note

The cited works are historical publications available as public-domain scans or public-domain Project Gutenberg editions. Public-domain status is jurisdiction-dependent; the source register does not claim that every jurisdiction treats every edition or digitisation identically. Links are provided for free access, not to imply endorsement by the hosting archives.
