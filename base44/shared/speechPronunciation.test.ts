import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parsePceText } from './biblePceData.ts';
import { speechSourceInventory } from './speechSourceInventory.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { speechText, IPA_NAMES } from './speechText.ts';
import { nativePronunciationTables } from './nativePronunciation.ts';
import { buildSsml } from './speechSsml.ts';
import { normalizeSpeechText } from './normalizeSpeechText.ts';
import { SPOKEN_NAME_CORRECTIONS, needsWholeWordRepair } from './spokenNameCorrections.ts';
import { possessiveIpa } from './speechPossessives.ts';
import { pinnedIn, pinCandidatesForBook, DOETH_REVISION } from './pinTargets.ts';

const voice = 'en-GB-RyanNeural';
const escape = value => value.replace(/'/g, '&apos;');
const speak = text => buildSsml(speechText(text).text, voice, IPA_NAMES);
const phoneme = (text, ipa) => `<phoneme alphabet="ipa" ph="${ipa}">${escape(text)}</phoneme>`;

test('approved doeth respelling stays whole and applies regardless of case', () => {
  assert.equal(speechText('doeth').text, 'dooeth');
  assert.equal(speechText('DOETH').text, 'dooeth');
  assert.equal(speechText('he doeth good').text, 'he dooeth good');
  assert.equal(pinnedIn('Laban doeth unto thee'), true);
  assert.equal(DOETH_REVISION, 'p22');
});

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
  // Count only the intended name tokens; ordinary words can now carry RP pins.
  const nameTags = [...ssml.matchAll(/<phoneme [^>]*>([^<]+)<\/phoneme>/g)]
    .filter(match => /^(Abram|Nahor|Sarai|Milcah|Haran|Iscah)(?:&apos;s)?$/.test(match[1]));
  assert.equal(nameTags.length, 9);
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
  for (const [word, ipa] of [["Lot's", 'lɒts'], ["Abram's", 'ˈeɪbrəmz'], ["wife's", 'waɪfs'], ["king's", 'kɪŋz']]) {
    assert.ok(speak(`${word} house.`).includes(phoneme(word, ipa)), word);
  }
  // Enos has a newer listener-approved respelling, not a British IPA entry.
  assert.equal(speechText("Enos's house.").text, "eenossiz house.");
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
test('PDF corrections reach the voice as whole British-English phoneme units', () => {
  const cases = [
    ['Aaron', 'ˈɛərən'],
    ['Abelmaim', 'ˌeɪbəlˈmeɪm'],
    ['affect', 'əˈfɛkt'],
    ['affected', 'əˈfɛktɪd'],
    ['affecteth', 'əˈfɛktɪθ'],
    ['Agate', 'ˈæɡət'],
    ['Agone', 'əˈɡɒn'],
    ['Agrippa', 'əˈɡrɪpə'],
    ['Allegory', 'ˈælɪɡəri'],
    ['Allure', 'əˈlʊə'],
    ['Apelles', 'əˈpɛliːz'],
    ['Assyria', 'əˈsɪriə'],
    ['Backbone', 'ˈbækˌbəʊn'],
    ['Bade', 'beɪd'],
    ['Baruch', 'ˈbɑːrʊk'],
    ['Balaam', 'ˈbɑːləm'],
    ['Balac', 'ˈbɑːlæk'],
    ['Beguile', 'bɪˈɡaɪl'],
    ['Brickkiln', 'ˈbrɪkˌkɪln'],
    ['Boisterous', 'ˈbɔɪstərəs'],
    ['Caterpillar', 'ˈkætəpɪlə'],
  ];
  for (const [word, ipa] of cases) {
    const ssml = speak(`${word}.`);
    assert.ok(ssml.includes(phoneme(word, ipa)), `${word}: ${ssml}`);
  }
  assert.equal(speechText('Abel-maim').text, 'Abelmaim');
  assert.equal(speechText('armourbearer').text, 'armourbearer');
  assert.equal(speechText('baken').text, 'baken');
  // Later listener approvals retain original spelling for these words; the API supplied no British IPA.
  for (const word of ['Armourbearer', 'Asia', 'Baken']) {
    assert.equal(speechText(word).text, word);
    assert.ok(!speak(word).includes('<phoneme'));
  }
});

test('all five PCE title headings expand Saint in the spoken text', () => {
  for (const name of ['Matthew', 'Mark', 'Luke', 'John']) {
    const title = 'The Gospel According to St. ' + name;
    assert.equal(normalizeSpeechText(title), 'The Gospel According to Saint ' + name);
  }
  assert.equal(normalizeSpeechText('The Revelation of St. John the Divine'), 'The Revelation of Saint John the Divine');
  assert.equal(normalizeSpeechText('ST. JOHN'), 'Saint John');
});


test('active Enos listener override is exported to native speech including possessives', () => {
  const native = nativePronunciationTables();
  assert.equal(native.respelled.enos, 'eenoss');
  assert.equal(native.respelled["enos's"], 'eenossiz');
  assert.equal(native.respelled["enos'"], 'eenoss');
  assert.equal(native.ipa.enos, undefined);
  assert.equal(native.ipa.enoss, undefined);
  assert.equal(speechText('Enos').text, 'eenoss');
  assert.equal(speechText("Enos's house").text, 'eenossiz house');
});

test('calf family uses consistent silent L and RP vowel in every context', () => {
  const native = nativePronunciationTables();
  const cases = [['calf', 'kɑːf'], ['calve', 'kɑːv'], ['calves', 'kɑːvz'], ['calveth', 'ˈkɑːvɪθ']];
  for (const [word, ipa] of cases) {
    assert.equal(IPA_NAMES[word], ipa);
    assert.equal(native.ipa[word], ipa);
    assert.equal(native.eth[word], undefined);
    assert.equal(native.respelled[word], undefined);
    assert.equal(speechText(word).text, word);
    assert.ok(speak(word).includes(phoneme(word, ipa)), word);
  }
  for (const phrase of ['when the hinds do calve', 'maketh the hinds to calve', 'their cow calveth', 'the calves of our lips']) {
    const word = phrase.match(/\b(?:calve|calves|calveth)\b/)[0];
    assert.ok(speak(phrase).includes(phoneme(word, IPA_NAMES[word])), phrase);
  }
});

test('ligure uses the traditional Wiktionary RP gemstone reading', () => {
  assert.equal(IPA_NAMES.ligure, 'ˈlɪɡjʊə');
  assert.equal(nativePronunciationTables().ipa.ligure, 'ˈlɪɡjʊə');
  assert.equal(speechText('ligure').text, 'ligure');
  assert.ok(speak('a ligure, an agate, and an amethyst').includes(phoneme('ligure', 'ˈlɪɡjʊə')));
});

test('PCE archaic -est verbs preserve their contextual stem and ordinary words remain intact', () => {
  const cases = [['abodest', 'əˈbəʊdɪst'], ['barest', 'ˈbɛərɪst'], ['closest', 'ˈkləʊzɪst'], ['meanest', 'ˈmiːnɪst']];
  const native = nativePronunciationTables();
  for (const [word, ipa] of cases) {
    assert.equal(IPA_NAMES[word], ipa);
    assert.equal(native.ipa[word], ipa);
    assert.equal(native.est[word], undefined);
    assert.equal(speechText(word).text, word);
    assert.ok(speak(word).includes(phoneme(word, ipa)), word);
  }
  for (const word of ['priest', 'forest', 'honest', 'guest', 'greatest']) assert.equal(speechText(word).text, word);
});

test('speech-only ligature normalization retains word and possessive boundaries', () => {
  assert.equal(normalizeSpeechText('Cæsar’s Judæa Æneas Œ œ'), "Caesar's Judaea Aeneas Oe oe");
  for (const word of ['Cæsar', 'Judæa', 'Æneas']) {
    const spoken = speechText(word).text;
    assert.ok(IPA_NAMES[spoken.toLowerCase()], word);
    assert.ok(speak(word).includes(phoneme(spoken, IPA_NAMES[spoken.toLowerCase()])), word);
  }
});

test('Jehovah compound names retain whole-name IPA in speech and native tables', () => {
  const native = nativePronunciationTables();
  const names = [
    ['Jehovah-jireh', 'Jehovahjireh', 'dʒɪhəvəˈdʒaɪrə'],
    ['Jehovah-nissi', 'Jehovahnissi', 'dʒɪhəvəˈnɪsaɪ'],
    ['Jehovah-shalom', 'Jehovahshalom', 'dʒɪhəvəʃɑːˈləʊm'],
  ];
  for (const [printed, joined, ipa] of names) {
    assert.equal(IPA_NAMES[printed.toLowerCase()], ipa);
    assert.equal(IPA_NAMES[joined.toLowerCase()], ipa);
    assert.equal(native.ipa[printed.toLowerCase()], ipa);
    assert.equal(native.ipa[joined.toLowerCase()], ipa);
    const spoken = speechText(printed).text;
    assert.ok([printed, joined].includes(spoken), spoken);
    assert.ok(speak(printed).includes(phoneme(spoken, ipa)), printed);
  }
});

test('read, sow, wound and live select explicit RP sense tokens', () => {
  const native = nativePronunciationTables();
  const cases = [
    ['he shall read therein', 'reed', 'riːd'],
    ['he read in the audience', 'red', 'rɛd'],
    ['Did ye never read in the scriptures', 'reed', 'riːd'],
    ['Have ye not read what David did', 'red', 'rɛd'],
    ['what ye read or acknowledge', 'reed', 'riːd'],
    ['and read it in our ears. So Baruch read it', 'red', 'rɛd'],
    ['ye shall sow the land', 'soh', 'səʊ'],
    ['the sow that was washed', 'sau', 'saʊ'],
    ['wound it in linen clothes', 'wownd', 'waʊnd'],
    ['wound him up', 'wownd', 'waʊnd'],
    ['a deadly wound', 'woond', 'wuːnd'],
    ['the live goat', 'lyve', 'laɪv'],
    ['the live ox', 'lyve', 'laɪv'],
    ['a live coal', 'lyve', 'laɪv'],
    ['they shall live', 'liv', 'lɪv'],
  ];
  for (const [raw, token, ipa] of cases) {
    assert.equal(native.ipa[token], ipa, raw);
    assert.ok(speak(raw).includes(phoneme(token, ipa)), raw);
  }
});

test('all 66 bundled books classify every read, sow, wound and live occurrence by its PCE sense', () => {
  const folder = new URL('../../ios/Watch/KJBWatch/bible/', import.meta.url);
  const files = readdirSync(folder).filter(name => /^[A-Z0-9]{3}\.json$/.test(name));
  assert.equal(files.length, 66);
  // Every occurrence not in this exact reference set is the past or passive
  // participle. Two verses contain both readings; the indices below are zero-based.
  const present = new Set([
    'DEU:17:19:0', 'DEU:31:11:0', 'ISA:29:11:0', 'ISA:29:12:0', 'ISA:34:16:0',
    'JER:36:6:0', 'JER:36:6:1', 'JER:36:15:0', 'JER:51:61:0',
    'DAN:5:7:0', 'DAN:5:8:0', 'DAN:5:15:0', 'DAN:5:16:0', 'DAN:5:17:0',
    'MAT:21:42:0', 'LUK:4:16:0', 'ACT:8:30:0', '2CO:1:13:0', 'EPH:3:4:0',
    'COL:4:16:2', 'REV:5:4:0',
  ]);
  const wrap = new Set(['JHN:19:40', 'ACT:5:6']);
  const adjective = new Set(['EXO:21:35', 'LEV:16:20', 'LEV:16:21', 'ISA:6:6']);
  const totals = { read: 0, sow: 0, wound: 0, live: 0 };
  let verses = 0;
  let chapters = 0;
  const cases = [
    ['read', /\b(?:reed|red)\b/gi, (ref, i) => present.has(ref + ':' + i) ? 'reed' : 'red'],
    ['sow', /\b(?:soh|sau)\b/gi, ref => ref === '2PE:2:22' ? 'sau' : 'soh'],
    ['wound', /\b(?:woond|wownd)\b/gi, ref => wrap.has(ref) ? 'wownd' : 'woond'],
    ['live', /\b(?:liv|lyve)\b/gi, ref => adjective.has(ref) ? 'lyve' : 'liv'],
  ];
  for (const file of files) {
    const code = file.slice(0, 3);
    const book = JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
    chapters += book.length;
    for (let c = 0; c < book.length; c++) {
      for (const v of book[c]) {
        if (!v.n || !v.t) continue;
        verses++;
        const ref = code + ':' + (c + 1) + ':' + v.n;
        for (const [word, spokenPattern, expected] of cases) {
          const source = normalizeSpeechText(v.t);
          const matches = [...source.matchAll(new RegExp('\\b' + word + '\\b', 'gi'))];
          if (!matches.length) continue;
          totals[word] += matches.length;
          const actual = [...speechText(v.t).text.matchAll(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g)]
            .map(m => m[0].toLowerCase()).filter(token => {
              spokenPattern.lastIndex = 0;
              return token.match(spokenPattern)?.[0] === token;
            });
          assert.deepEqual(actual, matches.map((_, i) => expected(ref, i)), ref + ' ' + word);
        }
      }
    }
  }
  assert.equal(chapters, 1189);
  assert.equal(verses, 31102);
  assert.deepEqual(totals, { read: 70, sow: 37, wound: 25, live: 247 });
});


test('p47 inflected contextual tokens retain a single explicit IPA pin', () => {
  for (const [raw, token, ipa] of [
    ['readeth', 'reedeth', 'ˈriːdɪθ'], ['readest', 'reedest', 'ˈriːdɪst'],
    ['reading', 'reeding', 'ˈriːdɪŋ'], ['soweth', 'soheth', 'ˈsəʊɪθ'],
    ['sowest', 'sohest', 'ˈsəʊɪst'], ['sowed', 'sohd', 'səʊd'],
    ['liveth', 'liveth', 'ˈlɪvɪθ'], ['livest', 'livest', 'ˈlɪvɪst'],
    ['leadeth', 'leedeth', 'ˈliːdɪθ'], ['leadest', 'leedest', 'ˈliːdɪst'],
    ['leading', 'leeding', 'ˈliːdɪŋ'], ['leads', 'leeds', 'liːdz'],
  ]) {
    assert.ok(speak('he ' + raw).includes(phoneme(token, ipa)), raw);
    assert.equal(nativePronunciationTables().ipa[token], ipa);
  }
});

test('offline full PCE speech source runs through normalisation, respelling and SSML', async () => {
  const bytes = readFileSync(new URL('../../ios/App/App/bible/pce-bible.txt', import.meta.url));
  let source;
  try { source = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { source = new TextDecoder('windows-1252').decode(bytes); }
  const inventory = await speechSourceInventory(parsePceText(source));
  const kinds = {};
  const words = new Map();
  const tokens = /[A-Za-z]+(?:[-'][A-Za-z]+)*(?:(?<=[sS])'(?=\W|$))?/g;
  const errors = [];

  // Retain the actual full-context output for EVERY normalized source word,
  // not just isolated dictionary lookups or hand-picked heteronyms.
  const contextualGroups = new Map();
  const alignmentExceptions = [];
  const numericUnits = [];
  let alignedOccurrences = 0;
  let unalignedOccurrences = 0;
  const decode = s => s.replace(/&(?:apos|quot|lt|gt|amp);/g, x => ({
    '&apos;': "'", '&quot;': '"', '&lt;': '<', '&gt;': '>', '&amp;': '&'
  })[x]);
  const lexical = s => [...s.matchAll(tokens)].map(m => m[0]);
  const suffixCandidates = w => [
    ...(w.includes('-') ? ['hyphenated'] : []),
    ...(/'s$|s'$/.test(w) ? ['possessive'] : []),
    ...(/eth$/.test(w) ? ['eth-candidate'] : []),
    ...(/est$/.test(w) ? ['est-candidate'] : []),
    ...(/ed$/.test(w) ? ['ed-candidate'] : []),
    ...(/ing$/.test(w) ? ['ing-candidate'] : []),
    ...(/s$/.test(w) ? ['s-candidate'] : []),
  ];
  const captureContext = (item, normal, spoken, ssml) => {
    const source = lexical(normal);
    const output = [];
    const body = ssml.slice(ssml.indexOf("'>", ssml.indexOf('<voice')) + 2, ssml.lastIndexOf('</voice>'));
    const tags = /<phoneme alphabet="ipa" ph="([^"]*)">([^<]*)<\/phoneme>/g;
    let cursor = 0;
    const plain = s => lexical(decode(s)).forEach(word => output.push({word, ipa: null}));
    for (const m of body.matchAll(tags)) {
      plain(body.slice(cursor,m.index));
      output.push({word: decode(m[2]), ipa: decode(m[1])});
      cursor = m.index + m[0].length;
    }
    plain(body.slice(cursor));
    assert.deepEqual(output.map(x => x.word), lexical(spoken), item.ref + ' SSML word preservation');
    const numbers = normal.match(/\d+/g) || [];
    if (numbers.length) numericUnits.push({ref:item.ref, source:numbers, spoken:spoken.match(/\d+/g) || [], text:spoken});
    // Equal token counts give a positional candidate, not a semantic proof.
    // Unequal counts are never silently dropped or force-aligned.
    if (source.length !== output.length) {
      unalignedOccurrences += source.length;
      alignmentExceptions.push({ref:item.ref, kind:item.kind, source, output, normal, spoken});
      return;
    }
    source.forEach((original, index) => {
      const word = original.toLowerCase();
      const actual = output[index];
      const key = JSON.stringify([word, actual.word.toLowerCase(), actual.ipa]);
      let group = contextualGroups.get(key);
      if (!group) {
        group = {word, spoken:actual.word.toLowerCase(), ipa:actual.ipa,
          suffixCandidates:suffixCandidates(word), status:'semantic-review-required', occurrences:0, refs:[]};
        contextualGroups.set(key, group);
      }
      group.occurrences++;
      group.refs.push(item.ref + ':' + index);
      alignedOccurrences++;
    });
  };

  for (const item of inventory.items) {
    kinds[item.kind] = (kinds[item.kind] || 0) + 1;
    const normal = normalizeSpeechText(item.text);
    const spoken = speechText(item.text).text;
    const ssml = buildSsml(spoken, voice, IPA_NAMES);
    captureContext(item, normal, spoken, ssml);
    if (!normal || !spoken || !ssml.endsWith('</voice></speak>') || /\uFFFD/.test(spoken)) errors.push(item.ref);
    for (const m of normal.matchAll(tokens)) {
      const w = m[0].toLowerCase();
      const entry = words.get(w) || { word: w, occurrences: 0, firstRef: item.ref };
      entry.occurrences++;
      words.set(w, entry);
    }
  }
  const rows = [...words.values()].sort((a,b) => a.word.localeCompare(b.word)).map(entry => {
    const spoken = speechText(entry.word).text;
    const ipa = IPA_NAMES[spoken.toLowerCase()] || IPA_NAMES[spoken.toLowerCase().replace(/-/g,'')] || null;
    return { ...entry, isolatedSpeech: spoken, isolatedIPA: ipa,
      status: ipa ? 'explicit-pin-not-source-certified' : spoken !== entry.word ? 'respelling-or-rule-not-source-certified' : 'default-reading-not-source-certified' };
  });
  const counts = {};
  for (const row of rows) counts[row.status] = (counts[row.status] || 0) + 1;
  const contextual = {
    alignedOccurrences, unalignedOccurrences, alignmentExceptions, numericUnits,
    groups: [...contextualGroups.values()].sort((a,b) => a.word.localeCompare(b.word)),
    note: 'Every normalized lexical occurrence is retained. Equal-length token alignment is provisional; suffix labels are spelling candidates, not grammatical classification. IPA tags are actual SSML output, not independent pronunciation evidence.'
  };
  assert.equal(alignedOccurrences + unalignedOccurrences, rows.reduce((n,r)=>n+r.occurrences,0));
  const report = { contextual, ...{ books: inventory.books, chapters: inventory.chapters, verses: inventory.verses }, kinds, uniqueForms: rows.length, occurrences: rows.reduce((n,r)=>n+r.occurrences,0), counts, pipelineErrors: errors, pronunciationVerified: false, note: 'Isolated readings are diagnostic only, not occurrence-level sense certification or listening evidence.', rows };
  if (process.env.PCE_SPEECH_REPORT) writeFileSync(process.env.PCE_SPEECH_REPORT, JSON.stringify(report,null,2));
  console.log('FULL_PCE_SPEECH_COVERAGE ' + JSON.stringify({ ...report, rows: undefined, contextual: { alignedOccurrences, unalignedOccurrences, alignmentExceptions: alignmentExceptions.length, numericUnits: numericUnits.length, groups: contextualGroups.size } }));
  assert.equal(inventory.books,66);
  assert.equal(kinds.verse,31102);
  assert.equal(kinds.chapter,1189);
  assert.equal(kinds.bookName,66);
  assert.equal(kinds.bookTitle,66);
  assert.equal(kinds.titlePage,2);
  assert.equal(kinds.stanza,22);
  assert.equal(kinds.ending,2);
  assert.ok(kinds.superscription > 0 && kinds.colophon > 0);
  assert.deepEqual(errors, []);
});


test('checked-in native pronunciation tables match the shared generated table', () => {
  const expected = nativePronunciationTables();
  for (const path of ['../../ios/App/App/bible/pronunciation.json', '../../ios/Watch/KJBWatch/bible/pronunciation.json']) {
    const bundled = JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
    assert.deepEqual(bundled, expected, path);
  }
});


test('RP roots retain the long vowel in command and plant archaic inflections', () => {
  for (const [sentence, word, ipa] of [
    ['All that thou commandest us we will do', 'commandest', 'kəˈmɑːndɪst'],
    ['the LORD commandeth', 'commandeth', 'kəˈmɑːndɪθ'],
    ['she planteth a vineyard', 'planteth', 'ˈplɑːntɪθ'],
  ]) assert.ok(speak(sentence).includes(phoneme(word, ipa)), word);
});


test('desert and deserts retain the context-selected RP pins in every PCE verse', () => {
  const pins = nativePronunciationTables().ipa;
  for (const [raw, token, ipa] of [
    ['in the desert', 'dezert', 'ˈdɛzət'],
    ['in deserts', 'dezerts', 'ˈdɛzəts'],
    ['render to them their desert', 'dessert', 'dɪˈzɜːt'],
    ['according to their deserts', 'desserts', 'dɪˈzɜːts'],
  ]) {
    assert.ok(speak(raw).includes(phoneme(token, ipa)), raw);
    assert.equal(pins[token], ipa);
  }
  const folder = new URL('../../ios/Watch/KJBWatch/bible/', import.meta.url);
  const files = readdirSync(folder).filter(name => /^[A-Z0-9]{3}\.json$/.test(name));
  assert.equal(files.length, 66);
  const recompense = new Set(['PSA:28:4', 'EZK:7:27']);
  const found = new Set();
  let total = 0;
  for (const file of files) {
    const book = JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
    for (let c = 0; c < book.length; c++) for (const v of book[c]) {
      if (!v.n || !v.t) continue;
      const matches = [...normalizeSpeechText(v.t).matchAll(/\bdesert(s?)\b/gi)];
      if (!matches.length) continue;
      const ref = file.slice(0,3) + ':' + (c+1) + ':' + v.n;
      const expected = matches.map(m => (recompense.has(ref) ? 'dessert' : 'dezert') + m[1].toLowerCase());
      const actual = [...speechText(v.t).text.matchAll(/\b(?:dezert|dessert)s?\b/gi)].map(m=>m[0].toLowerCase());
      assert.deepEqual(actual, expected, ref);
      for (const token of expected) assert.ok(speak(v.t).toLowerCase().includes(phoneme(token, pins[token]).toLowerCase()), ref + ' ' + token);
      if (recompense.has(ref)) found.add(ref);
      total += matches.length;
    }
  }
  assert.deepEqual([...found].sort(), [...recompense].sort());
  assert.ok(total > 40);
});

// Wiktionary conduct: verb /kənˈdʌkt/, noun /ˈkɒndʌkt/.
// All three occurrences in the bundled PCE are verbs, not the noun.
test('conduct has verb stress in every PCE occurrence', async () => {
  const bytes = readFileSync(new URL('../../ios/App/App/bible/pce-bible.txt', import.meta.url));
  let source;
  try { source = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { source = new TextDecoder('windows-1252').decode(bytes); }
  const inventory = await speechSourceInventory(parsePceText(source));
  const refs = [];
  for (const item of inventory.items) {
    if (!/\bconduct\b/i.test(item.text)) continue;
    assert.ok(speak(item.text).includes(phoneme('conduct', 'kənˈdʌkt')), item.ref);
    refs.push(item.ref);
  }
  assert.equal(refs.length, 3);
  assert.equal(nativePronunciationTables().ipa.conduct, 'kənˈdʌkt');
});

// Saved Wiktionary RP evidence and regular inflections of those attested roots.
test('RP BATH vowels and write survive legacy short-A overrides', () => {
  const pins = nativePronunciationTables().ipa;
  const expected = {
  "pass": "pɑːs",
  "passest": "ˈpɑːsɪst",
  "passeth": "ˈpɑːsɪθ",
  "grass": "ɡrɑːs",
  "rather": "ˈrɑːðə",
  "staff": "stɑːf",
  "path": "pɑːθ",
  "casting": "ˈkɑːstɪŋ",
  "castest": "ˈkɑːstɪst",
  "casteth": "ˈkɑːstɪθ",
  "dance": "dɑːns",
  "chance": "tʃɑːns",
  "enchantment": "ɪnˈtʃɑːntmənt",
  "enchantments": "ɪnˈtʃɑːntmənts",
  "examples": "ɪɡˈzɑːmpl̩z",
  "task": "tɑːsk",
  "bath": "bɑːθ",
  "advantageth": "ədˈvɑːntɪdʒɪθ",
  "blasting": "ˈblɑːstɪŋ",
  "fasted": "ˈfɑːstɪd",
  "commandments": "kəˈmɑːndmənts",
  "craftsmen": "ˈkrɑːftsmən",
  "write": "raɪt"
};
  for (const [word, ipa] of Object.entries(expected)) {
    assert.equal(IPA_NAMES[word], ipa, word);
    assert.equal(pins[word], ipa, word);
    assert.ok(speak(word).includes(phoneme(word, ipa)), word);
  }
});

// All bow/lead references were compared with the bundled PCE; the noun and verb cannot share a dictionary-first reading.
test('bow and lead select the correct contextual whole-word phonemes in every PCE verse', () => {
  const weapon = new Set(["GEN:9:13","GEN:9:14","GEN:9:16","GEN:27:3","GEN:48:22","GEN:49:24","JOS:24:12","1SA:18:4","2SA:1:18","2SA:1:22","2SA:22:35","1KI:22:34","2KI:6:22","2KI:9:24","2KI:13:15","2KI:13:16","1CH:5:18","1CH:12:2","2CH:17:17","2CH:18:33","JOB:20:24","JOB:29:20","PSA:7:12","PSA:11:2","PSA:18:34","PSA:37:14","PSA:44:6","PSA:46:9","PSA:58:7","PSA:76:3","PSA:78:57","ISA:21:15","ISA:41:2","ISA:66:19","JER:6:23","JER:9:3","JER:46:9","JER:49:35","JER:50:14","JER:50:29","JER:50:42","JER:51:3","LAM:2:4","LAM:3:12","EZK:1:28","EZK:39:3","HOS:1:5","HOS:1:7","HOS:2:18","HOS:7:16","AMO:2:15","HAB:3:9","ZEC:9:10","ZEC:9:13","ZEC:10:4","REV:6:2"]);
  const metal = new Set(["EXO:15:10","NUM:31:22","JOB:19:24","JER:6:29","EZK:22:18","EZK:22:20","EZK:27:12","ZEC:5:7","ZEC:5:8"]);
  const folder = new URL('../../ios/Watch/KJBWatch/bible/', import.meta.url);
  const files = readdirSync(folder).filter(name => /^[A-Z0-9]{3}\.json$/.test(name));
  assert.equal(files.length, 66);
  const totals = {bow:0,lead:0};
  const pins = nativePronunciationTables().ipa;
  for (const [alias,ipa] of Object.entries({"boh":"bəʊ","bohz":"bəʊz","boughd":"baʊd","bougheth":"ˈbaʊɪθ","bough-ith":"ˈbaʊɪθ","boughing":"ˈbaʊɪŋ","tair":"tɛə","ay-jid":"ˈeɪdʒɪd"})) assert.equal(pins[alias],ipa,alias);
  for(const file of files) {
    const book = JSON.parse(readFileSync(new URL(file,folder),'utf8'));
    for(let c=0;c<book.length;c++) for(const v of book[c]) {
      if(!v.n || !v.t) continue;
      const ref = file.slice(0,3)+':'+(c+1)+':'+v.n;
      const source = normalizeSpeechText(v.t);
      for (const [word,expected,pattern] of [['bow',weapon.has(ref)?'boh':'bough',/\b(?:boh|bough)\b/gi],['lead',metal.has(ref)?'led':'leed',/\b(?:led|leed)\b/gi]]) {
        const count = [...source.matchAll(new RegExp('\\b'+word+'\\b','gi'))].length;
        if(!count) continue;
        totals[word] += count;
        // Printed 'led' or 'bough' can share the output spelling, so ensure the selected reading is present at least once per target occurrence.
        const actual = [...speechText(v.t).text.matchAll(pattern)].map(m=>m[0].toLowerCase());
        assert.ok(actual.filter(a=>a===expected).length >= count, ref+' '+word+' '+actual);
        assert.ok(speak(v.t).toLowerCase().includes(phoneme(expected,pins[expected]).toLowerCase()),ref+' '+expected);
      }
    }
  }
  assert.deepEqual(totals,{bow:99,lead:60});
});

test('all PCE use and uses occurrences have explicit noun or verb phonemes', () => {
  const nouns = new Set(["LEV:7:24","DEU:26:14","2SA:1:18","1CH:28:15","ROM:1:26","ROM:1:27","EPH:4:29","2TI:2:21","HEB:5:14"]);
  const pins = nativePronunciationTables().ipa;
  const folder = new URL('../../ios/Watch/KJBWatch/bible/', import.meta.url);
  const files = readdirSync(folder).filter(name => /^[A-Z0-9]{3}\.json$/.test(name));
  assert.equal(files.length, 66);
  const totals = {noun:0,verb:0,plural:0};
  for(const file of files) {
    const book = JSON.parse(readFileSync(new URL(file,folder),'utf8'));
    for(let c=0;c<book.length;c++) for(const v of book[c]) {
      if(!v.n || !v.t) continue;
      const ref = file.slice(0,3)+':'+(c+1)+':'+v.n;
      const source = normalizeSpeechText(v.t);
      const expected = [...source.matchAll(/\buses?\b/gi)].map(m=>m[0].toLowerCase()==='uses'?'yoos-es':nouns.has(ref)?'yoos':'yooz');
      if(!expected.length) continue;
      const actual = [...speechText(v.t).text.matchAll(/\b(?:yoos-es|yoos|yooz)\b/gi)].map(m=>m[0].toLowerCase());
      assert.deepEqual(actual,expected,ref);
      for(const alias of expected) {
        assert.ok(speak(v.t).toLowerCase().includes(phoneme(alias,pins[alias]).toLowerCase()),ref+' '+alias);
        totals[alias==='yoos'?'noun':alias==='yooz'?'verb':'plural']++;
      }
    }
  }
  assert.deepEqual(totals,{noun:9,verb:26,plural:1});
  assert.equal(pins.yooz,'juːz');
  assert.equal(pins.yoos,'juːs');
  assert.equal(pins['yoos-es'],'ˈjuːsɪz');
});

test('slander family and useth preserve their RP root pronunciations', () => {
  const pins = nativePronunciationTables().ipa;
  for (const [word,ipa] of Object.entries({"slander":"ˈslɑːndə","slanders":"ˈslɑːndəz","slandered":"ˈslɑːndəd","slanderers":"ˈslɑːndərəz","slanderest":"ˈslɑːndərɪst","slandereth":"ˈslɑːndərɪθ","slanderous":"ˈslɑːndərəs","slanderously":"ˈslɑːndərəsli","useth":"ˈjuːzɪθ"})) {
    assert.equal(IPA_NAMES[word],ipa,word);
    assert.equal(pins[word],ipa,word);
    assert.ok(speak(word).includes(phoneme(word,ipa)),word);
  }
});

test('RP content-word evidence batch reaches the shared and native phoneme tables', () => {
  const pins = nativePronunciationTables().ipa;
  const expected = {
  "people": "ˈpiːpəl",
  "came": "keɪm",
  "land": "lænd",
  "go": "ɡəʊ",
  "hand": "hænd",
  "made": "meɪd",
  "now": "naʊ",
  "earth": "ɜːθ",
  "great": "ɡreɪt",
  "name": "neɪm",
  "brought": "brɔːt",
  "know": "nəʊ",
  "bring": "brɪŋ",
  "offering": "ˈɒfərɪŋ",
  "place": "pleɪs",
  "word": "wɜːd",
  "heard": "hɜːd",
  "evil": "ˈiːvəl",
  "hundred": "ˈhʌndrəd",
  "done": "dʌn",
  "thing": "θɪŋ",
  "law": "lɔː",
  "thousand": "ˈθaʊzənd",
  "voice": "vɔɪs",
  "sword": "sɔːd",
  "work": "wɜːk",
  "gold": "ɡəʊld",
  "face": "feɪs",
  "found": "faʊnd",
  "glory": "ˈɡlɔːri",
  "fear": "fɪə",
  "water": "ˈwɔːtə",
  "altar": "ˈɔːltə",
  "year": "jɪə",
  "head": "hɛd",
  "bread": "brɛd",
  "woman": "ˈwʊmən",
  "right": "raɪt",
  "cause": "kɔːz",
  "tabernacle": "ˈtæbənækl̩",
  "love": "lʌv",
  "night": "naɪt",
  "wilderness": "ˈwɪldənəs",
  "deliver": "dɪˈlɪvə",
  "spoken": "ˈspəʊkən",
  "turn": "tɜːn",
  "stand": "stænd",
  "light": "laɪt",
  "mother": "ˈmʌðə",
  "offer": "ˈɒfə",
  "anger": "ˈæŋɡə",
  "morning": "ˈmɔːnɪŋ",
  "gone": "ɡɒn",
  "part": "pɑːt",
  "walk": "wɔːk",
  "oil": "ɔɪl",
  "angel": "ˈeɪndʒəl",
  "child": "tʃaɪld",
  "call": "kɔːl",
  "certain": "ˈsɜːtən",
  "ground": "ɡraʊnd",
  "third": "θɜːd",
  "second": "ˈsɛkənd",
  "slain": "sleɪn",
  "country": "ˈkʌntri",
  "wall": "wɔːl",
  "number": "ˈnʌmbə",
  "women": "ˈwɪmɪn",
  "throne": "θrəʊn",
  "river": "ˈrɪvə",
  "body": "ˈbɒdi",
  "knowledge": "ˈnɒlɪdʒ",
  "reign": "reɪn",
  "throughout": "θruːˈaʊt",
  "forty": "ˈfɔːti",
  "born": "bɔːn",
  "hearken": "ˈhɑːkən",
  "remember": "rɪˈmɛmbə",
  "offered": "ˈɒfəd",
  "south": "saʊθ",
  "break": "breɪk",
  "wood": "wʊd",
  "burn": "bɜːn",
  "north": "nɔːθ",
  "sought": "sɔːt",
  "prayer": "prɛə",
  "cloud": "klaʊd",
  "entered": "ˈɛntəd",
  "fight": "faɪt",
  "beginning": "bɪˈɡɪnɪŋ",
  "woe": "wəʊ",
  "lamb": "læm",
  "iron": "ˈaɪən",
  "minister": "ˈmɪnɪstə",
  "portion": "ˈpɔːʃən",
  "wrought": "rɔːt",
  "ought": "ɔːt",
  "understand": "ˌʌndəˈstænd",
  "glad": "ɡlæd",
  "sold": "səʊld",
  "taught": "tɔːt",
  "thought": "θɔːt",
  "true": "truː",
  "abroad": "əˈbrɔːd",
  "eight": "eɪt",
  "song": "sɒŋ",
  "remain": "rɪˈmeɪn",
  "hill": "hɪl",
  "youth": "juːθ",
  "worthy": "ˈwɜːði",
  "comfort": "ˈkʌmfət",
  "crown": "kraʊn",
  "fool": "fuːl",
  "golden": "ˈɡəʊldən",
  "think": "θɪŋk",
  "chariot": "ˈtʃæriət",
  "fought": "fɔːt",
  "neck": "nɛk",
  "watch": "wɒtʃ",
  "evening": "ˈiːvnɪŋ",
  "loud": "laʊd",
  "deborah": "ˈdɛbərə",
  "respite": "ˈrɛspɪt",
  "examples": "ɪɡˈzɑːmpl̩z"
};
  for (const [word,ipa] of Object.entries(expected)) {
    assert.equal(IPA_NAMES[word],ipa,word);
    assert.equal(pins[word],ipa,word);
    assert.ok(speak(word).includes(phoneme(word,ipa)),word);
  }
});

test('PCE close, excuse, refuse, object and wind families use contextual RP pins', () => {
  const pins = nativePronunciationTables().ipa;
  const folder = new URL('../../ios/Watch/KJBWatch/bible/', import.meta.url);
  const files = readdirSync(folder).filter(name => /^[A-Z0-9]{3}\.json$/.test(name));
  assert.equal(files.length,66);
  const totals = {};
  const cases = {
    close: ref=>ref==='AMO:9:11'?'cloze':'close',
    closest: ()=> 'closest',
    excuse: ref=>['LUK:14:18','ROM:1:20'].includes(ref)?'ex-kyoos':'excuse',
    refuse: ref=>['1SA:15:9','LAM:3:45','AMO:8:6'].includes(ref)?'reffyooss':'refuse',
    object: ()=> 'ob-ject',
    wind: ()=> 'wind',
    winds: ()=> 'winds',
    winding: ()=> 'winding',
    wicked: ()=> 'wicked'
  };
  for(const file of files) {
    const book = JSON.parse(readFileSync(new URL(file,folder),'utf8'));
    for(let c=0;c<book.length;c++) for(const v of book[c]) {
      if(!v.n || !v.t) continue;
      const ref=file.slice(0,3)+':'+(c+1)+':'+v.n;
      for(const [word,choose] of Object.entries(cases)) {
        const count=[...normalizeSpeechText(v.t).matchAll(new RegExp('\\b'+word+'\\b','gi'))].length;
        if(!count) continue;
        const alias=choose(ref);
        const tag=phoneme(alias,pins[alias]).toLowerCase();
        assert.ok(pins[alias],ref+' '+alias);
        assert.ok(speak(v.t).toLowerCase().split(tag).length-1>=count,ref+' '+word+' '+alias);
        totals[word]=(totals[word]||0)+count;
      }
    }
  }
  assert.deepEqual(totals,{close:11,closest:1,excuse:3,refuse:26,object:1,wind:123,winds:23,winding:3,wicked:344});
  for(const [word,ipa] of Object.entries({"reffyooss":"ˈrɛfjuːs","blest":"blɛst","curst":"kɜːst","learnd":"lɜːnd"})) assert.equal(pins[word],ipa,word);
});


test('native Swift dispatch covers every shared contextual word and the seven restored IPA aliases', () => {
  const shared = readFileSync(new URL('./heteronyms.ts', import.meta.url), 'utf8');
  const swift = readFileSync(new URL('../../ios/Watch/KJBWatch/Pronunciation.swift', import.meta.url), 'utf8');
  const sharedWords = shared.match(/const WORD = \/\\b\(\?:([^)]*)\)\\b\/gi/);
  const nativeWords = swift.match(/senseWords: Set<String> = \[([\s\S]*?)\]/);
  assert.ok(sharedWords && nativeWords, 'context dispatch declarations');
  const expected = sharedWords[1].split('|').sort();
  const actual = [...nativeWords[1].matchAll(/"([a-z]+)"/g)].map(m => m[1]).sort();
  assert.deepEqual(actual, expected, 'all shared context words must reach Swift sense selection');
  const pins = nativePronunciationTables().ipa;
  const examples = [
    ['present thyself', 'pre-sent'],
    ['to record', 're-cord'],
    ['they rebel', 're-bel'],
    ['if riches increase', 'in-crease'],
    ['will perfect that', 'per-fect'],
    ['to torment us', 'tor-ment'],
    ['the separate place', 'sep-rat']
  ];
  for (const [phrase, alias] of examples) {
    assert.ok(pins[alias], alias);
    assert.ok(swift.includes('"' + alias + '"'), 'native alias ' + alias);
    assert.ok(speak(phrase).toLowerCase().includes(phoneme(alias, pins[alias]).toLowerCase()), phrase);
  }
});


test('derived archaic RP verb forms are pinned throughout all 66 books', () => {
  const expected = {
  "ceaseth": "ˈsiːsɪθ",
  "chargest": "ˈtʃɑːdʒɪst",
  "chastenest": "ˈtʃeɪsənɪst",
  "chasteneth": "ˈtʃeɪsənɪθ",
  "chastiseth": "tʃæˈstaɪzɪθ",
  "cherisheth": "ˈtʃɛrɪʃɪθ",
  "choosest": "ˈtʃuːzɪst",
  "chooseth": "ˈtʃuːzɪθ",
  "clothest": "ˈkləʊðɪst",
  "concealeth": "kənˈsiːlɪθ",
  "concerneth": "kənˈsɜːnɪθ",
  "condemnest": "kənˈdɛmɪst",
  "condemneth": "kənˈdɛmɪθ",
  "confirmeth": "kənˈfɜːmɪθ",
  "continueth": "kənˈtɪnjuːɪθ",
  "crownest": "ˈkraʊnɪst",
  "crowneth": "ˈkraʊnɪθ",
  "cuttest": "ˈkʌtɪst",
  "cutteth": "ˈkʌtɪθ",
  "darkeneth": "ˈdɑːkənɪθ",
  "decayeth": "dɪˈkeɪɪθ",
  "defendest": "dɪˈfɛndɪst",
  "delayeth": "dɪˈleɪɪθ",
  "denieth": "dɪˈnaɪɪθ",
  "departeth": "dɪˈpɑːtɪθ",
  "descendeth": "dɪˈsɛndɪθ",
  "deserveth": "dɪˈzɜːvɪθ",
  "disappointeth": "dɪsəˈpɔɪntɪθ",
  "dissolvest": "dɪˈzɒlvɪst",
  "divideth": "dɪˈvaɪdɪθ",
  "doubteth": "ˈdaʊtɪθ",
  "dreameth": "ˈdriːmɪθ",
  "drieth": "ˈdraɪɪθ",
  "driveth": "ˈdraɪvɪθ",
  "endeth": "ˈɛndɪθ",
  "enlargeth": "ɪnˈlɑːdʒɪθ",
  "establisheth": "ɪˈstæblɪʃɪθ",
  "exerciseth": "ˈɛksəsaɪzɪθ",
  "fashioneth": "ˈfæʃənɪθ",
  "fighteth": "ˈfaɪtɪθ"
};
  const pins = nativePronunciationTables().ipa;
  const folder = new URL('../../ios/Watch/KJBWatch/bible/', import.meta.url);
  const files = readdirSync(folder).filter(name => /^[A-Z0-9]{3}\.json$/.test(name));
  assert.equal(files.length, 66);
  const found = new Set();
  const pattern = new RegExp('\\b(?:' + Object.keys(expected).join('|') + ')\\b', 'gi');
  for (const [word, ipa] of Object.entries(expected)) {
    assert.equal(pins[word], ipa, word);
    assert.ok(speak(word).includes(phoneme(word, ipa)), word);
  }
  for (const file of files) {
    const book = JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
    for (const chapter of book) for (const verse of chapter) {
      if (!verse.n || !verse.t) continue;
      const matches = [...normalizeSpeechText(verse.t).matchAll(pattern)];
      if (!matches.length) continue;
      const ssml = speak(verse.t).toLowerCase();
      const counts = {};
      for (const match of matches) {
        const word = match[0].toLowerCase();
        found.add(word);
        counts[word] = (counts[word] || 0) + 1;
      }
      for (const [word, count] of Object.entries(counts)) {
        assert.ok(ssml.split(phoneme(word, expected[word]).toLowerCase()).length - 1 >= count, file + ':' + verse.n + ' ' + word);
      }
    }
  }
  assert.deepEqual([...found].sort(), Object.keys(expected).sort());
});


test('second batch of derived archaic RP forms applies to every PCE occurrence', () => {
  const expected = {
  "considerest": "kənˈsɪdərɪst",
  "considereth": "kənˈsɪdərɪθ",
  "coverest": "ˈkʌvərɪst",
  "covereth": "ˈkʌvərɪθ",
  "criest": "ˈkraɪɪst",
  "crieth": "ˈkraɪɪθ",
  "deliverest": "dɪˈlɪvərɪst",
  "delivereth": "dɪˈlɪvərɪθ",
  "desirest": "dɪˈzaɪərɪst",
  "desireth": "dɪˈzaɪərɪθ",
  "devoureth": "dɪˈvaʊərɪθ",
  "discovereth": "dɪˈskʌvərɪθ",
  "dishonourest": "dɪsˈɒnərɪst",
  "dishonoureth": "dɪsˈɒnərɪθ",
  "entereth": "ˈɛntərɪθ",
  "erreth": "ˈɜːrɪθ",
  "flourisheth": "ˈflʌrɪʃɪθ",
  "foameth": "ˈfəʊmɪθ",
  "followeth": "ˈfɒləʊɪθ",
  "forbeareth": "fɔːˈbɛərɪθ",
  "forbiddeth": "fəˈbɪdɪθ",
  "frustrateth": "frʌˈstreɪtɪθ",
  "gropeth": "ˈɡrəʊpɪθ",
  "hearest": "ˈhɪərɪst",
  "heareth": "ˈhɪərɪθ",
  "hearkeneth": "ˈhɑːkənɪθ",
  "heweth": "ˈhjuːɪθ",
  "hindereth": "ˈhɪndərɪθ",
  "honourest": "ˈɒnərɪst",
  "honoureth": "ˈɒnərɪθ",
  "hurleth": "ˈhɜːlɪθ",
  "knocketh": "ˈnɒkɪθ",
  "laugheth": "ˈlɑːfɪθ",
  "leaveneth": "ˈlɛvənɪθ",
  "licketh": "ˈlɪkɪθ",
  "loatheth": "ˈləʊðɪθ",
  "lodgest": "ˈlɒdʒɪst",
  "lodgeth": "ˈlɒdʒɪθ",
  "mockest": "ˈmɒkɪst",
  "mocketh": "ˈmɒkɪθ",
  "mourneth": "ˈmɔːnɪθ",
  "nourisheth": "ˈnʌrɪʃɪθ",
  "occupieth": "ˈɒkjʊpaɪɪθ",
  "openest": "ˈəʊpənɪst",
  "openeth": "ˈəʊpənɪθ",
  "opposest": "əˈpəʊzɪst",
  "opposeth": "əˈpəʊzɪθ",
  "ordaineth": "ɔːˈdeɪnɪθ",
  "ordereth": "ˈɔːdərɪθ",
  "overcometh": "ˌəʊvəˈkʌmɪθ",
  "owest": "ˈəʊɪst",
  "oweth": "ˈəʊɪθ",
  "pardoneth": "ˈpɑːdənɪθ",
  "perceivest": "pəˈsiːvɪst",
  "perceiveth": "pəˈsiːvɪθ",
  "perisheth": "ˈpɛrɪʃɪθ",
  "persecutest": "ˈpɜːsɪkjuːtɪst",
  "pertaineth": "pəˈteɪnɪθ",
  "pondereth": "ˈpɒndərɪθ",
  "possessest": "pəˈzɛsɪst",
  "possesseth": "pəˈzɛsɪθ",
  "preachest": "ˈpriːtʃɪst",
  "preacheth": "ˈpriːtʃɪθ",
  "preservest": "prəˈzɜːvɪst",
  "preserveth": "prəˈzɜːvɪθ",
  "prevailest": "prɪˈveɪlɪst",
  "prevaileth": "prɪˈveɪlɪθ",
  "preventest": "prɪˈvɛntɪst",
  "proceedeth": "prəˈsiːdɪθ",
  "proclaimeth": "prəʊˈkleɪmɪθ",
  "profiteth": "ˈprɒfɪtɪθ",
  "prolongeth": "prəʊˈlɒŋɪθ",
  "prospereth": "ˈprɒspərɪθ",
  "provoketh": "prəˈvəʊkɪθ",
  "purgeth": "ˈpɜːdʒɪθ",
  "receiveth": "rɪˈsiːvɪθ",
  "refuseth": "rɪˈfjuːzɪθ",
  "reignest": "ˈreɪnɪst",
  "reigneth": "ˈreɪnɪθ",
  "remainest": "rɪˈmeɪnɪst",
  "remaineth": "rɪˈmeɪnɪθ",
  "rememberest": "rɪˈmɛmbərɪst",
  "remembereth": "rɪˈmɛmbərɪθ",
  "removeth": "rɪˈmuːvɪθ",
  "reproachest": "rɪˈprəʊtʃɪst",
  "reproacheth": "rɪˈprəʊtʃɪθ",
  "requirest": "rɪˈkwaɪərɪst",
  "requireth": "rɪˈkwaɪərɪθ",
  "restoreth": "rɪˈstɔːrɪθ",
  "returneth": "rɪˈtɜːnɪθ",
  "revealeth": "rɪˈviːlɪθ",
  "rideth": "ˈraɪdɪθ",
  "roareth": "ˈrɔːrɪθ",
  "runnest": "ˈrʌnɪst",
  "runneth": "ˈrʌnɪθ",
  "sanctifieth": "ˈsæŋktɪfaɪɪθ",
  "savest": "ˈseɪvɪst",
  "saveth": "ˈseɪvɪθ",
  "scattereth": "ˈskætərɪθ",
  "scornest": "ˈskɔːnɪst",
  "scorneth": "ˈskɔːnɪθ",
  "searchest": "ˈsɜːtʃɪst",
  "searcheth": "ˈsɜːtʃɪθ",
  "seduceth": "sɪˈdjuːsɪθ",
  "sendest": "ˈsɛndɪst",
  "sendeth": "ˈsɛndɪθ",
  "serveth": "ˈsɜːvɪθ",
  "sewest": "ˈsəʊɪst",
  "seweth": "ˈsəʊɪθ",
  "sharpeneth": "ˈʃɑːpənɪθ",
  "slumbereth": "ˈslʌmbərɪθ",
  "smelleth": "ˈsmɛlɪθ",
  "speakest": "ˈspiːkɪst",
  "speaketh": "ˈspiːkɪθ",
  "spendest": "ˈspɛndɪst",
  "spendeth": "ˈspɛndɪθ",
  "striketh": "ˈstraɪkɪθ",
  "sufferest": "ˈsʌfərɪst",
  "suffereth": "ˈsʌfərɪθ",
  "sufficeth": "səˈfaɪsɪθ",
  "swimmest": "ˈswɪmɪst",
  "swimmeth": "ˈswɪmɪθ",
  "tarrieth": "ˈtærɪɪθ",
  "thirsteth": "ˈθɜːstɪθ",
  "uncovereth": "ʌnˈkʌvərɪθ",
  "usest": "ˈjuːzɪst",
  "vomiteth": "ˈvɒmɪtɪθ",
  "wanderest": "ˈwɒndərɪst",
  "wandereth": "ˈwɒndərɪθ",
  "wanteth": "ˈwɒntɪθ",
  "washest": "ˈwɒʃɪst",
  "worshippeth": "ˈwɜːʃɪpɪθ"
};
  const pins = nativePronunciationTables().ipa;
  const folder = new URL('../../ios/Watch/KJBWatch/bible/', import.meta.url);
  const files = readdirSync(folder).filter(name => /^[A-Z0-9]{3}\.json$/.test(name));
  assert.equal(files.length, 66);
  const found = new Set();
  const pattern = new RegExp('\\b(?:' + Object.keys(expected).join('|') + ')\\b', 'gi');
  for (const [word, ipa] of Object.entries(expected)) {
    assert.equal(pins[word], ipa, word);
    assert.ok(speak(word).includes(phoneme(word, ipa)), word);
  }
  for (const file of files) {
    const book = JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
    for (const chapter of book) for (const verse of chapter) {
      if (!verse.n || !verse.t) continue;
      const matches = [...normalizeSpeechText(verse.t).matchAll(pattern)];
      if (!matches.length) continue;
      const ssml = speak(verse.t).toLowerCase();
      const counts = {};
      for (const match of matches) {
        const word = match[0].toLowerCase();
        found.add(word);
        counts[word] = (counts[word] || 0) + 1;
      }
      for (const [word, count] of Object.entries(counts)) {
        assert.ok(ssml.split(phoneme(word, expected[word]).toLowerCase()).length - 1 >= count, file + ':' + verse.n + ' ' + word);
      }
    }
  }
  assert.deepEqual([...found].sort(), Object.keys(expected).sort());
});


test('selected labelled content forms and archaic variants reach the shared and native tables', () => {
  const expected = {
  "carriest": "ˈkærɪɪst",
  "carrieth": "ˈkærɪɪθ",
  "causest": "ˈkɔːzɪst",
  "changest": "ˈtʃeɪndʒɪst",
  "consulteth": "kənˈsʌltɪθ",
  "consumeth": "kənˈsjuːmɪθ",
  "converteth": "kənˈvɜːtɪθ",
  "dasheth": "ˈdæʃɪθ",
  "directeth": "dɪˈrɛktɪθ",
  "discerneth": "dɪˈsɜːnɪθ",
  "disguiseth": "dɪsˈɡaɪzɪθ",
  "distributeth": "dɪˈstrɪbjuːtɪθ",
  "draweth": "ˈdrɔːɪθ",
  "dresseth": "ˈdrɛsɪθ",
  "entreateth": "ɪnˈtriːtɪθ",
  "escapeth": "ɪˈskeɪpɪθ",
  "exaltest": "ɪɡˈzɔːltɪst",
  "exhorteth": "ɪɡˈzɔːtɪθ",
  "findest": "ˈfaɪndɪst",
  "findeth": "ˈfaɪndɪθ",
  "forgettest": "fəˈɡɛtɪst",
  "forgetteth": "fəˈɡɛtɪθ",
  "formeth": "ˈfɔːmɪθ",
  "forsaketh": "fəˈseɪkɪθ",
  "gatherest": "ˈɡæðərɪst",
  "gathereth": "ˈɡæðərɪθ",
  "gloriest": "ˈɡlɔːrɪɪst",
  "glorieth": "ˈɡlɔːrɪɪθ",
  "groaneth": "ˈɡrəʊnɪθ",
  "groweth": "ˈɡrəʊɪθ",
  "looseth": "ˈluːsɪθ",
  "observest": "əbˈzɜːvɪst",
  "observeth": "əbˈzɜːvɪθ",
  "oughtest": "ˈɔːtɪst",
  "performeth": "pəˈfɔːmɪθ",
  "pitieth": "ˈpɪtɪɪθ",
  "preparest": "prɪˈpɛərɪst",
  "prepareth": "prɪˈpɛərɪθ",
  "procureth": "prəˈkjʊərɪθ",
  "proveth": "ˈpruːvɪθ",
  "purifieth": "ˈpjʊərɪfaɪɪθ",
  "pursueth": "pəˈsjuːɪθ",
  "puttest": "ˈpʊtɪst",
  "putteth": "ˈpʊtɪθ",
  "rejecteth": "rɪˈdʒɛktɪθ",
  "renewest": "rɪˈnjuːɪst",
  "reproveth": "rɪˈpruːvɪθ",
  "resisteth": "rɪˈzɪstɪθ",
  "saluteth": "səˈluːtɪθ",
  "strengtheneth": "ˈstrɛŋθənɪθ",
  "subdueth": "səbˈdjuːɪθ",
  "tasteth": "ˈteɪstɪθ",
  "tempteth": "ˈtɛmptɪθ",
  "troublest": "ˈtrʌbəlɪst",
  "troubleth": "ˈtrʌbəlɪθ",
  "understandest": "ˌʌndəˈstændɪst",
  "understandeth": "ˌʌndəˈstændɪθ",
  "valuest": "ˈvæljuːɪst",
  "weareth": "ˈwɛərɪθ",
  "wearieth": "ˈwɪərɪɪθ",
  "withholdeth": "wɪθˈhəʊldɪθ",
  "brown": "braʊn",
  "carbuncle": "ˈkɑːbʌŋkl̩",
  "care": "kɛə",
  "certainly": "ˈsɜːtn̩li",
  "certainty": "ˈsɜːtn̩ti",
  "cheerful": "ˈtʃɪəfl̩",
  "choose": "tʃuːz",
  "chronicles": "ˈkrɒnɪkl̩z",
  "circuit": "ˈsɜːkɪt",
  "clearer": "ˈklɪərə",
  "clouds": "ˈklaʊdz",
  "cockle": "ˈkɒkl̩",
  "coffin": "ˈkɒfɪn",
  "coral": "ˈkɒrəl",
  "count": "kaʊnt",
  "course": "kɔːs",
  "cousin": "ˈkʌzn̩",
  "cud": "kʌd",
  "curtain": "ˈkɜːtn̩",
  "dear": "dɪə",
  "defer": "dɪˈfɜː",
  "delay": "dɪˈleɪ",
  "den": "ˈdɛn",
  "egg": "ɛɡ",
  "err": "ɜː",
  "erred": "ɜːd",
  "eternal": "ɪˈtɜːnl̩",
  "event": "ɪˈvɛnt",
  "fasten": "ˈfɑːsn̩",
  "fastened": "ˈfɑːsn̩d",
  "fellow": "ˈfɛləʊ",
  "fighting": "ˈfaɪtɪŋ",
  "fine": "ˈfaɪn",
  "firm": "fɜːm",
  "folks": "fəʊks",
  "forgotten": "fəˈɡɒtn̩",
  "frustrate": "frʌˈstreɪt",
  "gardens": "ˈɡɑːdn̩z",
  "gender": "ˈdʒɛndə",
  "gentle": "ˈdʒɛntl̩",
  "girdle": "ˈɡɜːdl̩",
  "glutton": "ˈɡlʌtn̩",
  "gore": "ɡɔː",
  "hairy": "ˈhɛəri",
  "harden": "ˈhɑːdn̩",
  "hardened": "ˈhɑːdn̩d",
  "health": "ˈhɛlθ",
  "hollow": "ˈhɒləʊ",
  "imprisonment": "ɪmˈprɪzn̩mənt",
  "isle": "aɪl",
  "leg": "lɛɡ",
  "letter": "ˈlɛtə",
  "lick": "lɪk",
  "lightning": "ˈlaɪtnɪŋ",
  "liver": "ˈlɪvə",
  "longing": "ˈlɒŋɪŋ",
  "lose": "luːz",
  "lover": "ˈlʌvə",
  "mail": "meɪl",
  "manifold": "ˈmænɪˌfəʊld",
  "marrow": "ˈmærəʊ",
  "mast": "mɑːst",
  "maw": "mɔː",
  "mean": "miːn",
  "member": "ˈmɛmbə",
  "mend": "mɛnd",
  "mention": "ˈmɛnʃn̩",
  "merciful": "ˈmɜːsɪfl̩",
  "merry": "ˈmɛri",
  "myrtle": "ˈmɜːtl̩",
  "narrow": "ˈnærəʊ",
  "nature": "ˈneɪtʃə",
  "nobleman": "ˈnəʊbl̩mən",
  "nobles": "ˈnəʊbl̩z",
  "notable": "ˈnəʊtəbl̩",
  "observation": "ˌɒbzəˈveɪʃn̩",
  "omitted": "əʊˈmɪtɪd",
  "pair": "pɛə",
  "palsy": "ˈpælzi",
  "pardon": "ˈpɑːdn̩",
  "pernicious": "pəˈnɪʃəs",
  "physician": "fɪˈzɪʃn̩",
  "pierce": "pɪəs",
  "porter": "ˈpɔːtə",
  "pour": "pɔː",
  "powerful": "ˈpaʊəfl̩",
  "price": "ˈpraɪs",
  "prize": "ˈpraɪz",
  "profitable": "ˈprɒfɪtəbl̩",
  "promotion": "prəˈməʊʃn̩",
  "pronounce": "prəˈnaʊns",
  "prophecy": "ˈprɒfɪsi",
  "prophesy": "ˈprɒfɪsaɪ",
  "proud": "ˈpraʊd",
  "purple": "ˈpɜːpl̩",
  "purpose": "ˈpɜːpəs",
  "refrain": "rɪˈfreɪn",
  "resort": "rɪˈzɔːt",
  "rotten": "ˈrɒtn̩",
  "rowing": "ˈrəʊɪŋ",
  "saddle": "ˈsædl̩",
  "sapphire": "ˈsæfaɪə",
  "sew": "səʊ",
  "shore": "ʃɔː",
  "shroud": "ˈʃraʊd",
  "singer": "ˈsɪŋə",
  "single": "ˈsɪŋɡl̩",
  "snow": "snəʊ",
  "sore": "sɔː",
  "sting": "ˈstɪŋ",
  "stir": "stɜː",
  "stolen": "ˈstəʊln̩",
  "stroke": "strəʊk",
  "study": "ˈstʌdi",
  "swallow": "ˈswɒləʊ",
  "swim": "swɪm",
  "tare": "tɛə",
  "tarry": "ˈtæri",
  "taunt": "tɔːnt",
  "thrones": "θrəʊnz",
  "tolerable": "ˈtɒlərəbl̩",
  "tongs": "tɒŋz",
  "trance": "trɑːns",
  "trow": "trəʊ",
  "turning": "ˈtɜːnɪŋ",
  "turtle": "ˈtɜːtl̩",
  "unmerciful": "ʌnˈmɜːsɪfl̩",
  "unprofitable": "ʌnˈprɒfɪtəbl̩",
  "vexation": "vɛkˈseɪʃn̩",
  "want": "wɒnt",
  "ware": "ˈwɛə",
  "warm": "wɔːm",
  "wonderful": "ˈwʌndəfl̩",
  "wrap": "ræp",
  "wrestle": "ˈrɛsl̩",
  "yellow": "ˈjɛləʊ"
};
  const pins = nativePronunciationTables().ipa;
  const folder = new URL('../../ios/Watch/KJBWatch/bible/', import.meta.url);
  const files = readdirSync(folder).filter(name => /^[A-Z0-9]{3}\.json$/.test(name));
  assert.equal(files.length, 66);
  const found = new Set();
  const pattern = new RegExp('\\b(?:' + Object.keys(expected).join('|') + ')\\b', 'gi');
  for (const [word, ipa] of Object.entries(expected)) {
    assert.equal(pins[word], ipa, word);
    assert.ok(speak(word).includes(phoneme(word, ipa)), word);
  }
  for (const file of files) {
    const book = JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
    for (const chapter of book) for (const verse of chapter) {
      if (!verse.n || !verse.t) continue;
      const normalized = normalizeSpeechText(verse.t);
      const matches = [...normalized.matchAll(pattern)];
      if (!matches.length) continue;
      const ssml = speak(verse.t).toLowerCase();
      const counts = {};
      for (const match of matches) {
        if (/[-']/.test(normalized[match.index - 1] || '') || /[-']/.test(normalized[match.index + match[0].length] || '')) continue;
        const word = match[0].toLowerCase();
        found.add(word);
        counts[word] = (counts[word] || 0) + 1;
      }
      for (const [word, count] of Object.entries(counts)) {
        assert.ok(ssml.split(phoneme(word, expected[word]).toLowerCase()).length - 1 >= count, file + ':' + verse.n + ' ' + word);
      }
    }
  }
  assert.deepEqual([...found].sort(), Object.keys(expected).sort());
});


test('context audit: default pins and corrected PCE noun and verb branches', () => {
  const expected = {
  "present": "ˈprɛzənt",
  "record": "ˈrɛkɔːd",
  "increase": "ˈɪnkriːs",
  "perfect": "ˈpɜːfɪkt",
  "separate": "ˈsɛpəreɪt",
  "teareth": "ˈtɛərɪθ",
  "woundeth": "ˈwuːndɪθ",
  "spreadest": "ˈsprɛdɪst",
  "spreadeth": "ˈsprɛdɪθ",
  "seemeth": "ˈsiːmɪθ",
  "writest": "ˈraɪtɪst",
  "writeth": "ˈraɪtɪθ",
  "separateth": "ˈsɛpəreɪtɪθ",
  "prophesieth": "ˈprɒfɪsaɪɪθ"
};
  const pins = nativePronunciationTables().ipa;
  for (const [word, ipa] of Object.entries(expected)) assert.equal(pins[word], ipa, word);
  const examples = [
  [
    "a present for Esau",
    "present"
  ],
  [
    "the time then present",
    "present"
  ],
  [
    "that ye present your bodies",
    "pre-sent"
  ],
  [
    "we do not present our supplications",
    "pre-sent"
  ],
  [
    "where I record my name",
    "re-cord"
  ],
  [
    "my record is true",
    "record"
  ],
  [
    "if riches increase",
    "in-crease"
  ],
  [
    "they increase in riches",
    "in-crease"
  ],
  [
    "things that increase vanity",
    "in-crease"
  ],
  [
    "increase our faith",
    "in-crease"
  ],
  [
    "the increase of his house",
    "increase"
  ],
  [
    "maketh increase of the body",
    "increase"
  ],
  [
    "with a perfect heart",
    "perfect"
  ],
  [
    "will perfect that which concerneth me",
    "per-fect"
  ],
  [
    "undefiled separate from sinners",
    "sep-rat"
  ],
  [
    "separate thyself",
    "separate"
  ],
  [
    "he teareth the arm",
    "teareth"
  ],
  [
    "he woundeth",
    "woundeth"
  ],
  [
    "he spreadeth",
    "spreadeth"
  ],
  [
    "thou writest",
    "writest"
  ]
];
  for (const [phrase, alias] of examples) assert.ok(speak(phrase).toLowerCase().includes(phoneme(alias, pins[alias]).toLowerCase()), phrase);
});

// Batch 001: shared source, actual speech pipeline and checked-in native parity.
test('alphabetical RP batch 001 pins direct and derived readings across bundles', () => {
  const expected = {
  "abhor": "əbˈhɔː",
  "abhorred": "əbˈhɔːd",
  "able": "ˈeɪbəl",
  "about": "əˈbaʊt",
  "abundance": "əˈbʌndəns",
  "abasing": "əˈbeɪsɪŋ",
  "abhorrest": "əbˈhɔːrɪst",
  "abhorreth": "əbˈhɔːrɪθ",
  "abhorring": "əbˈhɔːrɪŋ",
  "abideth": "əˈbaɪdɪθ",
  "abiding": "əˈbaɪdɪŋ",
  "abominations": "əˌbɒmɪˈneɪʃənz",
  "abounded": "əˈbaʊndɪd",
  "aboundeth": "əˈbaʊndɪθ",
  "abused": "əˈbjuːzd",
  "abusers": "əˈbjuːzəz"
};
  const native = nativePronunciationTables();
  for (const path of ['ios/App/App/bible/pronunciation.json', 'ios/Watch/KJBWatch/bible/pronunciation.json']) {
    const bundled = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(bundled.revision, native.revision);
    for (const [word, ipa] of Object.entries(expected)) assert.equal(bundled.ipa[word], ipa, path + ': ' + word);
  }
  for (const [word, ipa] of Object.entries(expected)) {
    assert.equal(IPA_NAMES[word], ipa, word);
    assert.equal(native.ipa[word], ipa, word);
    assert.ok(speak(word).includes(phoneme(word, ipa)), word);
  }
  for (const [phrase, word] of [['in abasing myself', 'abasing'], ['the land that thou abhorrest', 'abhorrest'], ['his life abhorreth bread', 'abhorreth'], ['an abhorring unto all flesh', 'abhorring'], ['all that abideth not the fire', 'abideth'], ['a furious man aboundeth in transgression', 'aboundeth'], ['abused her all the night', 'abused']]) {
    assert.ok(speak(phrase).includes(phoneme(word, expected[word])), phrase);
  }
});

// Alphabetical batch 002, independent direct evidence and regular derivation.
test('alphabetical RP batch 002 shares the same whole-word pins across bundles', () => {
  const expected = {
  "accept": "əkˈsɛpt",
  "accepted": "əkˈsɛptɪd",
  "accomplish": "əˈkʌmplɪʃ",
  "accomplished": "əˈkʌmplɪʃt",
  "accusation": "ˌækjʊˈzeɪʃən",
  "abusing": "əˈbjuːzɪŋ",
  "acceptest": "əkˈsɛptɪst",
  "accepteth": "əkˈsɛptɪθ",
  "accepting": "əkˈsɛptɪŋ",
  "accomplishing": "əˈkʌmplɪʃɪŋ",
  "accused": "əˈkjuːzd",
  "accusers": "əˈkjuːzəz",
  "accuseth": "əˈkjuːzɪθ",
  "acknowledged": "əkˈnɒlɪdʒd",
  "acknowledgement": "əkˈnɒlɪdʒmənt",
  "acknowledgeth": "əkˈnɒlɪdʒɪθ",
  "acknowledging": "əkˈnɒlɪdʒɪŋ",
  "acts": "ækts",
  "adjured": "əˈdʒʊəd"
};
  const native = nativePronunciationTables();
  for (const path of ['ios/App/App/bible/pronunciation.json', 'ios/Watch/KJBWatch/bible/pronunciation.json']) {
    const bundled = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(bundled.revision, native.revision);
    for (const [word, ipa] of Object.entries(expected)) assert.equal(bundled.ipa[word], ipa, path + ': ' + word);
  }
  for (const [word, ipa] of Object.entries(expected)) {
    assert.equal(IPA_NAMES[word], ipa, word);
    assert.equal(native.ipa[word], ipa, word);
    assert.ok(speak(word).includes(phoneme(word, ipa)), word);
  }
  for (const [phrase, word] of [['as not abusing it', 'abusing'], ['neither acceptest thou', 'acceptest'], ['that accepteth not the persons', 'accepteth'], ['accomplishing the service', 'accomplishing'], ['that accuseth you', 'accuseth'], ['he that acknowledgeth the Son', 'acknowledgeth'], ['Joshua adjured them', 'adjured']]) assert.ok(speak(phrase).includes(phoneme(word, expected[word])), phrase);
});


test('Selah interjections use the approved SEE-luh alias, not the place name', () => {
  assert.equal(normalizeSpeechText('Selah.'), 'seeluh.');
  assert.equal(normalizeSpeechText('Selah: then'), 'seeluh: then');
  assert.equal(speechText('Selah.').text, 'seeluh.');
  assert.equal(normalizeSpeechText('and took Selah by war'), 'and took Selah by war');
  assert.equal(normalizeSpeechText('Methuselah.'), 'Methuselah.');
});

test('favour and favours remain whole, without changing other inflections', () => {
  assert.equal(normalizeSpeechText('Favour and favours.'), 'favor and favors.');
  assert.equal(speechText('favour').text, 'favor');
  assert.equal(speechText('favours').text, 'favors');
  assert.equal(normalizeSpeechText('favoured favourest favourable'), 'favoured favourest favourable');
});
