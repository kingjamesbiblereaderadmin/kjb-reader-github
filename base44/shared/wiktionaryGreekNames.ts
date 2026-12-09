// The Greek names of the New Testament, taken from Wiktionary's English entry
// for each name — the same source as the Hebrew names, so a Greek name is never
// left to an app-written reading where the dictionary has one.
//
// Wiktionary contributors, CC BY-SA 4.0. English entries checked 2026-12-09;
// the revision beside each name is the one the reading was read from, so it can
// be checked word for word. Only the engine's tie-bar removal and ɹ -> r
// normalization are applied, and an unlabelled English reading is not
// advertised as British/RP. A name whose entry carries no usable English IPA is
// left out rather than guessed (Smyrna, Abaddon), so the app's own reading
// stands for it.
//
// A name is only taken from an entry that is the SAME word. Pergamos,
// Samothracia and Cretians are the Authorised Version's own spellings and are
// not the dictionary's Pergamum, Samothrace and Cretan, so they are left to the
// app's reading of the word as it is printed rather than turned into another.
//
// These are sourced speech inputs, not listening approval of any recording.
const TABLE = `
jesus|Jesus|95963456|ˈdʒiːzəs|British/RP
christ|Christ|95937711|kraɪst|English
simon|Simon|96164879|ˈsaɪmən|English
peter|Peter|95643192|ˈpiːtə|British/RP
andrew|Andrew|95937672|ˈæn.druː|English
philip|Philip|94867800|ˈfɪlɪp|British/RP
bartholomew|Bartholomew|95938822|bɑːˈθɒləmjuː|British/RP
thomas|Thomas|95937929|ˈtɒm.əs|British/RP
matthew|Matthew|95938252|ˈmæθjuː|English
james|James|96206838|dʒeɪmz|English
judas|Judas|96100895|ˈdʒuːdəs|English
zebedee|Zebedee|95938762|ˈzɛbɪdiː|English
cleopas|Cleopas|90041690|ˈkliː.əʊ.pəs|British/RP
nicodemus|Nicodemus|95939157|nɪkəˈdiːməs|English
martha|Martha|95983868|ˈmɑːθə|British/RP
mary|Mary|95938045|ˈmɛəri|British/RP
magdalene|Magdalene|95938941|ˈmæɡdəlin|British/RP
barabbas|Barabbas|95939326|bəˈræbəs|English
timaeus|Timaeus|91186225|taɪˈmiːəs|English
simeon|Simeon|95939091|ˈsɪ.mi.ən|English
anna|Anna|95938506|ˈænə|English
thaddaeus|Thaddaeus|95939111|ˈθædiːəs|English
matthias|Matthias|95938884|məˈθaɪəs|English
cornelius|Cornelius|95938929|kɔːˈniːlɪəs|British/RP
sapphira|Sapphira|95939317|səˈfaɪ.rə|English
ananias|Ananias|95939128|ænəˈnaɪəs|English
gamaliel|Gamaliel|95959691|ɡəˈmeɪ.li.əl|English
nicolas|Nicolas|95937723|ˈnɪ.kə.ləs|English
stephen|Stephen|95938262|ˈstiːvən|English
timon|Timon|95939067|ˈtaɪmən|British/RP
silas|Silas|95938958|ˈsaɪ.ləs|English
silvanus|Silvanus|95939097|sɪlˈveɪnəs|English
titus|Titus|95966723|ˈtaɪtəs|English
aquila|Aquila|95938439|ˈækwɪlə|British/RP
priscilla|Priscilla|95938567|prɪˈsɪlə|English
phoebe|Phoebe|94542576|ˈfiːbi|English
philemon|Philemon|95938694|fɪˈliːmən|English
demetrius|Demetrius|95938685|dəˈmiː.tri.əs|British/RP
alexander|Alexander|95856643|ˌalɪɡˈzɑːndə|British/RP
apelles|Apelles|82042131|əˈpɛliːz|British/RP
julia|Julia|96128115|ˈdʒuːli.ə|English
nereus|Nereus|92399731|ˈnɪə.riˌuːs|British/RP
tryphena|Tryphena|95939179|ˌtraɪˈfiːnə|English
rufus|Rufus|95994614|ˈruːfəs|English
antipas|Antipas|91172043|ˈæntɪpæs|British/RP
dionysius|Dionysius|95938579|daɪəˈnɪzɪəs|British/RP
candace|Candace|95840466|ˈkæn.dɪs|English
aeneas|Aeneas|95937907|ɪˈniː.əs|English
dorcas|Dorcas|95938430|ˈdɔːkəs|British/RP
rhoda|Rhoda|95939014|ˈrəʊ.də|British/RP
lucius|Lucius|95938944|ˈluːsɪəs|British/RP
pilate|Pilate|93542526|ˈpaɪlət|English
herod|Herod|95513392|ˈhɛrəd|British/RP
agrippa|Agrippa|91918787|əˈɡrɪpə|English
drusilla|Drusilla|95939101|druˈsɪlə|English
felix|Felix|95938903|ˈfiːlɪks|English
claudius|Claudius|95941200|ˈklɔːdiəs|British/RP
julius|Julius|96194741|ˈdʒuːli.əs|British/RP
nero|Nero|93024179|ˈniːroʊ|English
augustus|Augustus|95922220|ɔːˈɡʌstəs|English
tiberius|Tiberius|95923275|taɪˈbɪə̯.ri.əs|English
nazareth|Nazareth|92144096|ˈnæzərəθ|English
galilee|Galilee|95941494|ˈɡælɪliː|English
judaea|Judea|95938865|dʒuˈdiːə|English
samaria|Samaria|94543231|səˈmɑːri.ə|British/RP
cana|Cana|93390106|ˈkeɪnə|English
nain|Nain|89294206|neɪn|English
capernaum|Capernaum|92412440|kəˈpɝneɪəm|English
bethsaida|Bethsaida|91142813|ˌbɛθˈseɪ.ɪ.də|English
bethany|Bethany|95938698|ˈbɛθəni|English
bethlehem|Bethlehem|96081129|ˈbɛθ.lə.hɛm|English
golgotha|Golgotha|95938969|ˈɡɒlɡəθə|British/RP
gethsemane|Gethsemane|95493227|ɡɛθˈsɛməni|English
bethesda|Bethesda|94534849|bəˈθɛz.də|English
emmaus|Emmaus|89293259|ɪˈmeɪ.əs|English
arimathea|Arimathea|93407676|ˌærɪməˈθiːə|British/RP
abilene|Abilene|94534289|ˈæb.ɪˌliːn|English
sidon|Sidon|95800084|ˈsaɪ.dən|English
caesarea|Caesarea|95837613|ˌsiː.zəˈriː.ə|English
gaza|Gaza|96183193|ˈɡɑː.zə|English
damascus|Damascus|93811800|dəˈmæskəs|English
arabia|Arabia|95849920|əˈreɪ.bi.ə|British/RP
egypt|Egypt|96181560|ˈiːdʒɪpt|British/RP
ethiopia|Ethiopia|96181566|ˌiːθiˈəʊ.pi.ə|British/RP
libya|Libya|96181631|ˈlɪbi.ə|English
cyrene|Cyrene|95612195|saɪˈriːni|English
cilicia|Cilicia|93596014|sɪˈlɪsɪə|British/RP
seleucia|Seleucia|95642014|sɪˈluː.ʃə|British/RP
iconium|Iconium|91036710|aɪˈkəʊ.ni.əm|British/RP
ephesus|Ephesus|92635655|ˈɛfɪsəs|English
sardis|Sardis|92409484|ˈsɑːdɪs|British/RP
philadelphia|Philadelphia|93564694|fɪləˈdɛlfi.ə|English
laodicea|Laodicea|95930134|ˌleɪ.ədɪˈsiːə|English
chios|Chios|93598043|ˈkiː.ɒs|British/RP
samos|Samos|95643197|ˈseɪ.mɒs|English
miletus|Miletus|90487690|maɪˈliːtəs|English
rhodes|Rhodes|92010949|rəʊdz|British/RP
crete|Crete|95798553|ˈkriːt|English
syracuse|Syracuse|94543849|ˈsaɪrəkjuːz|English
rome|Rome|96165576|rəʊm|British/RP
italy|Italy|96181612|ˈɪtəli|English
spain|Spain|96181732|speɪn|British/RP
macedonia|Macedonia|96181637|ˌmæs.əˈdəʊ.nɪ.ə|British/RP
philippi|Philippi|93039461|fɪˈlɪpaɪ|English
berea|Berea|93046820|bəˈriːə|English
athens|Athens|95852457|ˈæθənz|English
areopagus|Areopagus|92528394|æriˈɒpəɡəs|English
corinth|Corinth|95864073|ˈkɒrɪnθ|English
greece|Greece|96194006|ɡriːs|English
bithynia|Bithynia|93595961|bɪˈθɪni.ə|English
pontus|Pontus|93039485|ˈpɒntəs|British/RP
cappadocia|Cappadocia|93658591|kæpəˈdoʊʃə|English
mysia|Mysia|93039332|ˈmɪsɪə|British/RP
lycia|Lycia|93568222|ˈlɪʃi.ə|English
dalmatia|Dalmatia|92413325|dælˈmeɪʃə|English
babylon|Babylon|95937986|ˈbæb.ɪ.lɒn|British/RP
mesopotamia|Mesopotamia|95414503|mɛ.sə.pəˈteɪ.mɪ.ə|English
armageddon|Armageddon|95964270|ˌɑːməˈɡɛdn̩|British/RP
megiddo|Megiddo|81972457|məˈɡɪdəʊ|English
jezebel|Jezebel|93744062|ˈdʒɛzəˌbɛl|English
balaam|Balaam|95939248|ˈbeɪləm|English
satan|Satan|96203435|ˈseɪ.tən|British/RP
beelzebub|Beelzebub|95937974|biːˈɛlzɪbʌb|British/RP
mammon|Mammon|95938500|ˈmæmən|British/RP
pharisee|Pharisee|95996113|ˈfɛrɪsiː|British/RP
epicurean|Epicurean|94596720|ˌɛpɪkjʊəˈriːən|British/RP
grecian|Grecian|95825057|ˈɡriːʃn̩|English
scythian|Scythian|93673675|ˈsɪði.ən|English
italian|Italian|96200101|ɪˈtæl.jən|British/RP
egyptian|Egyptian|95799433|ɪˈdʒɪpʃn̩|British/RP
corinthian|Corinthian|95864002|kəˈrɪnθi.ən|English
ephesian|Ephesian|90646989|ɪˈfiːʒən|English
thessalonian|Thessalonian|89286957|θɛsəˈləʊni.ən|British/RP
galatian|Galatian|95864198|ɡəˈleɪ.ʃən|English
roman|Roman|96085052|ˈrəʊ.mən|British/RP
macedonian|Macedonian|95836597|mæsəˈdəʊniən|British/RP
syrian|Syrian|96134305|ˈsɪr.i.ən|British/RP
`;

export const WIKTIONARY_GREEK_NAMES = Object.fromEntries(TABLE.trim().split('\n').map(line => {
  const [word, entry, revision, ipa, accent] = line.split('|');
  return [word, { entry, revision: Number(revision), ipa, accent,
    url: `https://en.wiktionary.org/w/index.php?title=${encodeURIComponent(entry)}&oldid=${revision}#English` }];
}));