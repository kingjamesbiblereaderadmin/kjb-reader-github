// Corrections transcribed from the listener's 9-page "Changes needed" PDF.
// These are app-authored English reading decisions, not dictionary citations.
// The printed KJB text is never changed. Audio files are deliberately untouched
// in this pass; release/re-voice revisions must wait for the full audit.
export const PDF_PRONUNCIATION_OVERRIDES: Record<string, string> = {
  // Aaron and its family: retain the familiar English /ɛə/ vowel, not an
  // over-open "ah" reading.
  aaron: 'ˈɛərən',
  aaronites: 'ˈɛərənaɪts',

  // The hyphen in Abel-maim is morphological only: "maim" remains one syllable.
  abelmaim: 'ˌeɪbəlˈmeɪm',

  // Keep the base word and its AV inflection on the same stressed vowel.
  affect: 'əˈfɛkt',
  affected: 'əˈfɛktɪd',
  affecteth: 'əˈfɛktɪθ',

  // Short a in the ag- group, rather than an invented "ay" syllable.
  agar: 'ˈæɡɑː',
  agate: 'ˈæɡət',
  agone: 'əˈɡɒn',
  agrippa: 'əˈɡrɪpə',

  // The listener's requested short/open first vowel and natural word stress.
  alienate: 'ˈæliəneɪt',
  alienated: 'ˈæliəneɪtɪd',
  allegory: 'ˈælɪɡəri',
  allure: 'əˈlʊə',
  amad: 'ˈæməd',
  apelles: 'əˈpɛliːz',
  aphekah: 'ˈæfɪkə',

  // Ordinary compounds and common words must be read as words, not letter
  // sequences or artificial syllable fragments.
  armourbearer: 'ˈɑːməˌbɛərə',
  asia: 'ˈeɪʒə',
  asswage: 'əˈsweɪdʒ',
  asswaged: 'əˈsweɪdʒd',
  assyria: 'əˈsɪəriə',
  backbone: 'ˈbækbəʊn',
  baken: 'ˈbeɪkən',
  bade: 'beɪd',
  bedstead: 'ˈbɛdstɛd',
  bellow: 'ˈbɛləʊ',

  // The PDF explicitly asks for the Baruch reading "bar-rook".
  baruch: 'ˈbɑːrʊk',

  // Preserve the short "ah" requested for Balaam and Balac, rather than "bay".
  balaam: 'ˈbɑːləm',
  balac: 'ˈbɑːlæk',

  // The common English forms named in the PDF.
  beguile: 'bɪˈɡaɪl',
  beguiled: 'bɪˈɡaɪld',
  begin: 'bɪˈɡɪn',
  begging: 'ˈbɛɡɪŋ',
  backbone: 'ˈbækbəʊn',
  brickkiln: 'ˈbrɪkˌkɪln',
  boisterous: 'ˈbɔɪstərəs',
  caterpillar: 'ˈkætəpɪlə',
  caterpillars: 'ˈkætəpɪləz',
  bough: 'baʊ',
  boughed: 'baʊd',
};

// Items whose target is not precise enough in the PDF to encode safely as IPA.
// They stay in the audit queue; no sound is guessed from a spelling pattern.
export const PDF_PRONUNCIATION_REVIEW = [
  'Abishag', 'Adonizedek', 'Adoraim', 'Agar', 'Agtes', 'Ahiramites',
  'Ahisamach', 'Ahissharar', 'Alush', 'Alvah', 'Aramzobah', 'Aruboth',
  'Ashtorathite', 'Azubah', 'Az-as', 'Baal-family compounds', 'Baal-hazor',
  'Baalhermon', 'Baalzephon', 'Bani', 'Barkos', 'Barzillai', 'Beeliada',
  'Beelzebub', 'Beerah', 'Beerelim', 'Beerothites', 'Beersheba',
  'Beeshterah', 'Benhadad', 'Benhai', 'Benhanan', 'Beno', 'Beon',
  'Berothai', 'Besai', 'Bethbaal', 'Bethmaachah', 'Bethphage',
  'Bethrapha', 'Bethrehob', 'Bethshan', 'Bethshean', 'Bethuel',
  'Bethul', 'Bezzai', 'Bigthana', 'Bilhah', 'Bohhan', 'Cabul',
  'Caesarea', 'Calah', 'Caleb', 'Caphtorim', 'Carchemish', 'Careah',
  'Carmelite', 'Carmi', 'Carmites', 'Carshena', 'Casiphia', 'Chedorlaomer',
  'Chenani', 'Chinnereth', 'Chinneroth', 'Chorashan', 'Chorazin',
  'Chuzah', 'Dalmanutha', 'Diblaim', 'Diblath', 'Dibon', 'Dibongad',
  'Dibir', 'Dileam', 'Dodai', 'Dorcus', 'Dumah', 'Ebal', 'Ebedmelech',
  'Ebenezer', 'Gaal', 'Gabriel', 'Gadarenes', 'Gaddi', 'Galilee',
  'Gareb', 'Garmite', 'Gathhepher', 'Gaza', 'Geba', 'Gebal', 'Geber',
  'Gebim', 'Gedaliah', 'Gedeon', 'Geder', 'Gederah', 'Gedor',
  'Genubath', 'Gerar', 'Gergesenes', 'Gerizim', 'Geshan', 'Geshuam',
  'Geshuir', 'Gether', 'Geuel', 'Gezer', 'Geshur', 'Habakkuk',
  'Hachaliah', 'Hachilah', 'Hachmoni', 'Hadad', 'Hadadezer',
  'Hadarezer', 'Hagarenes', 'Hamon-gog', 'Hapharaim', 'Harah',
  'Haradah', 'Haraite', 'Harbonah', 'Hareph', 'Hathmorest',
  'Helkathhazzurim', 'Hiddekel', 'Ijeabarim', 'Ishbibenob',
  'Ishbosheth', 'Jahaziel', 'Jahdiel', 'Jahleel', 'Jahzerah',
  'Jehosheba', 'Jehoshuah', 'Jehovahnissi', 'Jehovahshalom',
  'Kedeshnaphtali', 'Kerenhappuch', 'Kirjathjearim', 'Kohath',
  'Laodicea', 'Magdalene', 'Miletum', 'Miletus', 'Muppim',
  'Narcissus', 'Nazaren', 'Nazareth', 'Neapolis', 'Nehum',
  'Nebushasban', 'Neiel', 'Nibhaz', 'Pahathmoab', 'Parmenas',
  'Pethor', 'Pharaohnecho', 'Pibeseth', 'Pochreth', 'Rhegium',
  'Rimmonmethoar', 'Romamti-ezer', 'Salah', 'Salathiel', 'Samech',
  'Sardis', 'Sarepta', 'Saron', 'Sasechim', 'Sceva', 'Sechu',
  'Seirath', 'Senir', 'Shage', 'Sharu-hen', 'Shealtiel', 'Shebam',
  'Shibhor', 'Sihon', 'Siloah', 'Siserah', 'Stacthe', 'Taanach',
  'Taanathshiloh', 'Tabeal', 'Tanhumeth', 'Tehaphhes', 'Telharesha',
  'Telmelah', 'Theophilus', 'Thessalonians', 'Tiriath', 'Toah',
  'Ucal', 'Upharsin', 'Uphaz', 'Uri', 'Uthai', 'Wroth',
] as const;
