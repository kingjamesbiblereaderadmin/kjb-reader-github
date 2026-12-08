// The Old Testament's names, from Moby Pronunciator II.
//
// Same source and same conversion as mobyIpa.ts (see the rules at the top of
// that file): Grady Ward's 177,267-entry public-domain dictionary, published as
// Project Gutenberg eBook 3205, transcribed from Moby's ASCII phone set into IPA
// for a British voice. The 89 entries there are the words the app had already
// corrected by hand; this table is the wider pass: every Old Testament name the
// app did not already correct and Moby has a pronunciation for. 302 names.
//
// What is in it, and what is not:
//
//   - Only Old Testament names. A name the New Testament alone uses is read as
//     it is written, from its letters, never from this table: Jonas, Booz,
//     Esaias, Elisabeth, Thamar, Urias, Zorobabel and the rest are Greek forms
//     of Hebrew names, and a dictionary's reading of them is the older name,
//     not the word on the page. A name the Old Testament also uses keeps its
//     entry, because it is the same person either way (Enoch, Lamech, Jared).
//   - Only names, not ordinary words. A word is here when it is written with a
//     capital letter somewhere that is not the start of a sentence, and is
//     never written in lower case anywhere in the Bible.
//   - Only names the voice is likely to need help with. Names every English
//     reader already says right from the spelling (Adam, David, Moses, Jacob,
//     Samuel, Jerusalem, Galilee and the rest) are deliberately absent: pinning
//     them would only risk replacing a correct reading with a database's.
//   - Nothing Moby's record plainly gets wrong. An entry whose first sound
//     contradicts its first letters is dropped rather than followed (Moby reads
//     Jacob with a y, "yokop", and Thomas with a t), and so is any entry that
//     does not transcribe cleanly into the phone set.
//
// The caveat in mobyIpa.ts applies here in full: Moby's proper-name entries
// came from a synthesiser-generated list its own notes call unproofed, so this
// is coverage, not a guarantee. A name that sounds wrong in a recording is
// corrected by adding it to MOBY_DIVERGENCES in mobyIpa.ts with the reading
// kept, or by pinning it in Wiktionary, which is applied last and always wins.
export const MOBY_NAMES_SOURCE = {
  title: 'Moby Pronunciator II',
  author: 'Grady Ward',
  licence: 'Public domain',
  url: 'https://www.gutenberg.org/ebooks/3205',
  names: 302,
};

