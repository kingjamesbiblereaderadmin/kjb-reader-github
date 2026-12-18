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

test('approved SSML register: all 104 IPA samples use their original word and explicit approved IPA', () => {
  const report = [{"word":"a","text":"And man became a living soul.","ipa":"ə"},{"word":"absent","text":"The LORD watch between me and thee, when we are absent one from another.","ipa":"ˈæb.sn̩t"},{"word":"abuse","text":"That I abuse not my power in the gospel.","ipa":"əˈbjuːz"},{"word":"advocate","text":"And if any man sin, we have an advocate with the Father, Jesus Christ the righteous:","ipa":"ˈædvəkət"},{"word":"aged","text":"That the aged men be sober, grave, temperate, sound in faith, in charity, in patience.","ipa":"ˈeɪdʒɪd"},{"word":"associate","text":"Associate yourselves, O ye people, and ye shall be broken in pieces;","ipa":"əˈsəʊʃieɪt"},{"word":"calf","text":"And Abraham ran unto the herd, and fetcht a calf tender and good.","ipa":"kɑːf"},{"word":"calves","text":"And bring their calves home from them.","ipa":"kɑːvz"},{"word":"calve","text":"The voice of the LORD maketh the hinds to calve.","ipa":"kɑːv"},{"word":"calve","text":"Canst thou mark when the hinds do calve?","ipa":"kɑːv"},{"word":"calved","text":"Yea, the hind also calved in the field.","ipa":"kɑːvd"},{"word":"calveth","text":"Their bull gendereth, and faileth not; their cow calveth, and casteth not her calf.","ipa":"ˈkɑːvɪθ"},{"word":"live","text":"Then flew one of the seraphims unto me, having a live coal in his hand.","ipa":"laɪv"},{"word":"live","text":"The just shall live by faith.","ipa":"lɪv"},{"word":"lives","text":"Therefore we were sore afraid of our lives because of you.","ipa":"laɪvz"},{"word":"life","text":"I am come that they might have life, and that they might have it more abundantly.","ipa":"laɪf"},{"word":"give","text":"Give us this day our daily bread.","ipa":"ɡɪv"},{"word":"present","text":"And took of that which came to his hand a present for Esau his brother.","ipa":"ˈprɛzənt"},{"word":"present","text":"That ye present your bodies a living sacrifice, holy, acceptable unto God.","ipa":"prɪˈzɛnt"},{"word":"present","text":"For I verily, as absent in body, but present in spirit.","ipa":"ˈprɛzənt"},{"word":"use","text":"Sanctified, and meet for the master's use.","ipa":"juːs"},{"word":"use","text":"But when ye pray, use not vain repetitions.","ipa":"juːz"},{"word":"live","text":"Then they shall sell the live ox.","ipa":"laɪv"},{"word":"live","text":"He shall bring the live goat.","ipa":"laɪv"},{"word":"live","text":"And Aaron shall lay both his hands upon the head of the live goat.","ipa":"laɪv"},{"word":"selah","text":"Many there be which say of my soul, There is no help for him in God. Selah.","ipa":"ˈsiːlə"},{"word":"selah","text":"God came from Teman, and the Holy One from mount Paran. Selah.","ipa":"ˈsiːlə"},{"word":"favour","text":"And Jesus increased in wisdom and stature, and in favour with God and man.","ipa":"ˈfeɪvə"},{"word":"favourest","text":"By this I know that thou favourest me, because mine enemy doth not triumph over me.","ipa":"ˈfeɪvərɪst"},{"word":"wound","text":"I wound, and I heal.","ipa":"wuːnd"},{"word":"wound","text":"Then took they the body of Jesus, and wound it in linen clothes with the spices.","ipa":"waʊnd"},{"word":"desert","text":"And he led the flock to the backside of the desert.","ipa":"ˈdɛzət"},{"word":"desert","text":"Give them after the work of their hands; render to them their desert.","ipa":"dɪˈzɜːt"},{"word":"deserts","text":"And according to their deserts will I judge them.","ipa":"dɪˈzɜːts"},{"word":"tear","text":"Lest he tear my soul like a lion, rending it in pieces.","ipa":"tɛə"},{"word":"tears","text":"And God shall wipe away all tears from their eyes.","ipa":"tɪəz"},{"word":"wound","text":"And the young men arose, wound him up, and carried him out, and buried him.","ipa":"waʊnd"},{"word":"bade","text":"A certain man made a great supper, and bade many.","ipa":"beɪd"},{"word":"blessed","text":"Blessed is the man that walketh not in the counsel of the ungodly.","ipa":"ˈblɛsɪd"},{"word":"blessed","text":"And God blessed them, saying, Be fruitful, and multiply.","ipa":"blɛst"},{"word":"blessedness","text":"Even as David also describeth the blessedness of the man.","ipa":"ˈblɛsɪdnɪs"},{"word":"bough","text":"Joseph is a fruitful bough, even a fruitful bough by a well.","ipa":"baʊ"},{"word":"boughs","text":"When thou beatest thine olive tree, thou shalt not go over the boughs again.","ipa":"baʊz"},{"word":"bow","text":"And a certain man drew a bow at a venture.","ipa":"bəʊ"},{"word":"bow","text":"O come, let us worship and bow down.","ipa":"baʊ"},{"word":"bow","text":"I do set my bow in the cloud.","ipa":"bəʊ"},{"word":"bowed","text":"And bowed himself toward the ground.","ipa":"baʊd"},{"word":"boweth","text":"Likewise every one that boweth down upon his knees to drink.","ipa":"ˈbaʊɪθ"},{"word":"bowing","text":"And bowing their knees worshipped him.","ipa":"ˈbaʊɪŋ"},{"word":"bowing","text":"As a bowing wall shall ye be, and as a tottering fence.","ipa":"ˈbəʊɪŋ"},{"word":"bows","text":"The bows of the mighty men are broken.","ipa":"bəʊz"},{"word":"chastisement","text":"The chastisement of our peace was upon him.","ipa":"tʃæˈstaɪzmənt"},{"word":"brasen","text":"And upon the net shalt thou make four brasen rings in the four corners thereof.","ipa":"ˈbreɪzən"},{"word":"brood","text":"As a hen doth gather her brood under her wings.","ipa":"bruːd"},{"word":"budded","text":"The rod of Aaron for the house of Levi was budded, and brought forth buds, and bloomed blossoms, and yielded almonds.","ipa":"ˈbʌdɪd"},{"word":"chamois","text":"The hart, and the roebuck, and the fallow deer, and the wild goat, and the pygarg, and the wild ox, and the chamois.","ipa":"ˈʃæmwɑː"},{"word":"chapiter","text":"The height of the one chapiter was five cubits.","ipa":"ˈtʃæpɪtə"},{"word":"chapiters","text":"And he overlaid their chapiters and their fillets with gold.","ipa":"ˈtʃæpɪtəz"},{"word":"chaste","text":"That I may present you as a chaste virgin to Christ.","ipa":"tʃeɪst"},{"word":"chasten","text":"Neither chasten me in thy hot displeasure.","ipa":"ˈtʃeɪsən"},{"word":"chastened","text":"When I wept, and chastened my soul with fasting.","ipa":"ˈtʃeɪsənd"},{"word":"chasteneth","text":"For whom the Lord loveth he chasteneth, and scourgeth every son whom he receiveth.","ipa":"ˈtʃeɪsənɪθ"},{"word":"chastening","text":"My son, despise not the chastening of the LORD.","ipa":"ˈtʃeɪsənɪŋ"},{"word":"chastise","text":"But I will chastise you with scorpions.","ipa":"tʃæˈstaɪz"},{"word":"chastised","text":"My father hath chastised you with whips.","ipa":"tʃæˈstaɪzd"},{"word":"chastiseth","text":"He that chastiseth the heathen, shall not he correct?","ipa":"tʃæˈstaɪzɪθ"},{"word":"scourge","text":"Thou shalt be hid from the scourge of the tongue.","ipa":"skɜːdʒ"},{"word":"scourged","text":"Then Pilate therefore took Jesus, and scourged him.","ipa":"skɜːdʒd"},{"word":"scourges","text":"But they shall be snares and traps unto you, and scourges in your sides.","ipa":"ˈskɜːdʒɪz"},{"word":"scourgeth","text":"For whom the Lord loveth he chasteneth, and scourgeth every son whom he receiveth.","ipa":"ˈskɜːdʒɪθ"},{"word":"scourging","text":"And bade that he should be examined by scourging.","ipa":"ˈskɜːdʒɪŋ"},{"word":"scourgings","text":"And others had trial of cruel mockings and scourgings.","ipa":"ˈskɜːdʒɪŋz"},{"word":"levites","text":"And the children of Israel gave unto the Levites out of their inheritance.","ipa":"ˈliː.vaɪts"},{"word":"levites","text":"These are the heads of the fathers of the Levites according to their families.","ipa":"ˈliː.vaɪts"},{"word":"levites","text":"And the priest the son of Aaron shall be with the Levites, when the Levites take tithes.","ipa":"ˈliː.vaɪts"},{"word":"tithes","text":"And the priest the son of Aaron shall be with the Levites, when the Levites take tithes.","ipa":"taɪðz"},{"word":"tithes","text":"And he gave him tithes of all.","ipa":"taɪðz"},{"word":"tithe","text":"Even a tenth part of the tithe.","ipa":"taɪð"},{"word":"tithe","text":"Thou shalt truly tithe all the increase of thy seed.","ipa":"taɪð"},{"word":"tithing","text":"When thou hast made an end of tithing.","ipa":"taɪðɪŋ"},{"word":"tithing","text":"When thou hast made an end of tithing all the tithes of thine increase the third year, which is the year of tithing, and hast given it unto the Levite, the stranger, the fatherless, and the widow, that they may eat within thy gates, and be filled;","ipa":"taɪðɪŋ"},{"word":"tithes","text":"When thou hast made an end of tithing all the tithes of thine increase the third year, which is the year of tithing, and hast given it unto the Levite, the stranger, the fatherless, and the widow, that they may eat within thy gates, and be filled;","ipa":"taɪðz"},{"word":"hast","text":"Hast thou eaten of the tree, whereof I commanded thee that thou shouldest not eat?","ipa":"hæst"},{"word":"hast","text":"What hast thou done? the voice of thy brother's blood crieth unto me from the ground.","ipa":"hæst"},{"word":"hast","text":"My God, my God, why hast thou forsaken me?","ipa":"hæst"},{"word":"hast","text":"Thomas, because thou hast seen me, thou hast believed.","ipa":"hæst"},{"word":"hath","text":"The LORD hath done great things for us; whereof we are glad.","ipa":"hæθ"},{"word":"hath","text":"What hath God wrought!","ipa":"hæθ"},{"word":"doeth","text":"Doeth.","ipa":"ˈduːɪθ"},{"word":"doest","text":"If thou doest well, shalt thou not be accepted?","ipa":"ˈduːəst"},{"word":"doest","text":"But when thou doest alms, let not thy left hand know what thy right hand doeth.","ipa":"ˈduːəst"},{"word":"dost","text":"Dost thou believe on the Son of God?","ipa":"dʌst"},{"word":"dost","text":"But why dost thou judge thy brother?","ipa":"dʌst"},{"word":"didst","text":"Didst thou not agree with me for a penny?","ipa":"dɪdst"},{"word":"didst","text":"Thou didst blow with thy wind, the sea covered them.","ipa":"dɪdst"},{"word":"shalt","text":"Thou shalt have no other gods before me.","ipa":"ʃælt"},{"word":"shalt","text":"And thou shalt love the Lord thy God with all thy heart.","ipa":"ʃælt"},{"word":"wilt","text":"Wilt thou be made whole?","ipa":"wɪlt"},{"word":"wilt","text":"Lord, if thou wilt, thou canst make me clean.","ipa":"wɪlt"},{"word":"dinah","text":"And Dinah the daughter of Leah, which she bare unto Jacob.","ipa":"ˈdaɪnə"},{"word":"perizzites","text":"Among the Canaanites and the Perizzites.","ipa":"ˈpɜːɪzzaɪtɪs"},{"word":"perizzite","text":"And the Canaanite and the Perizzite dwelled then in the land.","ipa":"ˈpɜːɪzaɪt"},{"word":"coney","text":"And the coney, because he cheweth the cud.","ipa":"ˈkʌni"},{"word":"conies","text":"The high hills are a refuge for the wild goats; and the rocks for the conies.","ipa":"ˈkʌniz"}];
  for (const {word,text,ipa} of report) {
    const ssml = speak(text);
    const printed = text.match(new RegExp('\\b' + word + '\\b', 'i'))?.[0];
    assert.ok(printed && ssml.includes(phoneme(printed,ipa)), word + ': ' + text + ' => ' + ssml);
  }
  assert.equal(report.length,104);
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
    assert.doesNotMatch(speak(sample), />cometh<\/phoneme>/i);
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
  assert.ok(doestDoeth.includes(phoneme("doeth","ˈduːɪθ")));
  assert.match(speechText("If thou doest well").text, /\bdoest\b/);
  for (const sample of ["for he doeth whatsoever pleaseth him", "But he that doeth truth cometh to the light"]) {
    assert.match(speechText(sample).text, /\bdoeth\b/);
    assert.ok(speak(sample).includes(phoneme("doeth","ˈduːɪθ")));
  }
  for (const text of ["Lord, if thou hadst been here, my brother had not died.", "If thou hadst known, even thou, at least in this thy day."]) {
    assert.match(speechText(text).text, /\bhadst\b/i);
    assert.doesNotMatch(speak(text), />hadst<\/phoneme>/i);
  }
  assert.equal(IPA_NAMES.hath, undefined);
  assert.ok(speak("Hath God said").includes(phoneme("Hath","hæθ")));
  assert.equal(speak("Thomas, because thou hast seen me, thou hast believed.").split(phoneme("hast","hæst")).length - 1, 2);
  assert.equal(IPA_NAMES.hast, undefined);
  assert.ok(speak("Hast thou eaten").includes(phoneme("Hast","hæst")));
  assert.match(speechText('an end of tithing').text, /\btithing\b/);
  assert.ok(speak('an end of tithing').includes(phoneme('tithing','taɪðɪŋ')));
  const fullTithingVerse = "When thou hast made an end of tithing all the tithes of thine increase the third year, which is the year of tithing, and hast given it unto the Levite, the stranger, the fatherless, and the widow, that they may eat within thy gates, and be filled;";
  assert.equal(speak(fullTithingVerse).split(phoneme('tithing','taɪðɪŋ')).length - 1, 2);
  assert.ok(speak(fullTithingVerse).includes(phoneme('tithes','taɪðz')));
  assert.ok(speak(fullTithingVerse).includes(phoneme('Levite',IPA_NAMES.levite)));
  assert.equal(IPA_NAMES.tithing,'ˈtaɪðɪŋ');
  assert.equal(speak('with the Levites, when the Levites take tithes').split(phoneme('Levites','ˈliː.vaɪts')).length - 1, 2);
  assert.equal(IPA_NAMES.levites,'ˈliːvaɪtɪs');
  assert.ok(speak('and scourgeth every son').includes(phoneme('scourgeth','ˈskɜːdʒɪθ')));
  assert.match(speechText('his name called Levi').text, /\bLevi\b/);
  assert.doesNotMatch(speak('his name called Levi'), />Levi<\/phoneme>/);
  assert.match(speechText('called Leviticus').text, /\bLeviticus\b/);
  assert.doesNotMatch(speak('called Leviticus'), />Leviticus<\/phoneme>/);
  assert.match(speechText('linen breeches').text, /\bbreeches\b/);
  assert.doesNotMatch(speak('linen breeches'), />breeches<\/phoneme>/);
  assert.ok(speak('the chastisement of our peace').includes(phoneme('chastisement','tʃæˈstaɪzmənt')));
  assert.ok(speak('as a bowing wall').includes(phoneme('bowing','ˈbəʊɪŋ')));
  assert.ok(speak('bowing their knees').includes(phoneme('bowing','ˈbaʊɪŋ')));
  assert.ok(speak('by bow, nor by sword').includes(phoneme('bow','bəʊ')));
  assert.doesNotMatch(speak('and bade many'), /ph="bæd"/);
  assert.ok(speak('There is no help for him in God. Selah.').includes(phoneme('Selah','ˈsiːlə')));
  assert.doesNotMatch(speak('Selah unto this day'), /ph="ˈsiːlə"/);
  assert.ok(speak('the backside of the desert').includes(phoneme('desert','ˈdɛzət')));
  assert.ok(speak('I wound, and I heal').includes(phoneme('wound','wuːnd')));
  assert.ok(speak('and wound him up').includes(phoneme('wound','waʊnd')));
  assert.ok(speak('we shall live').includes(phoneme('live','lɪv')));
});
