import { verseTone } from './verseTone.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { speechText, IPA_NAMES } from './speechText.ts';
import { buildSsml } from './speechSsml.ts';
import { normalizeSpeechText } from './normalizeSpeechText.ts';
import { SPOKEN_NAME_CORRECTIONS, needsWholeWordRepair } from './spokenNameCorrections.ts';
import { possessiveIpa } from './speechPossessives.ts';
import { pinnedIn, pinCandidatesForBook } from './pinTargets.ts';

const voice = 'en-GB-Ryan:DragonHDLatestNeural';
const escape = value => value.replace(/'/g, '&apos;');
const speak = text => buildSsml(speechText(text).text, voice, IPA_NAMES);
const phoneme = (text, ipa) => `<phoneme alphabet="ipa" ph="${ipa}">${escape(text)}</phoneme>`;

test('reported names remain one original word and one phoneme', () => {
  for (const [name] of Object.entries(SPOKEN_NAME_CORRECTIONS)) {
    // Selah is the separately reviewed liturgical term, not a generic proper name.
    if (name === 'selah' || name === 'levi' || name === 'leviticus') continue;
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
  assert.ok(ssml.includes(phoneme("daughter", "ˈdɔːtə")));
  assert.equal((ssml.match(/<phoneme /g) || []).length, 10);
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
  assert.equal(speechText("my beloved's voice").text, "my beloved's voice");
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
    assert.match(speechText(phrase).text, /\blive\b/i);
    assert.ok(speak(phrase).includes(phoneme('live', 'laɪv')), phrase);
    assert.ok(pinnedIn(phrase), phrase);
  }
  assert.match(speechText('we shall live').text, /\blive\b/i);
  assert.doesNotMatch(speak('we shall live'), /ph="laɪv"/);
  assert.equal(IPA_NAMES.lighve, undefined);
});

test('calve family preserves original spelling with approved British IPA', () => {
  for (const [word, ipa] of Object.entries({calf:'kɑːf', calves:'kɑːvz', calve:'kɑːv', calved:'kɑːvd', calveth:'ˈkɑːvɪθ'})) {
    assert.equal(speechText(word).text, word);
    assert.ok(speak(word).includes(phoneme(word, ipa)), word);
  }
  assert.equal(IPA_NAMES.calf, 'kæf');
  assert.equal(IPA_NAMES.calves, 'kævz');
  assert.ok(pinnedIn('their cow calveth'));
});

test('approved SSML register: active listener decisions supersede historical samples', () => {
  const register = JSON.parse(readFileSync(new URL('../../reports/pronunciation-audit/contextual-listener-approvals.json', import.meta.url), 'utf8'));
  const report = register.entries.filter(e => e.status === 'listener-approved');
  assert.equal(report.length, register.approved_sample_count);
  for (const {word,text,ipa,method,occurrence} of report) {
    const sample = text || word;
    const ssml = speak(sample);
    if (occurrence != null) {
      const printed = sample.match(new RegExp('\\b' + word + '\\b','gi')) ?? [];
      const tags = ssml.match(new RegExp('<phoneme alphabet="ipa" ph="[^"]+">' + word + '</phoneme>', 'gi')) ?? [];
      assert.equal(tags.length, printed.length, ssml);
      assert.ok(occurrence >= 1 && occurrence <= printed.length, ssml);
      assert.equal(tags[occurrence-1],phoneme(printed[occurrence-1],ipa),ssml);
      continue;
    }
    const printed = sample.match(new RegExp('\\b' + word + '\\b', 'i'))?.[0];
    if (method === 'ssml-ipa') assert.ok(printed && ssml.includes(phoneme(printed,ipa)), word + ': ' + ssml);
    if (method === 'original-spelling') {
      assert.ok(printed && speechText(sample).text.toLowerCase().includes(word), word);
      assert.doesNotMatch(ssml, new RegExp('>' + word + '</phoneme>', 'i'), word);
    }
  }

  assert.match(speechText("A broken and a contrite heart, O God, thou wilt not despise.").text, /\bcontrite\b/i);
  assert.doesNotMatch(speak("A broken and a contrite heart, O God, thou wilt not despise."), />contrite<\/phoneme>/i);
  assert.match(speechText("It contemneth the rod of my son, as every tree.").text, /\bcontemneth\b/i);
  assert.doesNotMatch(speak("It contemneth the rod of my son, as every tree."), />contemneth<\/phoneme>/i);
  assert.match(speechText("Because they rebelled against the words of God, and contemned the counsel of the most High.").text, /\bcontemned\b/i);
  assert.doesNotMatch(speak("Because they rebelled against the words of God, and contemned the counsel of the most High."), />contemned<\/phoneme>/i);
  assert.match(speechText("Wherefore doth the wicked contemn God?").text, /\bcontemn\b/i);
  assert.doesNotMatch(speak("Wherefore doth the wicked contemn God?"), />contemn<\/phoneme>/i);
  assert.ok(speak("As the camel, and the hare, and the coney.").includes(phoneme("coney","ˈkʌni")));
  assert.ok(speak("The conies are but a feeble folk, yet make they their houses in the rocks;").includes(phoneme("conies","ˈkʌniz")));
  assert.ok(speak("The Conies.").includes(phoneme("Conies","ˈkʌniz")));
  for (const sample of ["Whence comest thou?", "I have need to be baptized of thee, and comest thou to me?"]) {
    assert.match(speechText(sample).text, /\bcomest\b/i);
    assert.doesNotMatch(speak(sample), />comest<\/phoneme>/i);
  }
  for (const sample of ["Behold, this dreamer cometh.", "He that cometh to me shall never hunger."]) {
    assert.match(speechText(sample).text, /\bcometh\b/i);
    assert.ok(speak(sample).includes(phoneme('cometh', 'ˈkʌmɪθ')));
  }
  assert.match(speechText('With the hoofs of his horses').text, /\bhoofs\b/);
  assert.doesNotMatch(speak('With the hoofs of his horses'), />hoofs<\/phoneme>/i);
  assert.match(speechText('Or of them that divide the cloven hoof.').text, /\bhoof\b/);
  assert.doesNotMatch(speak('Or of them that divide the cloven hoof.'), />hoof<\/phoneme>/i);
  for (const {word,text} of [{"word":"clave","text":"And clave the wood for the burnt offering."},{"word":"clave","text":"And Orpah kissed her mother in law; but Ruth clave unto her."},{"word":"cleave","text":"And he shall cleave it with the wings thereof."},{"word":"cleave","text":"And shall cleave unto his wife."},{"word":"cleaveth","text":"My soul cleaveth unto the dust."},{"word":"cleaveth","text":"And cleaveth the cleft into two claws."},{"word":"cloven","text":"And there appeared unto them cloven tongues like as of fire."},{"word":"cloven","text":"Or of them that divide the cloven hoof."}]) {
    const preserved = new RegExp("\\b" + word + "\\b", "i");
    assert.match(speechText(text).text, preserved);
    assert.doesNotMatch(speak(text), new RegExp(">" + word + "</phoneme>", "i"));
  }
  assert.equal(IPA_NAMES.clave, "kleɪv");
  assert.equal(IPA_NAMES.dinah, 'ˈdaɪnə');
  assert.equal(IPA_NAMES.perizzites, 'ˈpɜːɪzzaɪtɪs');
  assert.match(speechText('And Dinah the daughter of Leah').text, /\bDinah\b/);
  assert.ok(speak('And Dinah the daughter of Leah').includes(phoneme('Dinah', 'ˈdaɪnə')));
  assert.match(speechText('Among the Canaanites and the Perizzites').text, /\bPerizzites\b/);
  assert.ok(speak('Among the Canaanites and the Perizzites').includes(phoneme('Perizzites', 'ˈpɜːɪzzaɪtɪs')));
  assert.equal(IPA_NAMES.perizzite, 'ˈpɜːɪzaɪt');
  assert.match(speechText('and the Perizzite').text, /\bPerizzite\b/);
  assert.ok(speak('and the Perizzite').includes(phoneme('Perizzite', 'ˈpɜːɪzaɪt')));
  assert.equal(IPA_NAMES.doth, 'dʌθ');
  for (const sample of ["Doth God pervert judgment?", "Doth a fountain send forth at the same place sweet water and bitter?", "And doth he speak?"]) {
    assert.match(speechText(sample).text, /\bdoth\b/i);
    assert.doesNotMatch(speak(sample), />doth<\/phoneme>/i);
  }
  const doestDoeth = speak("But when thou doest alms, let not thy left hand know what thy right hand doeth.");
  assert.ok(doestDoeth.includes(phoneme("doest","ˈduːəst")));
  assert.ok(doestDoeth.includes(phoneme('doeth', 'ˈduːɪθ')));
  assert.match(speechText("If thou doest well").text, /\bdoest\b/);
  for (const sample of ["for he doeth whatsoever pleaseth him", "But he that doeth truth cometh to the light"]) {
    assert.match(speechText(sample).text, /\bdoeth\b/);
    assert.ok(speak(sample).includes(phoneme('doeth', 'ˈduːɪθ')));
  }
  for (const text of ["Lord, if thou hadst been here, my brother had not died.", "If thou hadst known, even thou, at least in this thy day."]) {
    assert.match(speechText(text).text, /\bhadst\b/i);
    assert.doesNotMatch(speak(text), />hadst<\/phoneme>/i);
  }
  assert.equal(IPA_NAMES.hath, undefined);
  assert.ok(speak("Hath God said").includes(phoneme("Hath","hæθ")));
  assert.doesNotMatch(speak("Thomas, because thou hast seen me, thou hast believed."), />hast<\/phoneme>/i);
  assert.equal(IPA_NAMES.hast, undefined);
  assert.doesNotMatch(speak("Hast thou eaten"), />hast<\/phoneme>/i);
  assert.match(speechText('an end of tithing').text, /\btithing\b/);
  assert.ok(speak('an end of tithing').includes(phoneme('tithing','taɪðɪŋ')));
  const fullTithingVerse = "When thou hast made an end of tithing all the tithes of thine increase the third year, which is the year of tithing, and hast given it unto the Levite, the stranger, the fatherless, and the widow, that they may eat within thy gates, and be filled;";
  assert.equal(speak(fullTithingVerse).split(phoneme('tithing','taɪðɪŋ')).length - 1, 2);
  assert.ok(speak(fullTithingVerse).includes(phoneme('tithes','taɪðz')));
  assert.ok(speak(fullTithingVerse).includes(phoneme('Levite',IPA_NAMES.levite)));
  assert.equal(IPA_NAMES.tithing,'ˈtaɪðɪŋ');
  assert.equal(speak('with the Levites, when the Levites take tithes').split(phoneme('Levites','ˈliː.vaɪts')).length - 1, 2);
  assert.equal(IPA_NAMES.levites,'ˈliːvaɪtɪs');
  assert.match(speechText('and scourgeth every son').text, /\bscourgeth\b/i);
  assert.doesNotMatch(speak('and scourgeth every son'), />scourgeth<\/phoneme>/i);
  assert.match(speechText('his name called Levi').text, /\bLevi\b/);
  assert.doesNotMatch(speak('his name called Levi'), />Levi<\/phoneme>/);
  assert.match(speechText('called Leviticus').text, /\bLeviticus\b/);
  assert.doesNotMatch(speak('called Leviticus'), />Leviticus<\/phoneme>/);
  assert.match(speechText('linen breeches').text, /\bbreeches\b/);
  assert.doesNotMatch(speak('linen breeches'), />breeches<\/phoneme>/);
  assert.ok(speak('the chastisement of our peace').includes(phoneme('chastisement','tʃæˈstaɪzmənt')));
  assert.ok(speak('as a bowing wall').includes(phoneme('bowing','ˈbaʊɪŋ')));
  assert.ok(speak('bowing their knees').includes(phoneme('bowing','ˈbaʊɪŋ')));
  assert.ok(speak('by bow, nor by sword').includes(phoneme('bow','bəʊ')));
  assert.ok(speak('and bade many').includes(phoneme('bade', 'beɪd')));
  assert.ok(speak('There is no help for him in God. Selah.').includes(phoneme('Selah','ˈsiːlə')));
  assert.ok(speak("Selah unto this day").includes(phoneme("Selah","ˈsiːlə")));
  assert.ok(speak('the backside of the desert').includes(phoneme('desert','ˈdɛzət')));
  assert.ok(speak('I wound, and I heal').includes(phoneme('wound','wuːnd')));
  assert.ok(speak('and wound him up').includes(phoneme('wound','waʊnd')));
  assert.ok(speak('we shall live').includes(phoneme('live','lɪv')));
});

test('Gomorrah variants and Sabaoth preserve approved original spelling; poureth retains IPA', () => {
  for (const word of ['Gomorrah', 'Gomorrha', 'Sabaoth']) {
    assert.ok(speak(word).includes(word), word);
    assert.ok(!speak(word).includes('>' + word + '</phoneme>'), word);
  }
  assert.ok(speak('poureth').includes(phoneme('poureth', 'ˈpɔːrɪθ')));
  assert.ok(pinnedIn('poureth'));
});

test('only the Revelation introductions take the first-person IPA', () => {
  for (const phrase of ['I Paul say unto you', 'I Daniel was grieved', 'I John', 'II John', 'III John']) {
    assert.doesNotMatch(speak(phrase), />I<\/phoneme>|I,/);
  }
  for (const phrase of ['I John, who also am your brother', 'And I John saw these things']) {
    assert.ok(speak(phrase).includes(phoneme('I', 'aɪ')));
  }
});

test('Ryan gives the question in 1 Peter 2:20 a rise without an extra timed pause', () => {
  const source = 'For what glory [is] [it,] if, when ye be buffeted for your faults, ye shall take it patiently? but if, when ye do well, and suffer [for] [it,] ye take it patiently, this [is] acceptable with God.';
  const result = buildSsml(speechText(source).text, 'en-GB-RyanNeural', IPA_NAMES);
  assert.match(result, /<prosody contour="[^"]*100%,\+3st\)">For what glory/);
  assert.ok(result.includes(phoneme('buffeted','ˈbʌfɪtɪd')));
  assert.match(result, /patiently\?<\/prosody> <prosody [^>]+>but if/);
  assert.doesNotMatch(result, /<break|<s>/);
});

