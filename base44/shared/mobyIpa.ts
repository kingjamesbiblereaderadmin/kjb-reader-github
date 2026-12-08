// Pronunciations from Moby Pronunciator II, the second dictionary source.
//
// Source: "Moby Pronunciator II" by Grady Ward, 177,267 entries, released into
// the public domain and published as Project Gutenberg eBook 3205. Public domain
// carries no attribution requirement; it is credited here anyway so the
// provenance of every value can be traced. Nothing copyrighted and no Strong's
// data is used anywhere in the speech pipeline.
//
// The entries below are the app's corrected words that Moby covers, transcribed
// from its ASCII phone set into IPA with the rules in CONVERSION below. Where
// Moby and Wiktionary both have a word, Wiktionary wins (speechText.ts applies
// it last). Where Moby's own entry is wrong or too American to be worth
// following, the word is left out entirely and keeps KJB Reader's respelling;
// those are listed in MOBY_DIVERGENCES.
//
// CONVERSION (Moby's documented phone set to IPA, for a British voice):
//   (@) -> eə    @r -> ɜː    eI -> eɪ    aI -> aɪ    oU -> əʊ    AU -> aʊ
//   Oi -> ɔɪ     dZ -> dʒ    tS -> tʃ    & -> æ      A -> ɒ       O -> ɒ
//   E -> e       I -> ɪ      U -> ʊ      N -> ŋ      S -> ʃ       T -> θ
//   D -> ð       Z -> ʒ      @ -> ə      i -> iː     u -> uː      - -> aɪə
//   ' -> ˈ (primary stress)  , -> ˌ (secondary stress)
//   Square brackets mark optional phones and are dropped.
//   Moby's r is American. It is kept only before a vowel; after a vowel and
//   before a consonant it colours that vowel (ɒr -> ɑː, ər -> ɜː, iːr -> ɪə)
//   and is then dropped, and a final -er becomes ə, as a British voice says it.
//
// Two caveats, stated because they are true: Moby is a 1993 American database,
// and its proper-name entries came from a synthesiser-generated list described
// in its own accompanying notes as unproofed. It is therefore corroboration and
// coverage, not a guarantee, which is why every divergence below is kept rather
// than overruled.
export const MOBY_SOURCE = {
  title: 'Moby Pronunciator II',
  author: 'Grady Ward',
  entries: 177267,
  licence: 'Public domain',
  url: 'https://www.gutenberg.org/ebooks/3205',
};

