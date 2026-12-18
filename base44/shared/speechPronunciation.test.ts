import assert from 'node:assert/strict';
import test from 'node:test';
import { speechText, IPA_NAMES } from './speechText.ts';
import { buildSsml } from './speechSsml.ts';
import { normalizeSpeechText } from './normalizeSpeechText.ts';
import { SPOKEN_NAME_CORRECTIONS, needsWholeWordRepair } from './spokenNameCorrections.ts';
import { possessiveIpa } from './speechPossessives.ts';
import { pinnedIn, pinCandidatesForBook } from './pinTargets.ts';

const voice = 'en-GB-RyanNeural';
const escape = value => value.replace(/'/g, '&apos;');
const speak = text => buildSsml(speechText(text).text, voice, IPA_NAMES);
const phoneme = (text, ipa) => `<phoneme alphabet="ipa" ph="${ipa}">${escape(text)}</phoneme>`;

test('reported names remain one original word and one phoneme', () => {
  for (const [name] of Object.entries(SPOKEN_NAME_CORRECTIONS)) {
    const word = name[0].toUpperCase() + name.slice(1);
    assert.ok(speak(`${word} here.`).includes(phoneme(word, IPA_NAMES[name])), word);
    assert.ok(speak(`${word}'s son.`).includes(phoneme(`${word}'s`, possessiveIpa(IPA_NAMES[name], "'s"))), word);
  }
});

test('Genesis 11:29 pins every name and both possessives atomically', () => {
  const verse = "And Abram and Nahor took them wives: the name of Abram's wife was Sarai; and the name of Nahor's wife, Milcah, the daughter of Haran, the father of Milcah, and the father of Iscah.";
  const ssml = speak(verse);
  for (const name of ['Abram', 'Nahor', 'Sarai', 'Milcah', 'Haran', 'Iscah']) assert.ok(ssml.includes(`>${name}</phoneme>`), name);
  assert.ok(ssml.includes(phoneme("Abram's", 'ˈeɪbrəmz')));
  assert.ok(ssml.includes(phoneme("Nahor's", 'ˈneɪhɔːz')));
  assert.equal((ssml.match(/<phoneme /g) || []).length, 9);
  assert.ok(!ssml.includes('hair-un'));
  assert.ok(!ssml.includes("</phoneme>&apos;s"));
});

test('apostrophe encodings and italic boundaries preserve the whole possessive', () => {
  for (const marker of ["'", '’', '‘', 'ʼ', '\uFFFD', '\u00B6', '\u000F', '&apos;', '&#39;', '&#x27;']) {
    assert.ok(speak(`Abram${marker}s wife`).includes(phoneme("Abram's", 'ˈeɪbrəmz')), marker);
  }
  assert.equal(normalizeSpeechText("LORD'S [word]"), "Lord's word");
  assert.ok(speak("[Abram]'[s] wife").includes(phoneme("Abram's", 'ˈeɪbrəmz')));
  assert.ok(speak("LORD'S word").includes(phoneme("Lord's", 'lɔːdz')));
});

test('s, z and iz endings are inflected rather than spoken as a letter', () => {
  for (const [word, ipa] of [["Lot's", 'lɒts'], ["Abram's", 'ˈeɪbrəmz'], ["Enos's", 'ˈiːnəsɪz'], ["wife's", 'waɪfs'], ["king's", 'kɪŋz']]) {
    assert.ok(speak(`${word} house.`).includes(phoneme(word, ipa)), word);
  }
  assert.ok(speak("Jesus' sake").includes(phoneme("Jesus'", 'ˈdʒiːzəs')));
  assert.ok(speak("Moses' law").includes(phoneme("Moses'", 'ˈməʊzɪz')));
  assert.ok(speak("kings' houses").includes('kings&apos; houses'));
});

test('unpinned respellings attach endings without exposing their syllables', () => {
  // Hilkiah is IPA-pinned now, so the respelling step leaves the name to its
  // phoneme tag and only the possessive ending is added to the IPA.
  assert.equal(speechText("Hilkiah's son").text, "Hilkiah's son");
  // Herodias is IPA-pinned too, so the same applies to its possessive.
  assert.equal(speechText("Herodias' daughter").text, "Herodias' daughter");
  // The whole possessive sits inside its phoneme tag, so the ending is carried
  // by the IPA instead of being read as a letter.
  assert.ok(/<phoneme[^>]*>Hilkiah&apos;s<\/phoneme>/.test(speak("Hilkiah's son")));
  assert.ok(!buildSsml('ben-hay-dad', voice, { ben: 'ben' }).includes('<phoneme'));
  assert.equal(speechText("king's house and don't fear").text, "king's house and don't fear");
  // "beloved" is already respelled with its own syllables, so the possessive
  // ending simply follows the last one ("ed's" is read /ɪdz/).
  assert.equal(speechText("my beloved's voice").text, "my be-lov-ed's voice");
  assert.ok(speak("'Haran' here").includes(phoneme('Haran', IPA_NAMES.haran)));
});

test('every possessive is eligible for a fresh recording, without retargeting unrelated verses', () => {
  for (const raw of ["king's house", 'LORD’S word', "Moses' law", "Nahor's wife", "Hilkiah's son"]) {
    assert.ok(needsWholeWordRepair(normalizeSpeechText(raw)), raw);
    assert.ok(pinnedIn(raw), raw);
  }
  assert.equal(needsWholeWordRepair('In the beginning God created the heaven and the earth.'), false);
});

// Enable the source-wide check explicitly; ordinary unit tests need no network.
if (process.env.KJB_CHECK_BIBLE === '1') test('only affected Genesis verses receive p6 keys', async () => {
  const rows = await pinCandidatesForBook('GEN');
  assert.equal(rows.find(row => row.ref === 'GEN:11:29')?.expected, 'GEN:11:29:p6');
  assert.equal(rows.find(row => row.ref === 'GEN:12:5')?.expected, 'GEN:12:5:p6');
});
test('live adjective has explicit Wiktionary IPA without changing p10 tables or the verb', () => {
  for (const phrase of [
    "And if one man's ox hurt another's, that he die; then they shall sell the live ox, and divide the money of it; and the dead [ox] also they shall divide.",
    "And when he hath made an end of reconciling the holy [place], and the tabernacle of the congregation, and the altar, he shall bring the live goat:",
    "And Aaron shall lay both his hands upon the head of the live goat, and confess over him all the iniquities of the children of Israel, and all their transgressions in all their sins, putting them upon the head of the goat, and shall send [him] away by the hand of a fit man into the wilderness:",
    "Then flew one of the seraphims unto me, having a live coal in his hand, [which] he had taken with the tongs from off the altar:"
  ]) {
    assert.match(speechText(phrase).text, /\blighve\b/i);
    assert.ok(speak(phrase).includes(phoneme('lighve', 'laɪv')), phrase);
    assert.ok(pinnedIn(phrase), phrase);
  }
  assert.match(speechText('we shall live').text, /\bliv\b/i);
  assert.doesNotMatch(speak('we shall live'), /ph="laɪv"/);
  assert.equal(IPA_NAMES.lighve, undefined);
});

test('calve family preserves original spelling and bypasses legacy p10 IPA in speech only', () => {
  for (const word of ['calf', 'calves', 'calve', 'calved', 'calveth', "calf's", "calves'"]) {
    assert.equal(speechText(word).text, word);
    assert.doesNotMatch(speak(word), /<phoneme /, word);
    assert.doesNotMatch(buildSsml(speechText(word).text, 'en-GB-Ryan:DragonHDLatestNeural', IPA_NAMES), /<phoneme /, word);
  }
  assert.equal(IPA_NAMES.calf, 'kæf');
  assert.equal(IPA_NAMES.calves, 'kævz');
  assert.ok(pinnedIn('their cow calveth'));
  assert.ok(pinnedIn('their calf'));
  assert.ok(pinnedIn('the calves'));
});