test('Ryan keeps whole-verse IPA, natural narration and distinct non-question cues', () => {
  const render = (text) => buildSsml(speechText(text).text, 'en-GB-RyanNeural', IPA_NAMES);
  assert.doesNotMatch(render('In the beginning God created the heaven and the earth.'), /<prosody/);
  assert.match(render('And he said, Fear not.'), /<prosody rate="-4%">Fear not/);
  assert.match(render('Woe unto you!'), /<prosody pitch="-1st" rate="-4%">/);
  assert.match(render('Arise, and go.'), /<prosody pitch="\+1st">Arise/);
  assert.equal(render('Is it I? Is it I?').split('<prosody ').length - 1, 2);
  assert.doesNotMatch(speak('Is it I?'), /<prosody/);
});

test('the speaker can change within a verse, even when the reply quotes the first speaker', () => {
  const text = 'The woman answered and said, I have no husband. Jesus said unto her, Thou hast well said, I have no husband:';
  const segments = verseTone(text, 'JHN:4:17:p65');
  assert.deepEqual(segments.map(s=>[s.role,text.slice(s.start,s.end)]), [
    ['woman','I have no husband.'], ['divine','Thou hast well said, I have no husband:']
  ]);
  const creation = 'And God said, Let there be light: and there was light.';
  const [speech] = verseTone(creation);
  assert.equal(speech.role,'divine');
  assert.equal(creation.slice(speech.start,speech.end),'Let there be light:');
  assert.equal(verseTone('And he said unto the woman, Go.').some(s=>s.role==='woman'),false);
});