export const MOBY_IPA: Record<string, string> = {
  abimelech: 'əˈbɪməˌlek',
  agabus: 'ˈægəbəs',
  ahaz: 'ˈeɪhæz',
  ahaziah: 'ˌeɪəˈzaɪə',
  ahimelech: 'əˈhɪməˌlek',
  amaziah: 'ˌæməˈzaɪə',
  anakim: 'ˈænəkɪm',
  ananias: 'ˌænəˈnaɪəs',
  antioch: 'ˈæntiːˌɒk',
  aquila: 'ˈækwələ',
  ashdod: 'ˈæʃdɒd',
  ashtoreth: 'ˈæʃtəˌreθ',
  athaliah: 'ˌæθəˈlaɪə',
  azariah: 'ˌæzəˈraɪə',
  baalim: 'ˈbeɪəlɪm',
  barabbas: 'bəˈræbəs',
  bartholomew: 'bɑːˈθɒləˌmjuː',
  beersheba: 'bɪəˈʃiːbə',
  belshazzar: 'belˈʃæzə',
  bethsaida: 'beθˈseɪɪdə',
  caesarea: 'ˌsesəˈriːə',
  capernaum: 'kəˈpɜːneɪəm',
  chemosh: 'ˈkiːmɒʃ',
  cnidus: 'ˈnaɪdəs',
  colossae: 'kəˈlɒsiː',
  cyrene: 'saɪˈriːniː',
  dagon: 'ˈdeɪgɒn',
  doth: 'dəθ',
  dothan: 'ˈdəʊθən',
  elijah: 'ɪˈlaɪdʒə',
  elisha: 'ɪˈlaɪʃə',
  elizabeth: 'ɪˈlɪzəbəθ',
  enos: 'ˈiːnəs',
  ephah: 'ˈiːfə',
  ephraim: 'ˈiːfriːəm',
  ephesus: 'ˈefɪsəs',
  erastus: 'ɪˈræstəs',
  ezekiel: 'ɪˈziːkiːəl',
  galatia: 'gəˈleɪʃə',
  gethsemane: 'geθˈseməniː',
  gibeon: 'ˈgɪbiːən',
  gilgal: 'ˈgɪlgæl',
  golgotha: 'ˈgɒlgəθə',
  gomorrah: 'gəˈmɒrə',
  habakkuk: 'həˈbækək',
  haggai: 'ˈhægiːˌaɪ',
  hezekiah: 'ˌhezəˈkaɪə',
  iconium: 'aɪˈkəʊniːəm',
  isaiah: 'aɪˈzeɪə',
  jehoshaphat: 'dʒɪˈhɒʃəˌfæt',
  jehovah: 'dʒɪˈhəʊvə',
  jehoiada: 'dʒɪˈhɔɪədə',
  jeremiah: 'ˌdʒerəˈmaɪə',
  jeroboam: 'ˌdʒerəˈbəʊəm',
  josiah: 'dʒəʊˈsaɪə',
  judaea: 'dʒuːˈdiːə',
  laodicea: 'leɪˌɒdɪˈsiːə',
  manasseh: 'məˈnæsə',
  matthias: 'məˈθaɪəs',
  melchizedek: 'melˈkɪzɪˌdek',
  molech: 'ˈməʊlek',
  narcissus: 'nɑːˈsɪsəs',
  nazarene: 'ˌnæzəˈriːn',
  nazarite: 'ˈnæzəˌraɪt',
  nebuchadnezzar: 'ˌnebəkədˈnezə',
  nehemiah: 'ˌniːəˈmaɪə',
  nicodemus: 'ˌnɪkəˈdiːməs',
  obadiah: 'ˌəʊbəˈdaɪə',
  omer: 'ˈəʊmə',
  pamphylia: 'pæmˈfɪliːə',
  paphos: 'ˈpeɪfɒs',
  pharaoh: 'ˈfeərəʊ',
  philemon: 'fɪˈliːmən',
  philippi: 'fɪˈlɪpaɪ',
  phoebe: 'ˈfiːbiː',
  pilate: 'ˈpaɪlət',
  pisidia: 'pɪˈsɪdiːə',
  rehoboam: 'ˌriːəˈbəʊəm',
  saith: 'seθ',
  salamis: 'ˈsæləmɪs',
  sapphira: 'səˈfaɪrə',
  shewbread: 'ˈʃəʊbred',
  succoth: 'ˈsuːkəs',
  sware: 'sweə',
  theophilus: 'θiːˈɒfələs',
  thessalonica: 'ˌθesəˈlɒnəkə',
  uzziah: 'əˈzaɪə',
  zechariah: 'ˌzekəˈraɪə',
  zephaniah: 'ˌzefəˈnaɪə',
};

// Words Moby covers whose entry is not followed. Each keeps KJB Reader's own
// respelling, and the reason is recorded so the choice can be re-examined.
export const MOBY_DIVERGENCES: Record<string, string> = {
  methuselah: 'Moby gives məˈθuːzələ, which drops the y glide and was heard as "mother Zulu". The app keeps muh-THYOO-zuh-luh.',
  zerubbabel: 'Moby gives zəˈrəbəbəl (schwa in the second syllable); the reading kept is zuh-RUB-uh-bel.',
  gamaliel: 'Moby gives ɡəˈmiːliːəl; the reading kept is guh-MAY-lee-ul.',
  gerah: 'Moby gives ˈɡiːrə ("gear-uh"); the reading kept is GAY-rah.',
  ephod: 'Moby gives ˈefɒd; Wiktionary gives ˈiːfɒd, which is the reading kept.',
  baal: 'Moby gives ˈbeɪəl; Wiktionary gives ˈbɑːl. Wiktionary wins, as the primary source.',
  shew: 'Moby’s record for this word does not transcribe cleanly; Wiktionary gives ʃəʊ, which is used instead.',
  cornelius: 'Moby gives kɒr-, an American vowel for a word read kaw-NEE-lee-us; kept as the app has it.',
  syracuse: 'Moby gives ˈsɪrəˌkjuːs; the reading kept is SEER-uh-kyooz.',
  sojourn: 'Moby gives ˈsɑːdʒən; Wiktionary gives ˈsɒdʒən, which is used instead.',
};