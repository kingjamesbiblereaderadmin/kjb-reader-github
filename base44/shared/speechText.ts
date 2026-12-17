import { RP_EVIDENCE_MIGRATION } from './rpEvidenceMigration.ts';
import { LISTENER_OVERRIDES } from './listenerOverrides.ts';
// The text the speech engine hears, for one verse or note.
//
// It lived inside ttsBulk until a second caller needed it (the Discloud runner,
// which voices the verses Base44 has not recorded yet). Both now read this one
// module, so a verse voiced off-platform sounds exactly like one voiced here.

import { normalizeSpeechText } from './normalizeSpeechText.ts';
import { splitVerbEndings, splitEstVerbs, splitPastSt, splitEndingVowel } from './verbEndings.ts';
import { applyHeteronyms } from './heteronyms.ts';
import { SHORT_A_IPA } from './shortAIpa.ts';
import { WIKTIONARY_IPA } from './wiktionaryIpa.ts';
import { WIKTIONARY_REVIEWED_NAMES } from './wiktionaryReviewedNames.ts';
import { WIKTIONARY_GREEK_NAMES } from './wiktionaryGreekNames.ts';
import { ED_SYLLABLE_IPA } from './edSyllableIpa.ts';
import { WIKTIONARY_ARCHAIC } from './wiktionaryArchaic.ts';
import { BIBLE_NAME_READINGS } from './bibleNameReadings.ts';
import { BIBLE_NAME_READINGS_REST } from './bibleNameReadingsRest.ts';
import { BIBLE_NAME_READINGS_REST2 } from './bibleNameReadingsRest2.ts';
import { RARE_WORD_READINGS } from './rareWordReadings.ts';
import { BIBLE_NAME_READINGS_REST3 } from './bibleNameReadingsRest3.ts';
import { JOINED_WORD_READINGS, JOINED_ENGLISH_READINGS } from './joinedWordReadings.ts';
import { SPOKEN_NAME_IPA } from './spokenNameCorrections.ts';
import { COMMON_NAME_IPA } from './commonNameReadings.ts';
import { splitPossessive, possessiveRespelling } from './speechPossessives.ts';
import { respellToIpa } from './respellToIpa.ts';
import { SPEECH_READING_FIX_IPA } from './speechReadingFixes.ts';
import { SENSE_IPA, SENSE_WORD_IPA } from './senseReadings.ts';
import { PDF_PRONUNCIATION_OVERRIDES } from './pdfSpeechCorrections.ts';