test('questions, exclamations and statements have independent boundaries', () => {
  const text = 'Then saith the woman of Samaria unto him, How is it that thou askest drink of me? Why? Behold! And he went away.';
  const spans = verseTone(text);
  assert.deepEqual(spans.map(s=>s.cue),['open question','open question','exclamation']);
  assert.equal(spans[0].role,'woman');
  assert.match(spans[0].attributes,/contour=.*100%,\+2st/);
  assert.equal(text.slice(spans[2].end),' And he went away.');
  assert.equal(verseTone('And my spirit hath rejoiced in God my Saviour.', 'LUK:1:47:p65')[0].role,'woman');
  assert.equal(verseTone('Thou shalt not kill.', 'EXO:20:13:p65')[0].role,'divine');
  assert.equal(verseTone('And it came to pass.', 'EXO:20:18').length,0);
});

test('British voices change only on the spoken words and add no pauses', () => {
  const read = (book, chapter, verse) => {
    const bible = JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/'+book+'.json', import.meta.url),'utf8'));
    const text = speechText(bible[chapter-1].find(v=>v.n===verse).t).text;
    const ssml = buildSsml(text,'en-GB-RyanNeural',IPA_NAMES,[book,chapter,verse,'p66'].join(':'));
    assert.doesNotMatch(ssml,/<break/);
    return [...ssml.matchAll(/<voice name='en-GB-(\w+)Neural'>(.*?)<\/voice>/gs)]
      .map(([,name,body])=>[name,body.replace(/<[^>]*>/g,'').trim(),body]);
  };
  const reply = read('JHN',4,17);
  assert.deepEqual(reply.map(r=>r[0]),['Ryan','Sonia','Ryan']);
  assert.equal(reply[1][1],'I have no husband.');
  assert.match(reply[2][1],/^Jesus said unto her,/);
  assert.match(read('JHN',4,9)[1][2],/100%,\+2st/);
  assert.deepEqual(read('JHN',4,15).map(r=>r[0]),['Ryan','Sonia']);
  assert.deepEqual(read('JHN',4,16).map(r=>r[0]),['Ryan']);
  assert.equal(read('GEN',24,18)[1][1],'Drink, my lord:');
  assert.equal(read('RUT',1,11)[1][1].split('?').length,3);
  assert.deepEqual(read('LUK',1,46).map(r=>r[0]),['Ryan','Sonia']);
  for (const v of [47,48]) assert.deepEqual(read('LUK',1,v).map(r=>r[0]),['Sonia']);
});

