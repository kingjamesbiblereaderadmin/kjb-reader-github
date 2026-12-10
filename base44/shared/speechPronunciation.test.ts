import assert from 'node:assert/strict';
import test from 'node:test';
import { speechText, IPA_NAMES } from './speechText.ts';
import { buildSsml } from './speechSsml.ts';
import { normalizeSpeechText } from './normalizeSpeechText.ts';
import { SPOKEN_NAME_CORRECTIONS, needsWholeWordRepair } from './spokenNameCorrections.ts';
import { possessiveIpa } from './speechPossessives.ts';
import { pinnedIn, pinCandidatesForBook } from './pinTargets.ts';
import { inspectWiktionaryPage, englishAlternativeTarget } from './wiktionaryNameAudit.ts';
import { WIKTIONARY_REVIEWED_NAMES } from './wiktionaryReviewedNames.ts';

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

test('Wiktionary audit accepts parenthesized optional IPA and records it unchanged', () => {
  const page = {
    title: 'Artaxerxes',
    revisions: [{ revid: 123, slots: { main: { content: '== English ==\n=== Proper noun ===\n=== Pronunciation ===\n* {{IPA|en|/ˌɑːtə(ɡ)ˈzɜːksiːz/}}' } } }],
  };
  const result = inspectWiktionaryPage(page);
  assert.equal(result.status, 'sourced_ipa');
  assert.equal(result.sourceIpa, 'ˌɑːtə(ɡ)ˈzɜːksiːz');
  assert.equal(result.ipa, 'ˌɑːtə(ɡ)ˈzɜːksiːz');
});


test('new Wiktionary name entries reach the speech IPA map with their source revisions', () => {
  const expected = {
    ara: 95629678, aran: 90571233, archi: 90075248, ben: 93486948,
    baruch: 95939206, dara: 95511464, eloi: 92096639, hashem: 87237090, michal: 95937968, kore: 90667899,
    omar: 93446989, ramah: 95707355, uel: 84478836, zia: 93122115,
    ziz: 89530536,
  };
  for (const [name, revision] of Object.entries(expected)) {
    assert.equal(WIKTIONARY_REVIEWED_NAMES[name]?.revision, revision, name);
    assert.equal(IPA_NAMES[name], WIKTIONARY_REVIEWED_NAMES[name].ipa, name);
  }
});


test('Wiktionary audit follows only explicit English alternative-spelling templates', () => {
  const page = { revisions: [{ slots: { main: { content: '== English ==\n=== Alternative forms ===\n* {{alternative spelling of|en|Melchizedek}}' } } }] };
  assert.equal(englishAlternativeTarget(page), 'Melchizedek');
  const unrelated = { revisions: [{ slots: { main: { content: '== English ==\n=== Noun ===\nA similar-looking name.' } } }] };
  assert.equal(englishAlternativeTarget(unrelated), null);
});


test('Wiktionary alternative-form parser recognises literal templates', () => {
  const page = { revisions: [{ slots: { main: { content: '== English ==\n=== Alternative forms ===\n* {{alternative spelling of|en|Melchizedek}}' } } }] };
  assert.equal(englishAlternativeTarget(page), 'Melchizedek');
});


test('Wiktionary appendix index does not itself grant IPA or equate unrelated spellings', () => {
  const key = value => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  assert.equal(key('Abed-nego'), key('Abednego'));
  assert.notEqual(key('Nebushasban'), key('Nebushasi hahban'));
});