// One name per line: the word, a space, its IPA. Kept as plain lines rather
// than an object literal so the table stays readable and diffable at this size.
const TABLE = `
abagtha əˈbægθə
abdon ˈæbdɒn
abed əˈbed
abia ˈæbiːə
abiathar əˈbaɪəθə
abigail ˈæbəˌgeɪl
abihu əˈbaɪhjuː
abinoam əˈbɪnəʊəm
abishag ˈæbəˌʃæg
abner ˈæbnə
abram ˈeɪbrəm
accad ˈækæd
achan ˈeɪkæn
achar ɒˈtʃɒ
achish ˈeɪkɪʃ
achsah ˈæksə
adah ˈeɪdə
adin ˈeɪdɪn
adlai ˈædliː
admah ˈædmə
adnah ˈædnə
adrammelech əˈdræməˌlek
agag ˈeɪgæg
agee ˈeɪdʒiː
ahasuerus əˌhæzjuːˈiːrəs
ahiezer ˌeɪhaɪˈiːzə
ahimaaz əˈhɪmiːˌæz
ahira əˈhaɪrə
ahishar əˈhaɪʃɒ
ahithophel əˈhɪθəˌfel
ahuzzath əˈhəzæθ
ain æŋ
almighty ɒlˈmaɪtiː
almon ˈælməʊn
alvah ˈælvə
alvan ˈælvən
amal ɒˈmɒl
amalek ˈæməˌlek
amalekite ˈæməˌlekaɪt
amasa əˈmeɪsə
ami ɒˈmiː
amittai əˈmɪtaɪ
ammishaddai ˌæmɪˈʃædaɪ
ammon ˈæmən
ammonite ˈæməˌnaɪt
amok əˈmək
amon ˈɒmən
amram ˈæmræm
anammelech əˈnæməˌlek
ara ˈeɪrə
arabia əˈreɪbiːə
arabian əˈreɪbiːən
arad ɒˈrɒd
aran ɒˈrɒn
ararat ˈærəˌræt
arcturus ɑːkˈtʊrəs
ard ɑːd
ariel ˈeəriːəl
armenia ɑːˈmiːniːə
artaxerxes ˌɑːtəˈzɜːksiːz
asa ˈeɪsə
asenath ˈæsəˌnæθ
ashchenaz ˈæʃkəˌnæz
asher ˈæʃə
ashkenaz ˈæʃkəˌnæz
ashur ˈɒʃʊ
askelon æʃkeˈləʊn
asshur ˈɒʃʊ
assur ˈæsə
ava ˈeɪvə
azriel ˈæzriːəl
baale bɒl
babel ˈbeɪbəl
babylonish ˈbæbəˌlɒnɪʃ
balaam ˈbeɪləm
balak ˈbeɪlæk
bani ˈbɒniː
baruch ˈbeərək
bashan ˈbeɪʃən
bedad bɪˈdæd
bel beɪl
bela ˈbeɪlɒ
belial ˈbiːliːəl
belteshazzar ˌbeltɪˈʃæzə
ben ben
bene ˈbeneɪ
benjamite ˈbendʒəˌmaɪt
beulah ˈbjuːlə
bezaleel bɪˈzæliːəl
bigtha ˈbɪgθə
bildad ˈbɪldæd
bilhah ˈbɪlhə
biztha ˈbɪzθə
bul buːl
calah ˈkeɪlə
canaanite ˈkeɪnəˌnaɪt
carcas ˈkɑːkəs
carchemish ˈkɑːkəmɪʃ
carmel kɑːˈmel
carmelite ˈkɑːməˌlaɪt
carmi ˈkɑːmaɪ
chub tʃəb
col kɒl
coz kəz
cush kəʃ
dara ˈdærə
debir ˈdiːbə
dinah ˈdaɪnə
dodo ˈdəʊdəʊ
dura ˈdʊrə
edomite ˈiːdəˌmaɪt
elam ˈiːləm
elath iːlæθ
eleazar ˌeliːˈeɪzə
eliezer ˌeliːˈezə
elihu ˈeləˌhjuː
eliphaz ˈeləˌfæz
elkanah elˈkeɪnə
elul ˈelʊl
enoch ˈiːnək
ephraimite ˈiːfriːəˌmaɪt
erech ˈiːrek
ethan ˈiːθən
ethanim ˈeθənɪm
ether ˈiːθə
ethiopia ˌiːθiːˈəʊpiːə
ethiopian ˌiːθiːˈəʊpiːən
euphrates juːˈfreɪtiːz
gabbai gɒˈbaɪ
gadite ˈgædaɪt
gedaliah ˌgedəˈlaɪə
gerar ˈgiːrɒ
gershom ˈgɜːʃəm
gezer ˈgiːzə
gibeonite ˈgɪbiːəˌnaɪt
gileadite ˈgɪliːəˌdaɪt
gob gɒb
grecia ˈgreɪsjɒ
greece griːs
hadar ˈhædɒ
hadassah həˈdɒsə
haman ˈheɪmən
hamath ˈheɪmæθ
harbona hɑːˈbəʊnə
harim ˈheərəm
havilah ˈhævəˈlɒ
heber ˈhiːbə
hebrew ˈhiːbruː
hebrews ˈhiːbruːz
hebron ˈhiːbrən
henoch ˈhiːnək
heth hes
hillel ˈhɪlel
hiram ˈhaɪrəm
hittite ˈhɪtaɪt
hivite ˈhaɪvaɪt
hod hɒd
horeb ˈhəʊreb
horite ˈhəʊraɪt
immanuel ɪˈmænjuːəl
india ˌɪndiːə
ira ˈaɪrə
iri ˈiːriː
ishmaelite ˈɪʃmiːəˌlaɪt
israelite ˈɪzriːəˌlaɪt
israelitish ˈɪzriːəˌlaɪtɪʃ
issachar ˈɪsəˌkɒ
ithiel ˈɪθiːəl
jabal ˈdʒeɪbəl
jabez ˈdʒeɪbɪz
jael ˈdʒeɪəl
jared ˈdʒeərɪd
jebus ˈdʒiːbəs
jebusite ˈdʒebjəˌsaɪt
jehu ˈdʒiːhjuː
jemima dʒəˈmaɪmə
jerubbaal ˈdʒerəˌbeɪl
jethro ˈdʒeθrəʊ
jewry ˈdʒuːriː
jezreel ˈdʒezriːəl
joab ˈdʒəʊæb
joash ˈdʒəʊæʃ
jochebed ˈdʒɒkəˌbed
joiada ˈdʒɔɪədə
joppa ˈdʒɒpə
jubal ˈdʒuːbəl
judea dʒuːˈdiːə
judith ˈdʒuːdɪθ
kedar ˈkiːdə
keturah kɪˈtʊrə
kidron ˈkiːdrən
kish kɪʃ
kishi ˈkiːʃiː
koa ˈkəʊə
korah ˈkəʊrə
kore ˈkəʊriː
laban ˈleɪbən
lachish ˈleɪkɪʃ
lamech ˈleɪmɪk
lebanon ˈlebənən
lemuel ˈlemjuːəl
levi ˈliːvaɪ
levite ˈliːvaɪt
libya ˈlɪbiːə
lucifer ˈluːsəfə
magog ˈmeɪgɒg
mahlon ˈmeɪlən
manoah məˈnəʊə
mara ˈmɒrə
mash mæʃ
medan meˈdɒn
mede miːd
media ˈmiːdiːə
median ˈmiːdiːən
megiddo məˈgɪdəʊ
mehetabel məˈhetəbəl
mehuman mɪˈhjuːmən
memphis ˈmemfɪs
meshach ˈmiːʃæk
mesopotamia ˌmesəpəˈteɪmiːə
messiah mɪˈsaɪə
michal ˈmaɪkəl
midian ˈmɪdiːən
midianite ˈmɪdiːəˌnaɪt
minni ˈmɪniː
mizar ˈmaɪzɒ
moabitess ˈməʊəˌbaɪtɪs
moloch ˈməʊlɒk
moriah məʊˈraɪə
nabal ˈneɪbəl
nadab ˈneɪdæb
nebuchadrezzar ˌnebəkədˈrezə
nimrod ˈnɪmrɒd
nisan ˈnɪsən
nob nɒb
nod nɒd
nun nuːn
olivet ˈɒləˌvet
omar ˈəʊmɒ
omri ˈɒmraɪ
ophir ˈəʊfə
oren ˈəʊrən
orion əʊˈraɪən
othniel ˈɒθniːəl
outcast ˈaʊtˌkæst
pas pɒ
pau pəʊ
persia ˈpɜːʒə
persian ˈpɜːʒən
philistine ˈfɪlɪˌstaɪn
pinon ˈpɪnjən
pithom ˈpaɪθəm
pleiades ˈpliːəˌdiːz
pul puːl
purim ˈpjʊəriːm
raamses reɪˈæmsiːz
rab ræb
rameses ˈræmɪˌsiːz
reba ˈriːbə
salem ˈseɪləm
salmon ˈsæmən
sargon ˈsɑːgɒn
sennacherib səˈnækərɪb
sepharvites ˈsefɑːˌvaɪts
seth seθ
shadrach ˈʃædræk
shalmaneser ˌʃælməˈniːzə
shammai ˈʃɒmaɪ
sharon ʃɒˈrəʊn
sheva ʃəˈvɒ
shimei ʃiːˈmeɪ
shinar ˈʃaɪnɒ
shoa ˈʃəʊɒ
shulamite ˈʃuːləˌmaɪt
sisera ˈsɪsərə
sivan ˈsɪvən
sur sʊ
syria ˈsiːriːə
syrian ˈsiːriːən
tammuz ˈtɒmʊz
tarshish ˈtɑːʃɪʃ
tartan ˈtɑːtaɪən
thummim ˈθəmɪm
tidal ˈtaɪdaɪəl
tola ˈtəʊlɒ
tophet ˈtəʊfet
topheth ˈtəʊfet
tubal ˈtjuːbəl
tyrus ˈtaɪrəs
uriel ˈjʊriːəl
vashti ˈvæʃtaɪ
zachariah ˌzækəˈraɪə
zadok ˈzeɪdɒk
zeboim zɪˈbəʊəm
zebulun ˈzebjʊlən
zethar ˈziːθɒ
zidkijah zɪdˈkaɪdʒə
zif zɪf
zilpah ˈzɪlpə
zoan ˈzəʊæn
zoar ˈzəʊə
zophar ˈzəʊfə
`;

export const MOBY_IPA_NAMES: Record<string, string> = Object.fromEntries(
  TABLE.trim().split('\n').map((line) => {
    const [word, ipa] = line.trim().split(' ');
    return [word, ipa];
  }),
);