test('implied speakers, quoted replies and narrative returns use the verse context', () => {
  const lines = (book,chapter,verse) => {
    const bible = JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/'+book+'.json', import.meta.url),'utf8'));
    const text = speechText(bible[chapter-1].find(v=>v.n===verse).t).text;
    const ref = [book,chapter,verse,'p66'].join(':');
    return verseTone(text,ref).filter(s=>s.role==='woman').map(s=>text.slice(s.start,s.end)).join(' ');
  };
  assert.match(lines('SNG',2,10),/said unto me,$/);
  assert.match(lines('SNG',5,2),/saying,$/);
  assert.equal(lines('SNG',2,11),'');
  assert.match(lines('SNG',5,9),/charge us\?$/);
  assert.equal(lines('SNG',8,13),'');
  assert.match(lines('SNG',8,14),/^Make haste/);
  assert.match(lines('RUT',1,9),/her husband\.$/);
  assert.match(lines('JHN',4,29),/^Come, see a man/);
  assert.equal(lines('JHN',20,16),'Rabboni;');
  assert.equal(lines('1KI',3,23),'');
  assert.doesNotMatch(lines('1KI',3,26),/the other said/);
});

test('Song of Solomon listening review preserves all 22 speaker decisions', () => {
  const song = JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/SNG.json', import.meta.url),'utf8'));
  const decisions = {
    female: '1:4 1:17 3:6 3:7 3:8 3:9 3:10 3:11 8:6 8:7 8:11 8:12',
    male: '1:8 1:11 2:1 2:15 6:10 6:11 6:12 7:9',
    narrator: '8:5',
    split: '6:13',
  };
  for (const [role,refs] of Object.entries(decisions)) {
    for (const ref of refs.split(' ')) {
      const [chapter,verse] = ref.split(':').map(Number);
      const text = speechText(song[chapter-1].find(v=>v.n===verse).t).text;
      const ssml = buildSsml(text,'en-GB-RyanNeural',IPA_NAMES,'SNG:'+ref+':p66');
      const voices = [...ssml.matchAll(/<voice name='en-GB-(\w+)Neural'>(.*?)<\/voice>/gs)];
      assert.deepEqual(voices.map(v=>v[1]),role==='split' ? ['Ryan','Sonia','Ryan'] :
        [role==='female' ? 'Sonia' : 'Ryan'],ref);
      if (role==='split') assert.equal(voices[1][2].replace(/<[^>]+>/g,'').trim(),'What will ye see in the Shulamite?');
    }
  }
});

