// The words the Authorised Version prints run together.
//
// "barnfloor", "brokenfooted", "fellowlabourers", "womenservants": the 1611
// text joins what modern English writes as two words, and no dictionary lists
// them, so the voice was handed a single unfamiliar token and had to guess where
// the seam was. Most of the time it guessed right; on "neesings" (sneezings),
// "lowring" (louring), "cieling" (ceiling) and "pourtray" (portray) it did not.
//
// The fix is a hyphen at the seam: the voice then says both halves as the words
// they are, while the verse on screen keeps its printed spelling. A hyphen
// inside a half is deliberately avoided ("broken-footed", not
// "broken-foot-id"): the ending of "-footed" is a syllable of its own because
// it follows a t, and writing it out would break it into "foot" + "id".
//
// Keyed by the printed word, valued with the respelling the engine hears.
// These values contain ordinary English words, not phonetic syllables.
// Never run them through the Bible-name respelling-to-IPA converter.
export const JOINED_ENGLISH_READINGS: Record<string, string> = {
  barnfloor: 'barn-floor',
  brokenfooted: 'broken-footed',
  brokenhanded: 'broken-handed',
  clovenfooted: 'cloven-footed',
  doubletongued: 'double-tongued',
  dwellingplace: 'dwelling-place',
  evilfavouredness: 'evil-favouredness',
  fatfleshed: 'fat-fleshed',
  fellowcitizens: 'fellow-citizens',
  fellowdisciples: 'fellow-disciples',
  fellowheirs: 'fellow-heirs',
  fellowhelper: 'fellow-helper',
  fellowhelpers: 'fellow-helpers',
  fellowlabourer: 'fellow-labourer',
  fellowlabourers: 'fellow-labourers',
  fellowprisoner: 'fellow-prisoner',
  fellowprisoners: 'fellow-prisoners',
  fellowsoldier: 'fellow-soldier',
  fellowworkers: 'fellow-workers',
  firstbegotten: 'first-begotten',
  fourfooted: 'four-footed',
  fryingpan: 'frying-pan',
  grapegatherer: 'grape-gatherer',
  grapegatherers: 'grape-gatherers',
  grapegleanings: 'grape-gleanings',
  highminded: 'high-minded',
  kneadingtroughs: 'kneading-troughs',
  leanfleshed: 'lean-fleshed',
  lefthanded: 'left-handed',
  longwinged: 'long-winged',
  masterbuilder: 'master-builder',
  menpleasers: 'men-pleasers',
  menstealers: 'men-stealers',
  merryhearted: 'merry-hearted',
  oliveyard: 'olive-yard',
  pruninghooks: 'pruning-hooks',
  saltpits: 'salt-pits',
  shoelatchet: 'shoe-latchet',
  snuffdishes: 'snuff-dishes',
  stonesquarers: 'stone-squarers',
  stumblingstone: 'stumbling-stone',
  sweetsmelling: 'sweet-smelling',
  threshingplace: 'threshing-place',
  watersprings: 'water-springs',
  wellfavoured: 'well-favoured',
  wellpleasing: 'well-pleasing',
  womenservants: 'women-servants',
};

export const JOINED_WORD_READINGS: Record<string, string> = {
  ...JOINED_ENGLISH_READINGS,
  // Spellings, not compounds. The letters differ from the word meant, so the
  // voice reads the letters unless it is told the word.
  garlick: 'garlic',
  cieling: 'see-ling',
  neesings: 'snee-zingz',
  lowring: 'lour-ing',
  pourtray: 'por-tray',
  pourtrayed: 'por-trayd',
  lign: 'lin',
  chode: 'choad',
};

// For the re-voice pass (pinTargets.ts): a verse printing one of these was
// recorded before the seam was marked, so it needs a take made from the
// corrected reading.
export const JOINED_WORD_WORDS = Object.keys(JOINED_WORD_READINGS);