// A neural voice reads what is spelled. King James spellings it has never met
// come out wrong - "asswaged" as ass-waged, "Hezekiah" with a flat first
// syllable - so these words are respelled for the engine only. The verse on
// screen keeps its printed spelling. Hyphens mark syllable breaks, which the
// voice follows; add a line here whenever a word comes out wrong.
export const PRONOUNCE: Record<string, string> = {
  gomorrah: 'gu-mor-uh',
  saith: 'seth',
  doth: 'duth',
  doeth: 'dooeth',
  // The -eth split left "rule-ith", which the voice read with a short u —
  // "rawleth" instead of "roo-leth" (Proverbs 22:7). The long u is written in.
  ruleth: 'roo-lith',
  elizabeth: 'ee-liz-uh-beth',
  sojourneth: 'sodj-ern-eth',
  sojournings: 'sodj-er-nings',
  sojourning: 'sodj-er-ning',
  sojourners: 'sodj-er-ners',
  sojourner: 'sodj-er-ner',
  sojourned: 'sodj-ernd',
  sojourn: 'sodj-ern',
  ephah: 'EE-fah',
  omer: 'OH-mer',
  gerah: 'GAY-rah',
  bekah: 'BAY-kah',
  ephod: 'EE-fod',
  teraphim: 'TER-uh-fim',
  nazarite: 'NAZ-uh-rite',
  nazarene: 'naz-uh-REEN',
  judaea: 'joo-DEE-uh',
  ashtoreth: 'ASH-tuh-reth',
  milcom: 'MIL-kom',
  rimmon: 'RIM-on',
  nisroch: 'NIZ-rok',
  shewbread: 'showbread',
  sheweth: 'showeth',
  shewing: 'showing',
  shewed: 'showed',
  shewn: 'shown',
  shew: 'show',
  asswaged: 'assuaged',
  sware: 'swore',
  baken: 'baked',
  jehovah: 'je-HO-vuh',
  'jehovah-jireh': 'je-ho-vuh-JY-ruh',
  'jehovah-nissi': 'je-ho-vuh-NISS-eye',
  'jehovah-shalom': 'je-ho-vuh-shah-LOHM',
  // The hyphenated names are joined into one word before they are respelled
  // (see applyHeteronyms), so the joined spelling needs its own entry.
  jehovahjireh: 'je-ho-vuh-JY-ruh',
  jehovahnissi: 'je-ho-vuh-NISS-eye',
  jehovahshalom: 'je-ho-vuh-shah-LOHM',
  nebuchadnezzar: 'neb-yuh-kud-NEZ-er',
  zaphnathpaaneah: 'zaf-nath-puh-NAY-uh',
  mahershalalhashbaz: 'muh-HER-shuh-lal-hash-BAZ',
  kirjathjearim: 'KIR-jath-JAY-uh-rim',
  ramothgilead: 'RAY-moth-GIL-ee-ad',
  habakkuk: 'huh-BAK-uhk',
  melchizedek: 'mel-KIZ-uh-dek',
  // "muh-THOO-zuh-luh" dropped the "y" glide and came out "mother Zulu", so
  // the glide is written in: muh-THYOO-zuh-luh (məˈθjuːzələ).
  methuselah: 'muh-THYOO-zuh-luh',
  jehoshaphat: 'juh-HOSH-uh-fat',
  belshazzar: 'bel-SHAZ-er',
  zerubbabel: 'zuh-RUB-uh-bel',
  jehoiakim: 'juh-HOY-uh-kim',
  jehoiachin: 'juh-HOY-uh-kin',
  jehoiada: 'juh-HOY-uh-duh',
  abimelech: 'uh-BIM-uh-lek',
  ahimelech: 'uh-HIM-uh-lek',
  jephunneh: 'juh-FUN-uh',
  hezekiah: 'hez-uh-KY-uh',
  zedekiah: 'zed-uh-KY-uh',
  zechariah: 'zek-uh-RY-uh',
  zephaniah: 'zef-uh-NY-uh',
  nehemiah: 'nee-huh-MY-uh',
  jeremiah: 'jer-uh-MY-uh',
  isaiah: 'eye-ZAY-uh',
  obadiah: 'oh-buh-DY-uh',
  rehoboam: 'ree-huh-BOH-um',
  jeroboam: 'jer-uh-BOH-um',
  athaliah: 'ath-uh-LY-uh',
  ahaziah: 'ay-huh-ZY-uh',
  amaziah: 'am-uh-ZY-uh',
  azariah: 'az-uh-RY-uh',
  josiah: 'joh-SY-uh',
  uzziah: 'uh-ZY-uh',
  abijah: 'uh-BY-juh',
  manasseh: 'muh-NAS-uh',
  ephraim: 'EE-fray-im',
  naaman: 'NAY-uh-mun',
  hazael: 'HAZ-ay-el',
  jotham: 'JOH-thum',
  elisha: 'ee-LY-shuh',
  elijah: 'ee-LY-juh',
  ezekiel: 'ee-ZEE-kee-ul',
  malachi: 'MAL-uh-ky',
  haggai: 'HAG-eye',
  ahaz: 'AY-haz',
  gethsemane: 'geth-SEM-uh-nee',
  golgotha: 'GOL-guh-thuh',
  capernaum: 'kuh-PER-nay-um',
  bethsaida: 'beth-SAY-uh-duh',
  arimathea: 'air-uh-muh-THEE-uh',
  thessalonica: 'thess-uh-luh-NY-kuh',
  laodicea: 'lay-OD-uh-SEE-uh',
  colossae: 'kuh-LOSS-ee',
  galatia: 'guh-LAY-shuh',
  pisidia: 'pih-SID-ee-uh',
  pamphylia: 'pam-FIL-ee-uh',
  attalia: 'at-tuh-LY-uh',
  salamis: 'SAL-uh-miss',
  paphos: 'PAY-foss',
  cnidus: 'NY-dus',
  syracuse: 'SEER-uh-kyooz',
  rhegium: 'REE-jee-um',
  puteoli: 'pyoo-TEE-oh-ly',
  caesarea: 'sess-uh-REE-uh',
  philippi: 'fih-LIP-eye',
  ephesus: 'EF-uh-sus',
  antioch: 'AN-tee-ok',
  iconium: 'eye-KOH-nee-um',
  cyrene: 'sy-REE-nee',
  perga: 'PER-guh',
  pharaoh: 'FAIR-oh',
  pharisees: 'FAIR-uh-seez',
  sadducees: 'SAD-yoo-seez',
  pilate: 'PY-lut',
  barabbas: 'buh-RAB-us',
  nicodemus: 'nik-uh-DEE-mus',
  zacchaeus: 'zuh-KEE-us',
  bartholomew: 'bar-THOL-uh-myoo',
  thaddaeus: 'thuh-DEE-us',
  alphaeus: 'al-FEE-us',
  matthias: 'muh-THY-us',
  cornelius: 'kor-NEE-lee-us',
  theophilus: 'thee-OFF-uh-lus',
  gamaliel: 'guh-MAY-lee-ul',
  ananias: 'an-uh-NY-us',
  sapphira: 'suh-FY-ruh',
  elymas: 'EL-ih-mass',
  agabus: 'AG-uh-bus',
  timotheus: 'tih-MOH-thee-us',
  epaphroditus: 'ep-uh-froh-DY-tus',
  epaphras: 'EP-uh-frass',
  onesimus: 'oh-NESS-ih-mus',
  philemon: 'fih-LEE-mon',
  tychicus: 'TIK-ih-kus',
  diotrephes: 'dy-OT-ruh-feez',
  apollos: 'uh-POL-us',
  aquila: 'AK-wih-luh',
  sosthenes: 'SOS-thuh-neez',
  erastus: 'ee-RASS-tus',
  phoebe: 'FEE-bee',
  andronicus: 'an-DRON-ih-kus',
  aristobulus: 'uh-ris-tuh-BYOO-lus',
  narcissus: 'nar-SISS-us',
  asyncritus: 'uh-SIN-krih-tus',
  phlegon: 'FLEG-on',
  patrobas: 'PAT-roh-bus',
  philologus: 'fih-LOL-uh-gus',
  olympas: 'oh-LIM-pus',
  tryphena: 'TRY-fee-nuh',
  tryphosa: 'try-FOH-suh',
  epenetus: 'ep-uh-NEE-tus',
  stachys: 'STAY-kiss',
  eubulus: 'yoo-BYOO-lus',
  pudens: 'PYOO-denz',
  syntyche: 'SIN-tih-kee',
  euodias: 'yoo-OH-dee-us',
  beersheba: 'beer-SHEE-buh',
  mahanaim: 'may-huh-NAY-im',
  shechem: 'SHEK-em',
  gerizim: 'GEH-rih-zeem',
  gibeah: 'GIB-ee-uh',
  gibeon: 'GIB-ee-un',
  michmash: 'MIK-mash',
  eshcol: 'ESH-kol',
  jabbok: 'JAB-ok',
  peniel: 'puh-NY-el',
  succoth: 'SOOK-oth',
  dothan: 'DOH-thun',
  shiloh: 'SHY-loh',
  hormah: 'HOR-muh',
  ashdod: 'ASH-dod',
  ekron: 'EK-ron',
  gilgal: 'GIL-gal',
  ebal: 'EE-bal',
  aenon: 'EE-non',
  // Philistine is not respelled here: the dictionary gives its reading
  // (wiktionaryIpa.ts) and the plural is formed from it, so the app must not
  // hold a second, hand-written reading for the same word.
  amalekites: 'uh-MAL-uh-kites',
  ishmaelites: 'ISH-may-el-ites',
  midianites: 'MID-ee-an-ites',
  jebusites: 'JEB-yoo-sites',
  perizzites: 'PER-iz-zites',
  girgashites: 'GIR-guh-shites',
  kenizzites: 'KEN-iz-zites',
  kadmonites: 'KAD-mon-ites',
  caphtorim: 'kaf-TOR-im',
  amorites: 'AM-uh-rites',
  hittites: 'HIT-ites',
  hivites: 'HY-vites',
  moabites: 'MOH-ab-ites',
  edomites: 'EE-dom-ites',
  kenites: 'KEE-nites',
  horites: 'HOR-ites',
  avites: 'AY-vites',
  rephaim: 'REF-ay-im',
  anakim: 'AN-uh-kim',
  zuzim: 'ZOO-zim',
  chemosh: 'KEE-mosh',
  ashtaroth: 'ASH-tuh-roth',
  molech: 'MOH-lek',
  dagon: 'DAY-gon',
  baalim: 'BAY-uh-lim',
  baal: 'BAY-ul',
  publick: 'PUB-lik',
  publickly: 'PUB-lik-lee',
  rasor: 'RAY-zer',
  subtil: 'SUB-til',
  lothe: 'LOHTH',
  catterpiller: 'KAT-er-pil-er',
  caterpiller: 'KAT-er-pil-er',
  catterpillers: 'KAT-er-pil-erz',
  caterpillers: 'KAT-er-pil-erz',
  chesnut: 'CHES-nut',
  cuckow: 'KOO-koh',
  villany: 'VIL-uh-nee',
  lunatick: 'LOO-nuh-tik',
  heretick: 'HER-uh-tik',
  havock: 'HAV-uk',
  intreaty: 'in-TREE-tee',
  intreaties: 'in-TREE-teez',
  expences: 'ik-SPEN-siz',
  pluckt: 'plukt',
  fetcht: 'fecht',
  forsomuch: 'for-soh-MUCH',
  handywork: 'HAN-dee-wurk',
  suretiship: 'SHOOR-tee-ship',
  crookbackt: 'KROOK-bakt',
  motheaten: 'MOTH-ee-tun',
  dryshod: 'DRY-shod',
  selfwill: 'self-WIL',
  selfwilled: 'self-WILD',
  mighties: 'MY-teez',
  counsellers: 'KOWN-sel-erz',
  seatward: 'SEET-werd',
  handstaves: 'HAND-stayvz',
  firstfruit: 'FIRST-froot',
  firstripe: 'FIRST-rype',
  mercyseat: 'MER-see-seet',
  winefat: 'WYNE-fat',
  townclerk: 'TOWN-klark',
  bishoprick: 'BISH-up-rik',
  bondservice: 'BOND-ser-vis',
  lookingglasses: 'LUK-ing-glas-iz',
  couchingplace: 'KOWCH-ing-plays',
  fallowdeer: 'FAL-oh-deer',
  eveningtide: 'EEV-ning-tyde',
  hungerbitten: 'HUN-ger-bit-un',
  swaddlingband: 'SWOD-ling-band',
  winterhouse: 'WIN-ter-hows',
  restingplace: 'REST-ing-plays',
  feedingplace: 'FEE-ding-plays',
  covenantbreakers: 'KUV-uh-nunt-bray-kurz',
  unblameable: 'un-BLAY-muh-bul',
  unblameably: 'un-BLAY-muh-blee',
  unreproveable: 'un-ri-PROO-vuh-bul',
  // The readings the watchOS app already uses for these (pronunciation.json in
  // the iOS bundle), so a verse sounds the same on every platform. Each is a
  // word the voice otherwise reads off its letters.
  chedorlaomer: 'ked-or-lay-OH-mer',
  esaias: 'ee-ZAY-us',
  hereticks: 'HER-uh-tiks',
  jubile: 'JOO-buh-lee',
  melchisedec: 'mel-KIZ-uh-dek',
  mephibosheth: 'me-FIB-oh-sheth',
  mizpah: 'MIZ-pah',
  selah: 'SEE-lah',
  shibboleth: 'SHIB-oh-leth',
  tirhakah: 'tir-HAY-kuh',
  urim: 'YOO-rim',
};
// The Bible's proper names (bibleNameReadings.ts) - the words no dictionary
// transcribes, so the voice would otherwise read them off their letters. Added
// here, before the pattern below is built, so they are matched like the rest.
Object.assign(PRONOUNCE, BIBLE_NAME_READINGS);
// The names no dictionary transcribes, written in alphabetical blocks
// (bibleNameReadingsRest.ts, bibleNameReadingsRest2.ts).
Object.assign(PRONOUNCE, BIBLE_NAME_READINGS_REST);
Object.assign(PRONOUNCE, BIBLE_NAME_READINGS_REST2);
// The odd spellings no dictionary covers (rareWordReadings.ts): houghed,
// pourtrayed, tekel, sabachthani and the rest.
Object.assign(PRONOUNCE, RARE_WORD_READINGS);
// The last of the Bible's names (bibleNameReadingsRest3.ts) and the words the
// AV prints run together (joinedWordReadings.ts): the two groups a word-by-word
// sweep of the whole text found with no reading at all.
Object.assign(PRONOUNCE, BIBLE_NAME_READINGS_REST3);
Object.assign(PRONOUNCE, JOINED_WORD_READINGS);
// Whole tokens only. A second pass must not treat a generated syllable as a
// different Bible name, or leave an apostrophe-S stranded after the respelling.
const PRONOUNCE_RE = /[A-Za-z]+(?:[-'][A-Za-z]+)*(?:(?<=[sS])'(?=\W|$))?/g;

// "-eth" verbs whose stem ends in a silent e. The generic split below cuts the
// word at the stem ("tak-eth"), and a hyphen closes that syllable, so the engine
// says "tack-eth" instead of "tayk-eth". These keep the e: "take-eth".
export const ETH_SILENT_E: Record<string, string> = {
  'advantageth': 'advantage-eth',
  'agreeth': 'agree-eth', 'appeaseth': 'appease-eth', 'approveth': 'approve-eth', 'ariseth': 'arise-eth',
  'avengeth': 'avenge-eth', 'awaketh': 'awake-eth', 'backbiteth': 'backbite-eth',
  'becometh': 'become-eth', 'behaveth': 'behave-eth', 'believeth': 'believe-eth', 'bereaveth': 'bereave-eth',
  'biteth': 'bite-eth', 'blasphemeth': 'blaspheme-eth', 'breatheth': 'breathe-eth', 'calveth': 'calve-eth',
  'careth': 'care-eth', 'carrieth': 'carry-eth', 'causeth': 'cause-eth', 'ceaseth': 'cease-eth',
  'challengeth': 'challenge-eth', 'chanceth': 'chance-eth', 'changeth': 'change-eth', 'chaseth': 'chase-eth',
  'chastiseth': 'chastise-eth', 'chooseth': 'choose-eth', 'cleanseth': 'cleanse-eth', 'cleaveth': 'cleave-eth',
  'consumeth': 'consume-eth', 'continueth': 'continue-eth', 'convinceth': 'convince-eth',
  'createth': 'create-eth', 'curseth': 'curse-eth', 'deceiveth': 'deceive-eth', 'declineth': 'decline-eth',
  'defileth': 'defile-eth', 'describeth': 'describe-eth', 'deserveth': 'deserve-eth', 'desireth': 'desire-eth',
  'despiseth': 'despise-eth', 'deviseth': 'devise-eth', 'disguiseth': 'disguise-eth', 'dissembleth': 'dissemble-eth',
  'distributeth': 'distribute-eth', 'divideth': 'divide-eth', 'divineth': 'divine-eth', 'driveth': 'drive-eth',
  'dureth': 'dure-eth', 'endureth': 'endure-eth', 'enlargeth': 'enlarge-eth', 'enticeth': 'entice-eth',
  'escapeth': 'escape-eth', 'executeth': 'execute-eth', 'exerciseth': 'exercise-eth', 'fadeth': 'fade-eth',
  'foreseeth': 'foresee-eth', 'forgiveth': 'forgive-eth', 'forsaketh': 'forsake-eth', 'frameth': 'frame-eth',
  'frustrateth': 'frustrate-eth', 'graveth': 'grave-eth', 'grieveth': 'grieve-eth', 'gropeth': 'grope-eth',
  'hasteth': 'haste-eth', 'hateth': 'hate-eth', 'hideth': 'hide-eth', 'hopeth': 'hope-eth',
  'humbleth': 'humble-eth', 'imagineth': 'imagine-eth', 'imputeth': 'impute-eth', 'inclineth': 'incline-eth',
  'increaseth': 'increase-eth', 'judgeth': 'judge-eth', 'ladeth': 'lade-eth', 'leaveth': 'leave-eth',
  'liveth': 'liv-eth', 'lodgeth': 'lodge-eth', 'loatheth': 'loathe-eth', 'looseth': 'loose-eth',
  'nameth': 'name-eth', 'observeth': 'observe-eth', 'opposeth': 'oppose-eth', 'overcometh': 'overcome-eth',
  'overtaketh': 'overtake-eth', 'perceiveth': 'perceive-eth', 'persuadeth': 'persuade-eth', 'pierceth': 'pierce-eth',
  'pineth': 'pine-eth', 'praiseth': 'praise-eth', 'prepareth': 'prepare-eth', 'preserveth': 'preserve-eth',
  'procureth': 'procure-eth', 'profaneth': 'profane-eth', 'proveth': 'prove-eth', 'provideth': 'provide-eth',
  'provoketh': 'provoke-eth', 'purgeth': 'purge-eth', 'purposeth': 'purpose-eth', 'pursueth': 'pursue-eth',
  'rageth': 'rage-eth', 'raiseth': 'raise-eth', 'rebuketh': 'rebuke-eth', 'receiveth': 'receive-eth',
  'refuseth': 'refuse-eth', 'rejoiceth': 'rejoice-eth', 'relieveth': 'relieve-eth', 'removeth': 'remove-eth',
  'reproveth': 'reprove-eth', 'requireth': 'require-eth', 'rescueth': 'rescue-eth', 'reserveth': 'reserve-eth',
  'restoreth': 'restore-eth', 'revengeth': 'revenge-eth', 'rideth': 'ride-eth', 'sacrificeth': 'sacrifice-eth',
  'saluteth': 'salute-eth', 'saveth': 'save-eth', 'scaleth': 'scale-eth', 'scourgeth': 'scourge-eth',
  'seduceth': 'seduce-eth', 'separateth': 'separate-eth', 'serveth': 'serve-eth', 'shaketh': 'shake-eth',
  'shameth': 'shame-eth', 'shineth': 'shine-eth', 'signifieth': 'signify-eth', 'slideth': 'slide-eth',
  'smiteth': 'smite-eth', 'spareth': 'spare-eth', 'striketh': 'strike-eth', 'striveth': 'strive-eth',
  'subdueth': 'subdue-eth', 'sufficeth': 'suffice-eth', 'taketh': 'take-eth', 'tarrieth': 'tarry-eth', 'tasteth': 'taste-eth',
  'troubleth': 'trouble-eth', 'wasteth': 'waste-eth', 'writeth': 'write-eth',
  // Verbs in -ieth: the stem is really "-fy", and a written "i" closes the
  // syllable ("pacifi-eth" reads "pa-si-fee-eth"). Keep the y: "pacify-eth".
  'pacifieth': 'pacify-eth', 'glorifieth': 'glorify-eth', 'justifieth': 'justify-eth',
  'sanctifieth': 'sanctify-eth', 'satisfieth': 'satisfy-eth', 'multiplieth': 'multiply-eth',
  'purifieth': 'purify-eth', 'testifieth': 'testify-eth', 'magnifieth': 'magnify-eth',
  'edifieth': 'edify-eth', 'mortifieth': 'mortify-eth',
  // The same silent-e stems the table was missing, found by sweeping every
  // "-eth" word in the text: without them the generic split closed the
  // syllable ("mak-eth", "us-eth", "los-eth", "riz-eth"), and a closed stem
  // shortens the vowel - "ruleth" came out "rawleth" for exactly this reason.
  'baketh': 'bake-eth', 'baptizeth': 'baptize-eth', 'declareth': 'declare-eth',
  'liketh': 'like-eth', 'loseth': 'lose-eth', 'maketh': 'make-eth',
  'riseth': 'rise-eth', 'useth': 'use-eth', 'waketh': 'wake-eth', 'wipeth': 'wipe-eth',
  // The printed stem is only "fle", which the voice reads as a word of its own,
  // so the long e is written in.
  'fleeth': 'flee-eth',
  // Found by sweeping every "-eth" word in the text for a stem left with no
  // vowel at all ("trembl-ith", "meddl-ith", "pleas-ith"): the e stays so the
  // syllable is there, exactly as in "abide-eth".
  'pleaseth': 'please-eth', 'trembleth': 'tremble-eth', 'stumbleth': 'stumble-eth',
  'kindleth': 'kindle-eth', 'handleth': 'handle-eth', 'coupleth': 'couple-eth',
  'sprinkleth': 'sprinkle-eth', 'meddleth': 'meddle-eth', 'intermeddleth': 'intermeddle-eth',
  'entangleth': 'entangle-eth', 'bridleth': 'bridle-eth',
  // "lothe" is the Authorised spelling of loathe, so the reading is written out
  // rather than left to the engine ("loth-ith").
  'lotheth': 'loathe-eth',
};

// Wiktionary is the only external dictionary used for new speech inputs.
// Legacy Moby readings are deliberately excluded. App-authored fallbacks
// remain explicitly unverified wherever Wiktionary supplies no English IPA.
const WIKTIONARY_IPA_FLAT: Record<string, string> = Object.fromEntries(
  Object.entries(WIKTIONARY_IPA).map(([word, entry]) => [word, entry.ipa]),
);
// The archaic and obscure words, from Wiktionary (wiktionaryArchaic.ts). They
// are spread last because Wiktionary is the primary source: a word listed there
// wins over every other table.
const WIKTIONARY_ARCHAIC_FLAT: Record<string, string> = Object.fromEntries(
  Object.entries(WIKTIONARY_ARCHAIC).map(([word, entry]) => [word, entry.ipa]),
);
const REVIEWED_NAME_IPA = Object.fromEntries(Object.entries(WIKTIONARY_REVIEWED_NAMES).map(([word, entry]) => [word, entry.ipa]));
// The Greek names of the New Testament (wiktionaryGreekNames.ts), from the same
// dictionary as the Hebrew ones. They are placed with the other Wiktionary
// tables and before the reviewed names, so a name the review has already
// settled keeps that reading.
const WIKTIONARY_GREEK_FLAT = Object.fromEntries(Object.entries(WIKTIONARY_GREEK_NAMES).map(([word, entry]) => [word, entry.ipa]));
export const IPA_NAMES: Record<string, string> = {
  ...COMMON_NAME_IPA,
  ...SPOKEN_NAME_IPA,
  ...WIKTIONARY_IPA_FLAT,
  ...WIKTIONARY_ARCHAIC_FLAT,
  ...WIKTIONARY_GREEK_FLAT,
  ...REVIEWED_NAME_IPA,
  // Last, so the "-ed" adjectives keep the syllable the AV gives them: a
  // hyphenated respelling alone was being read as "bless" + "ed".
  ...ED_SYLLABLE_IPA,
  // The Authorised reading's short "a" (pass, last, after, ask, cast, half),
  // in place of the British long one the voice gives them.
  ...SHORT_A_IPA,
  // The senses a verse settles (present, record, rebel, use, increase,
  // perfect, close, torment, desert) — keyed by the token the spoken text
  // carries — and the single-sense words that are pinned as printed
  // (senseReadings.ts).
  ...SENSE_WORD_IPA,
  ...SENSE_IPA,
  // Last of all, the words a listener reported sounding wrong, written as
  // phonemes so no conversion can mangle them again (speechReadingFixes.ts).
  ...SPEECH_READING_FIX_IPA,
  ahava: 'ˈeɪheɪvə',
  ahavas: 'ˈeɪheɪvəz',
  // Listener-approved name readings, shared by recorder and native bundles.
  akkub: 'ache kub',
  akkubs: 'ache kubs',
  ahithophel: 'a high thoh fell',
  ahithophels: 'a high thoh fells',
  ahitub: 'a high tub',
  ahitubs: 'a high tubs',
  ahishar: 'a high shah',
  ahishars: 'a high shahs',
  ahisamach: 'uh high sa mack',
  ahisamachs: 'uh high sa macks',
  ahio: 'əˈhaɪəʊ',
  ahios: 'əˈhaɪəʊz',
  ahihud: 'əˈhaɪhʊd',
  ahihuds: 'əˈhaɪhʊdz',
  adrammelech: 'əˈdræməlɛtʃ',
  adrammelechs: 'əˈdræməlɛtʃɪz',
  adria: 'ˈeɪdriːə',
  adrias: 'ˈeɪdriːəz',
  achan: 'ˈeɪkən',
  achans: 'ˈeɪkənz',
  abiud: 'əˈbaɪjuːd',
  abiuds: 'əˈbaɪjuːdz',
  achim: 'ˈeɪkɪm',
  achims: 'ˈeɪkɪmz',
  // User-approved Wiktionary English IPA (revision 95938668).
  abimelech: 'əˈbɪm.əˌlɛk',
  abitubs: 'əˈbɪtəbz',
  abitub: 'əˈbɪtəb',
  abishurs: 'əˈbɪʃəz',
  abishur: 'əˈbɪʃə',
  abimelechs: 'əˈbɪməlɛks',
  abida: 'ɑːˈbaɪdə',
  abidas: 'ɑːˈbaɪdəz',
  abidan: 'ɑːˈbaɪdæn',
  abidans: 'ɑːˈbaɪdænz',
  abiasaph: 'əˈbaɪəsæf',
  abiasaphs: 'əˈbaɪəsæfs',
  abinadab: 'əˈbɪnədæb',
  abinadabs: 'əˈbɪnədæbz',
  achbor: 'ˈeɪbɔː',
  achbors: 'ˈeɪbɔːz',
  admatha: 'ædˈmæθə',
  admathas: 'ædˈmæθəz',
  adonijah: 'ədəʊnɪˈdʒɑː',
  adonijahs: 'ədəʊnɪˈdʒɑːz',
  adonikam: 'ədəʊnɪˈkæm',
  adonikams: 'ədəʊnɪˈkæmz',
};
// A plural name ("Hittites", "Jebusites") is the same name with an English
// plural ending, so it is not listed twice: the ending follows the sound it
// lands on, exactly as English forms it. Without this a verse reading "the
// Jebusites" fell back to the letters while "the Jebusite" was pinned.
const withPlural = (ipa: string) => /(?:s|z|ʃ|ʒ|tʃ|dʒ)$/.test(ipa)
  ? `${ipa}ɪz`
  : /(?:p|t|k|f|θ)$/.test(ipa) ? `${ipa}s` : `${ipa}z`;
// A name no dictionary transcribes has its reading written as syllables
// ("uh-bag-thuh"). Spoken as text, a syllable that is a word of its own is read
// as that word: "AN-tee-ok" came out "AN-tee-okay". Each such reading is turned
// into IPA once, here, so every name reaches the voice as phonemes and none is
// left to be read as a word.
export const DERIVED_IPA: Record<string, string> = {};
for (const [word, reading] of Object.entries(PRONOUNCE)) {
  if (!reading.includes('-')) continue;
  if (Object.prototype.hasOwnProperty.call(IPA_NAMES, word)) continue;
  // "fellow-disciples" and "master-builder" are English compound parts,
  // not phonetic syllables. Converting them invented vowels and lost stress.
  if (Object.prototype.hasOwnProperty.call(JOINED_ENGLISH_READINGS, word)) continue;
  DERIVED_IPA[word] = respellToIpa(reading);
}
Object.assign(IPA_NAMES, DERIVED_IPA);
// Explicit readings transcribed from the listener's correction PDF are the final
// authority for this correction set; preserve all newer main-branch entries above.
Object.assign(IPA_NAMES, PDF_PRONUNCIATION_OVERRIDES);
const LISTENER_IPA_OVERRIDES = Object.fromEntries(Object.entries(LISTENER_OVERRIDES).filter(([, entry]) => Boolean(entry.ipa)).map(([word, entry]) => [word, entry.ipa!]));
export const LISTENER_RESPELL_OVERRIDES = Object.fromEntries(Object.entries(LISTENER_OVERRIDES).filter(([, entry]) => Boolean(entry.respell)).map(([word, entry]) => [word, entry.respell!]));
Object.assign(IPA_NAMES, LISTENER_IPA_OVERRIDES);
// A listener-approved respelling supersedes any older dictionary IPA for the same headword.
for (const word of Object.keys(LISTENER_RESPELL_OVERRIDES)) delete IPA_NAMES[word];
for (const [word, ipa] of Object.entries({ ...COMMON_NAME_IPA, ...SPOKEN_NAME_IPA, ...WIKTIONARY_IPA_FLAT, ...WIKTIONARY_ARCHAIC_FLAT, ...REVIEWED_NAME_IPA, ...DERIVED_IPA, ...PDF_PRONUNCIATION_OVERRIDES })) {
  // Do not regenerate IPA from a superseded listener-approved respelling root.
  if (Object.prototype.hasOwnProperty.call(LISTENER_RESPELL_OVERRIDES, word)) continue;
  // A derived ending must never overwrite an explicitly sourced whole word.
  if (!Object.prototype.hasOwnProperty.call(IPA_NAMES, `${word}s`)) IPA_NAMES[`${word}s`] = withPlural(ipa);
  if (/s$/.test(word) && !Object.prototype.hasOwnProperty.call(IPA_NAMES, `${word}es`)) IPA_NAMES[`${word}es`] = withPlural(ipa);
}
// Listener-approved original spellings must bypass automatic speech transformations.
export const APPROVED_ORIGINAL_SPELLINGS = new Set(['sojourn', 'sojourneth', 'sojourned', 'sojourners', 'sojourning', 'swear', 'musick', 'moveth', 'saith', 'doth', 'ruleth', 'sojourner', 'sware', 'baken', 'abideth', 'acceptation', 'acre', 'acres', 'ado', 'cometh', 'assurance', 'assure', 'arrogancy', 'arrow', 'arrows', 'art', 'artificer', 'artificers', 'artillery', 'arts', 'as', 'asa', 'asahel', 'asaph', 'ascend', 'ascended', 'ascendeth', 'ascending', 'ascent', 'ascribe', 'ascribed', 'ash', 'ashamed', 'ashes', 'asia', 'aside', 'ask', 'asked', 'askest', 'asketh', 'asking', 'asleep', 'aprons', 'apt', 'arabia', 'arabian', 'arabians', 'archangel', 'archer', 'archers', 'arches', 'are', 'arguing', 'arguments', 'aright', 'arise', 'ariseth', 'arising', 'arm', 'armed', 'armenia', 'armholes', 'armies', 'armour', 'armourbearer', 'armoury', 'arms', 'army', 'arose', 'array', 'arrayed', 'arrived', 'appearances', 'appeared', 'appeareth', 'appearing', 'appease', 'appeased', 'appeaseth', 'appertain', 'appertained', 'appertaineth', 'appetite', 'apple', 'apples', 'applied', 'apply', 'appoint', 'appointed', 'appointeth', 'appointment', 'apprehend', 'apprehended', 'approach', 'approached', 'approacheth', 'approaching', 'approve', 'approved', 'approvest', 'approveth', 'approving', 'apace', 'apes', 'apiece', 'apostle', 'apostles', 'apostleship', 'apothecaries', 'apothecary', 'apparel', 'apparelled', 'apparently', 'appeal', 'appealed', 'appear', 'appearance', 'anoint', 'anointing', 'another', 'answer', 'answered', 'answerest', 'answereth', 'answering', 'ant', 'antichrist', 'antichrists', 'ants', 'any', 'apart', 'ancients', 'angel', 'angels', 'anger', 'angry', 'anguish', 'anointed', 'amen', 'amend', 'amends', 'amidst', 'among', 'amongst', 'ancient', 'always', 'am', 'amazed', 'amazement', 'ambassador', 'ambassadors', 'ambush', 'along', 'aloud', 'already', 'also', 'altar', 'altars', 'altogether', 'almighty', 'almond', 'almonds', 'almost', 'alms', 'aloes', 'alone', 'alive', 'all', 'allege', 'alleging', 'allow', 'allowed', 'allowance', 'agree', 'agreed', 'agreement', 'alabaster', 'alarm', 'alien', 'aliens', 'aged', 'afraid', 'afterward', 'afterwards', 'again', 'against', 'agony', 'afflicted', 'affliction', 'afflictions', 'afford', 'affrighted', 'afore', 'aforetime', 'advice', 'advise', 'advised', 'advocate', 'affect', 'affection', 'affections', 'advance', 'advanced', 'advantage', 'adversaries', 'adversary', 'adversity', 'adulterer', 'adulterers', 'adulteress', 'adulteries', 'adulterous', 'adultery', 'adoption', 'adorn', 'adorned', 'adorning', 'admiration', 'admired', 'admonish', 'admonished', 'admonition', 'adjure', 'adjured', 'administration', 'administrations', 'adamant', 'added', 'adders', 'addeth', 'acquitteth', 'abase', 'accursed', 'accusers', 'accuseth', 'accustomed', 'acknowledged', 'acknowledgeth', 'acknowledging', 'acknowledge', 'acknowledgement', 'acquaintance', 'acquainted', 'acquainting', 'act', 'activity', 'acts', 'abased', 'abasing', 'abated', 'abhor', 'abhorred', 'abhorrest', 'abhorreth', 'abhorring', 'abide', 'abiding', 'ability', 'abjects', 'able', 'aboard', 'abode', 'abodest', 'abolish', 'abolished', 'abominable', 'abominably', 'abomination', 'abominations', 'abound', 'abounded', 'aboundeth', 'abounding', 'about', 'above', 'abroad', 'absence', 'abstain', 'abstinence', 'abundance', 'abundant', 'abundantly', 'abused', 'abusers', 'abusing', 'accept', 'acceptable', 'acceptably', 'acceptance', 'accepted', 'acceptest', 'accepteth', 'accepting', 'access', 'accompanied', 'accompany', 'accompanying', 'accomplish', 'accomplished', 'accomplishing', 'accomplishment', 'accord', 'according', 'accordingly', 'account', 'accounted', 'accounting', 'accounts', 'accusation', 'accuse', 'accused', 'accuser']);
const APPROVED_SPEECH_REPLACEMENTS: Record<string, string> = { doeth: 'dooeth', asswaged: 'assuaged', shew: 'show', shewed: 'showed', shewing: 'showing', sheweth: 'showeth', shewn: 'shown', shewbread: 'showbread' };
for (const word of [...APPROVED_ORIGINAL_SPELLINGS, ...Object.keys(APPROVED_SPEECH_REPLACEMENTS)]) delete IPA_NAMES[word];
// Explicit British evidence supersedes older single-word approvals; contextual words are excluded from the migration table.
for (const [word, ipa] of Object.entries(RP_EVIDENCE_MIGRATION)) {
  IPA_NAMES[word] = ipa;
  APPROVED_ORIGINAL_SPELLINGS.delete(word);
  delete LISTENER_RESPELL_OVERRIDES[word];
}
// Every PCE aged occurrence means old; keep the approved two-syllable contextual reading.
APPROVED_ORIGINAL_SPELLINGS.delete('aged');
delete IPA_NAMES.aged;
// The approved spoken alias for Enos must not inherit the obsolete derived plural pin.
delete IPA_NAMES.enoss;
export const hasIpa = (word: string) => Object.prototype.hasOwnProperty.call(IPA_NAMES, word.toLowerCase());

// The respellings are written with capitals on the stressed syllable because
// that is how they are easiest to read and edit, but capitals are never sent to
// the engine: an all-caps token makes a neural voice spell it out letter by
// letter, which is what turned "Eshcol" into "E-S-H". Lower-cased here, once.
export function respell(text: string) {
  return text.replace(
    PRONOUNCE_RE,
    (word) => {
      const { root, suffix } = splitPossessive(word);
      if (APPROVED_ORIGINAL_SPELLINGS.has(root.toLowerCase())) return word;
      const listenerReading = LISTENER_RESPELL_OVERRIDES[root.toLowerCase()];
      if (listenerReading) return possessiveRespelling(listenerReading.toLowerCase(), suffix);
      if (hasIpa(word) || hasIpa(root)) return word;
      const reading = APPROVED_SPEECH_REPLACEMENTS[root.toLowerCase()] ?? PRONOUNCE[root.toLowerCase()];
      if (reading) return possessiveRespelling(reading.toLowerCase(), suffix);
      // Earlier context rules can already have respelled a possessive, such as
      // beloved's -> be-lov-ed's. Its ending must stay attached too.
      return suffix && root.includes('-') ? possessiveRespelling(root.toLowerCase(), suffix) : word;
    },
  );
}

// Split "-eth" verbs into their own final syllable. The stem keeps its silent e
// where the table above lists it, so the syllable stays open.
export function splitEth(text: string) {
  return splitVerbEndings(text, ETH_SILENT_E, hasIpa);
}

// The one entry point: clean the source markup, respell the hard words, then
// give every "-eth" verb its own final syllable. Handed "pleaseth" a neural
// voice can split it as "please" + "s" + "eth"; with the break written in it
// reads the word the way the Authorised Version is read aloud: "pleas-eth".
export function speechText(raw: string) {
  const british = respell(applyHeteronyms(normalizeSpeechText(raw), word => APPROVED_ORIGINAL_SPELLINGS.has(word.toLowerCase()) || hasIpa(word)).text);
  const preserveApproved = (word: string) => APPROVED_ORIGINAL_SPELLINGS.has(word.toLowerCase()) || hasIpa(word);
  const plain = splitEndingVowel(splitEstVerbs(splitPastSt(splitVerbEndings(british, ETH_SILENT_E, preserveApproved), preserveApproved), preserveApproved));
  return { text: plain.replace(/\bdo(?:-ith|-eth|eth)\b/gi, 'dooeth'), changed: false, revision: '' };
}