test('Eve speaks only her words, returning to the narrator for said she', () => {
  const chapter = JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/GEN.json', import.meta.url),'utf8'))[3];
  for (const n of [1,25]) {
    const text = speechText(chapter[n-1].t).text;
    const ssml = buildSsml(text,'en-GB-RyanNeural',IPA_NAMES,'GEN:4:'+n);
    const parts = [...ssml.matchAll(/<voice name='en-GB-(\w+)Neural'>(.*?)<\/voice>/gs)];
    assert.deepEqual(parts.map(m=>m[1]),n===1 ? ['Ryan','Sonia'] : ['Ryan','Sonia','Ryan','Sonia']);
    assert.deepEqual(parts.slice(1).map(m=>m[2].replace(/<[^>]+>/g,'').trim()),n===1 ?
      ['I have gotten a man from the Lord.'] :
      ['For God,','said she,','hath appointed me another seed instead of Abel, whom Cain slew.']);
    assert.doesNotMatch(ssml,/<break/);
  }
});

test('explicit verb retests apply across the checked-in PCE corpus', () => {
  const expected = {cometh: 'ˈkʌmɪθ', ceaseth: 'ˈsiːsɪθ', calleth: null, awaketh: null};
  const counts = {cometh: 0, ceaseth: 0, calleth: 0, awaketh: 0};
  const books = JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/books.json', import.meta.url), 'utf8'));
  for (const book of books) {
    const chapters = JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/' + book.abbr + '.json', import.meta.url), 'utf8'));
    for (const [chapterIndex, chapter] of chapters.entries()) for (const verse of chapter) {
      const raw = verse.t;
      const hits = [...raw.matchAll(/\b(cometh|ceaseth|calleth|awaketh)\b/gi)].map(m => m[0]);
      if (!hits.length) continue;
      const plain = speechText(raw).text;
      const markup = speak(raw);
      for (const word of new Set(hits.map(w => w.toLowerCase()))) {
        const label = `${book.abbr} ${chapterIndex + 1}:${verse.n} ${word}`;
        const n = hits.filter(w => w.toLowerCase() === word).length;
        counts[word] += n;
        assert.equal([...plain.matchAll(new RegExp('\\b' + word + '\\b', 'gi'))].length, n, label);
        const tags = [...markup.matchAll(new RegExp('<phoneme alphabet="ipa" ph="([^"]+)">' + word + '</phoneme>', 'gi'))];
        assert.deepEqual(tags.map(tag => tag[1]), expected[word] === null ? [] : Array(n).fill(expected[word]), label);
      }
    }
  }
  assert.deepEqual(counts, {cometh: 282, ceaseth: 10, calleth: 30, awaketh: 3});
});

