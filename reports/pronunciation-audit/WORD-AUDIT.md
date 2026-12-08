# Word audit of the text sent to Azure

Every verse is sent to the speech service as its printed King James text, with
markup removed and a phoneme tag around each word that has a dictionary
transcription. This audit measured, for the whole Bible, how each distinct word
is handled.

## Method

1. Every distinct word in the Bible text was extracted (12,475 of them).
2. Each was checked against the three pronunciation tables
   (`wiktionaryIpa.ts`, `mobyIpa.ts`, `mobyIpaNames.ts`, `wiktionaryArchaic.ts`)
   and the app's own respelling list (`PRONOUNCE` in `speechText.ts`).
3. Every word left over was checked against a 370,105-word modern English list
   (`dwyl/english-words`), and against the word it inflects from, so that
   ordinary words and their endings (-s, -ed, -ing, -eth, -est) are not counted
   as gaps.
4. What remained are words modern English no longer contains: archaic spellings,
   joined compounds and fragments of Hebrew names split by a hyphen.

## Result

| How the word is voiced | Distinct words |
| --- | --- |
| Dictionary transcription (Wiktionary or Moby), cited | 1,096 |
| The app's own respelling | 80 |
| Read as spelled by the voice, ordinary English | 11,299 |
| **Read as spelled, and not a modern English word** | **193** |

## The 193 words that had no reading

lehem shemesh saidst counsellers threshingfloor sarea musick adan nego horon
stumblingblock barnea shakeh rasor buryingplace gedi fellowservant meon
caterpiller oliveyards hattaavah dwellingplaces rogel lehemite caterpillers
nechoh plumbline lothe hahiroth shoulderpieces boznai firstripe sepher
rishathaim fellowservants pilneser dwellingplace meholah subtil snuffdishes
jeshimoth womenservants pherah pruninghooks diblathaim gannim marcaboth mighties
dammim chabod threshingfloors fellowlabourer unblameable eveningtide publickly
menpleasers fellowprisoner ospray cuckow firstfruit kneadingtroughs chesnut
melah haddon expences chode ruhamah shalal baz villany winefat ezrites barah
haccerem stumblingblocks grapegatherers zedek fryingpan lunatick sabachthani
hozeh parez hagidgad fellowsoldier fellowlabourers stumblingstone susim birei
masterbuilder atha fallowdeer stonesquarers bondservice hammahlekoth
unblameably menstealers intreaty fellowhelper barnfloor benoth hazzurim benob
oregim albon hodshi jaan threshingplace fellowhelpers bishoprick havock
townclerk unreproveable fellowworkers evilfavouredness fellowcitizens fellowheirs
nissi oliveyard seatward lookingglasses pourtray couchingplace handstaves
hatticon arim harsa pluckt mishpat shoelatchet fetcht jireh sahadutha elohe
bachuth paaneah selfwill firstbegotten mercyseat hamah arbel dryshod haresh
motheaten ezrite hakkore grapegatherer missabib winterhouse hophra restingplace
fellowdisciples hungerbitten swaddlingband happuch meron shahar acrabbim hogla
gaddah sannah anoth haammonai susah kazin methoar haddah pazzez libnath emek
berak jarkon crookbackt forsomuch publick cumi torium feedingplace haresha
phelet garlick huzoth lign jesimoth suretiship intreaties handywork laidst
covenantbreakers netus fellowprisoners rabbim heretick saltpits

## What was changed

The archaic spellings among them — words whose letters differ from the word
meant, such as musick, rasor, subtil, lothe, catterpiller, chesnut, cuckow,
villany, lunatick, heretick, havock, intreaty, expences, pluckt, fetcht,
forsomuch, handywork, suretiship, crookbackt, motheaten, dryshod, selfwill,
mighties, counsellers, firstfruit, firstripe, mercyseat, winefat, townclerk,
bishoprick, bondservice, lookingglasses, couchingplace, fallowdeer, eveningtide,
hungerbitten, swaddlingband, winterhouse, restingplace, feedingplace,
covenantbreakers, unblameable, unblameably, unreproveable, publick, publickly,
seatward, handstaves — now carry the app's own respelling, so the voice says the
word instead of its letters.

Also corrected in `wiktionaryArchaic.ts`: 66 entries whose transcription was
wrong (missing letters, wrong stress, American vowels in a British voice), and
the file's own note, which had named eight words it does not contain
(habergeon, stacte, ouches, taches, crisping, wimples, glede, lapwing).

## Still open

- The Hebrew fragments above (lehem, sarea, barnea, gedi, hohze…) are halves of
  names the source text hyphenates ("Beth-lehem"). They are no longer spoken as
  halves: the spoken text now joins every hyphen in a name, all 263 printed forms
  ("Abel-beth-maachah" and "Maher-shalal-hash-baz" included), and the 665 verses
  that print one are pinned for re-recording. The library recorded before that
  change still says the halves, so those verses need the new take to be heard.
- A word read as spelled is only verified by listening. A one-word audition clip
  per word costs a fraction of a cent and is the way to check the rest.