test('overlapping approvals retain IPA only within the approved senses', () => {
  const defileth = 'That which cometh out of the man, that defileth the man.';
  assert.ok(speak(defileth).includes(phoneme('defileth', 'dɪˈfaɪlɪθ')));
  assert.doesNotMatch(speak('If any man defileth himself.'), />defileth<\/phoneme>/i);
  assert.equal(speak('And her beloved, which was not beloved.').split(phoneme('beloved', 'bɪˈlʌvɪd')).length - 1, 2);
  assert.doesNotMatch(speak('Dearly beloved, avenge not yourselves.'), />beloved<\/phoneme>/i);
  assert.ok(speak('A sower went out to sow his seed.').includes(phoneme('sow', 'səʊ')));
  assert.doesNotMatch(speak('The sow that was washed to her wallowing in the mire.'), />sow<\/phoneme>/i);
  assert.ok(speak('That ye present your bodies').includes(phoneme('present', 'prɪˈzɛnt')));
  assert.doesNotMatch(speak('and to be present with the Lord.'), />present<\/phoneme>/i);
});

test('Accursed and Accusation: all approved per-verse occurrences and surrounding SSML', async () => {
  const { verifyContextualTextApprovals } = await import('../../scripts/verify-contextual-text-approvals.ts');
  assert.equal(verifyContextualTextApprovals().total, 30);
});

test('Walker-approved neither uses long e in every context without changing printed text', () => {
  for (const line of ['Neither shall ye touch it.', 'neither one nor the other', 'neither this, neither that.']) {
    const expected = (line.match(/\bneither\b/gi) || []).length;
    const result = speak(line);
    assert.equal((result.match(/<phoneme alphabet="ipa" ph="ˈniːðə">neither<\/phoneme>/gi) || []).length, expected);
  }
  assert.ok(!speak('either').includes('ˈniːðə'));
});

test('neither is pinned on every occurrence of the checked-in PCE verses', () => {
  let occurrences=0, recordings=0;
  const books=JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/books.json',import.meta.url),'utf8'));
  for(const book of books){
    const chapters=JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/'+book.abbr+'.json',import.meta.url),'utf8'));
    for(const chapter of chapters)for(const verse of chapter){
      const hits=verse.t.match(/\bneither\b/gi)||[];
      if(!hits.length)continue;
      recordings++;occurrences+=hits.length;
      const tags=speak(verse.t).match(/<phoneme alphabet="ipa" ph="ˈniːðə">neither<\/phoneme>/gi)||[];
      assert.equal(tags.length,hits.length,book.abbr+':'+verse.n);
    }
  }
  assert.equal(occurrences,879);
  assert.equal(recordings,802);
});

test('Walker-approved either is pinned on every occurrence of the checked-in PCE verses', () => {
  let occurrences=0, recordings=0;
  const books=JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/books.json',import.meta.url),'utf8'));
  for(const book of books){
    const chapters=JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/'+book.abbr+'.json',import.meta.url),'utf8'));
    for(const chapter of chapters)for(const verse of chapter){
      const hits=verse.t.match(/\beither\b/gi)||[];
      if(!hits.length)continue;
      recordings++;occurrences+=hits.length;
      const tags=speak(verse.t).match(/<phoneme alphabet="ipa" ph="ˈiːðə">either<\/phoneme>/gi)||[];
      assert.equal(tags.length,hits.length,book.abbr+':'+verse.n);
    }
  }
  assert.equal(occurrences,41);
  assert.equal(recordings,41);
  assert.ok(speak('Neither this nor either of those').includes(phoneme('Neither','ˈniːðə')));
});

test('bowing uses the bending pronunciation in all four PCE verse occurrences', () => {
  const books=JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/books.json',import.meta.url),'utf8'));
  const refs=[];
  for(const book of books){
    const chapters=JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/'+book.abbr+'.json',import.meta.url),'utf8'));
    for(const [chapterIndex,chapter] of chapters.entries())for(const verse of chapter){
      const hits=verse.t.match(/\bbowing\b/gi)||[];
      if(!hits.length)continue;
      refs.push(book.abbr+' '+(chapterIndex+1)+':'+verse.n);
      const ssml=speak(verse.t);
      assert.equal((ssml.match(/<phoneme alphabet="ipa" ph="ˈbaʊɪŋ">bowing<\/phoneme>/gi)||[]).length,hits.length,refs.at(-1));
      assert.doesNotMatch(ssml,/ph="ˈbəʊɪŋ">bowing/i);
    }
  }
  assert.equal(refs.length,4,refs.join(', '));
  assert.ok(speak('by bow, nor by sword').includes(phoneme('bow','bəʊ')));
});

test('Walker §437 refuse distinction on every PCE occurrence, with original spelling', () => {
  const approval=JSON.parse(readFileSync(new URL('../../docs/pronunciation-review/refuse-context-approval.json',import.meta.url),'utf8'));
  const expected=new Map(approval.groups.flatMap(group=>Object.entries(group.references).map(([ref,count])=>[ref,{ipa:group.ipa,count}])));
  const counts={'ˈrɛfjuːs':0,'rɪˈfjuːz':0};
  const books=JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/books.json',import.meta.url),'utf8'));
  for(const book of books){
    const chapters=JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/'+book.abbr+'.json',import.meta.url),'utf8'));
    for(const [ci,chapter] of chapters.entries())for(const verse of chapter){
      const hits=verse.t.match(/\brefuse\b/gi)||[];
      if(!hits.length)continue;
      const ref=book.abbr+':'+(ci+1)+':'+verse.n;
      const target=expected.get(ref);
      assert.ok(target,ref);
      const ssml=speak(verse.t);
      const tags=[...ssml.matchAll(/<phoneme alphabet="ipa" ph="([^"]+)">refuse<\/phoneme>/gi)];
      assert.equal(tags.length,hits.length,ref);
      assert.equal(hits.length,target.count,ref);
      for(const tag of tags)assert.equal(tag[1],target.ipa,ref);
      assert.doesNotMatch(ssml,/ref-use/i,ref);
      counts[target.ipa]+=hits.length;
      expected.delete(ref);
    }
  }
  assert.equal(expected.size,0);
  assert.deepEqual(counts,{'ˈrɛfjuːs':3,'rɪˈfjuːz':23});
});

test('historical dictionary scan applies close and use by PCE context without changing spelling', () => {
  const scan=JSON.parse(readFileSync(new URL('../../src/lib/tts/historicalDictionaryScan.json',import.meta.url),'utf8'));
  for(const word of ['close','use','refuse']){
    const expected=new Map(Object.entries(scan.words[word].targets));
    const books=JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/books.json',import.meta.url),'utf8'));
    for(const book of books){
      const chapters=JSON.parse(readFileSync(new URL('../../ios/Watch/KJBWatch/bible/'+book.abbr+'.json',import.meta.url),'utf8'));
      for(const [ci,chapter] of chapters.entries())for(const verse of chapter){
        const hits=verse.t.match(new RegExp('\\b'+word+'\\b','gi'))||[];
        if(!hits.length)continue;
        const ssml=speak(verse.t);
        const tags=[...ssml.matchAll(new RegExp('<phoneme alphabet="ipa" ph="([^"]+)">'+word+'</phoneme>','gi'))];
        assert.equal(tags.length,hits.length,book.abbr+':'+verse.n+' '+ssml);
        for(const [i,tag] of tags.entries()){
          const key=book.abbr+':'+(ci+1)+':'+verse.n+'#'+(i+1);
          assert.equal(tag[1],expected.get(key),key+' '+word);
          expected.delete(key);
        }
      }
    }
    assert.equal(expected.size,0,word);
  }
});
