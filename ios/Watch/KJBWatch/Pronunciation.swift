import Foundation
import AVFoundation

/// Owner 2026-12-04: the app's own pronunciation corrections, the same tables
/// the recorded library is built from, handed to the device voice.
///
/// The verse on screen keeps its printed spelling. Only the words given to the
/// engine are rewritten, and only where the verse settles the sense, so
/// "whoso readeth" is the present "reed" and "have ye not read" is the past
/// "red". Words the engine reads off the letters whatever the sentence says
/// around them are pinned in IPA, exactly as the recorded clips are.
enum Pronunciation {
    private struct Tables: Decodable {
        let respelled: [String: String]
        let ipa: [String: String]
        let revision: String
        var plain: [String: String]? = nil
        var eth: [String: String]? = nil
        var est: [String: String]? = nil
        var nonVerbs: [String]? = nil
    }

    /// The tables travel with the Bible text, so all three apps load the same
    /// corrections from one file.
    private static let tables: Tables = {
        for folder in ["bible", nil] as [String?] {
            guard let url = Bundle.main.url(forResource: "pronunciation",
                                            withExtension: "json",
                                            subdirectory: folder) else { continue }
            if let data = try? Data(contentsOf: url),
               let decoded = try? JSONDecoder().decode(Tables.self, from: data) {
                return decoded
            }
        }
        return Tables(respelled: [:], ipa: [:], revision: "")
    }()

    static var revision: String { tables.revision }

    /// The words the Authorised Version spells the same but says differently.
    private static let senseWords: Set<String> = [
        "lead", "leadeth", "leadest", "leading", "leads",
        "bow", "bows", "bowed", "boweth", "bowing",
        "sow", "soweth", "sowest", "sowed",
        "tear", "tears", "read", "readeth", "readest", "reading",
        "live", "wound", "wounds", "blessed", "blessedness",
        "learned", "naked", "cursed", "aged", "crooked", "beloved", "use", "uses", "close", "excuse", "refuse", "object",
        "present", "record", "rebel", "increase", "perfect", "torment", "separate",
    ]

    private static let modal: Set<String> = ["shall", "shalt", "will", "wilt", "would", "may", "might", "must", "can", "could", "should", "to", "let", "do", "doth", "dost", "didst"]
    private static let pastMark: Set<String> = ["have", "hast", "has", "hath", "had", "having", "did", "never", "not", "ye", "we", "they", "he", "she", "it", "i", "thou", "and", "then", "when", "after", "afterward", "also", "which", "that", "who", "whosoever", "as", "so", "thus", "but", "if", "because", "wherefore", "for", "therefore"]
    private static let objectAfter: Set<String> = ["it", "in", "all", "before", "therein", "them", "out", "the", "unto", "from", "their", "his", "her", "this", "that", "of", "thereout", "thereof"]

    // Treat a hyphenated name as one token, including multiple seams, capitalised
    // suffixes and verse-initial all-caps spelling. Do not join ordinary compounds.
    private static let hyphenRegex: NSRegularExpression? = try? NSRegularExpression(pattern: "[A-Za-z]+(?:-[A-Za-z]+)+")

    // MARK: - The words handed to the engine

    /// The verse as the voice should say it.
    static func spoken(_ text: String) -> String {
        guard !text.isEmpty else { return text }
        var out = text.replacingOccurrences(of: "\\bSt\\.\\s+(?=Matthew\\b|Mark\\b|Luke\\b|John\\b)", with: "Saint ", options: [.regularExpression, .caseInsensitive])
        out = out.replacingOccurrences(of: "’", with: "'")
            .replacingOccurrences(of: "‘", with: "'")
            .replacingOccurrences(of: "ʼ", with: "'")
        // Selah in Psalms and Habakkuk is the punctuated interjection, not
        // the place name in 2 Kings 14:7. Use a single speech-only word to
        // avoid the system voice's incorrect reading of the pinned IPA.
        out = out.replacingOccurrences(of: "\\bSelah(?=\\s*[.:])", with: "seeluh",
                                       options: [.regularExpression, .caseInsensitive])
        // British favour is FAY-vuh; alternate spelling avoids a split -our.
        out = out.replacingOccurrences(of: "\\bfavour(s?)\\b", with: "favor$1",
                                       options: [.regularExpression, .caseInsensitive])
        // The Authorised Version hyphenates compound names ("Beth-lehem",
        // "En-gedi"). A hyphen makes the voice read two words, so it is dropped
        // and the name is spoken as one, which is what lets its pinned form
        // (BETH-li-hem) apply.
        if let hyphenRegex {
            let source = out as NSString
            let matches = hyphenRegex.matches(in: out, range: NSRange(location: 0, length: source.length))
            let rewritten = NSMutableString(string: out)
            for match in matches.reversed() {
                let token = source.substring(with: match.range)
                let joined = token.replacingOccurrences(of: "-", with: "").lowercased()
                if tables.ipa[joined] != nil || tables.respelled[joined] != nil {
                    rewritten.replaceCharacters(in: match.range, with: matchCase(of: token, joined))
                }
            }
            out = rewritten as String
        }
        // Owner 2026-12-04: the KJB prints the ae ligature in Jud\u00e6a, C\u00e6sar,
        // C\u00e6sarea and their kin. The engine reads it off the letters, so it is
        // spelled out here, which is also the spelling the pinned forms are
        // keyed by ("judaea" is joo-DEE-uh).
        // Swift spells a character escape with braces; the ligature is written
        // out plainly here, which is also easier to read.
        out = out
            .replacingOccurrences(of: "æ", with: "ae")
            .replacingOccurrences(of: "Æ", with: "Ae")
            .replacingOccurrences(of: "œ", with: "oe")
            .replacingOccurrences(of: "Œ", with: "Oe")
        out = out.replacingOccurrences(of: "(their\\s+)desert(s?)\\b", with: "$1dessert$2",
                                       options: [.regularExpression, .caseInsensitive])
        out = out.replacingOccurrences(of: "\\bdesert(s?)\\b", with: "dezert$1",
                                        options: [.regularExpression, .caseInsensitive])

        let tokens = tokenise(out)
        let words = tokens.filter { $0.word }.map { $0.text.lowercased() }
        var result = ""
        var index = 0
        var sourcePrefix = ""
        for token in tokens {
            let before = sourcePrefix
            sourcePrefix += token.text
            guard token.word else {
                result += token.text
                continue
            }
            let lower = token.text.lowercased()
            #if os(watchOS) || os(tvOS)
            if inflectionIPA[lower] != nil {
                result += token.text
                index += 1
                continue
            }
            #endif
            let prev = index > 0 ? words[index - 1] : ""
            let next = index + 1 < words.count ? words[index + 1] : ""
            let next2 = index + 2 < words.count ? words[index + 2] : ""
            var said: String? = tables.respelled[lower]
            if said == nil, senseWords.contains(lower) {
                let candidate = say(lower, prev, next, next2, before, String(out.dropFirst(sourcePrefix.count)))
                if candidate != lower { said = candidate }
            }
            if let said {
                result += matchCase(of: token.text, said)
            } else {
                result += token.text
            }
            index += 1
        }
        return result
    }

    /// The same words, with the pinned pronunciations attached to their ranges
    /// so the engine says NAY-kid and ee-LY-juh rather than guessing.
    /// Owner 2026-12-04: the phonetic pins are optional. With pinIPA false the
    /// words still get the respellings, but the built-in voice reads them its own
    /// way, which is the plain, always-audible default.
    static func utterance(_ text: String, pinIPA: Bool = true) -> NSAttributedString {
        let prepared = spoken(text)
        return pinIPA ? pinPrepared(prepared) : NSAttributedString(string: prepared)
    }

    /// The main app's full pass, in its order: sense words, respellings, the
    /// -eth and -est endings, then the pinned IPA for names and archaic words.
    static func matched(_ text: String) -> NSAttributedString {
        let nonVerbs = Set(tables.nonVerbs ?? [])
        let said = tokenise(spoken(text)).map { token -> String in
            guard token.word else { return token.text }
            let lower = token.text.lowercased()
            if tables.ipa[lower] != nil { return token.text }
            var word = tables.plain?[lower]
            if word == nil, lower.count >= 6, lower.hasSuffix("eth"), !nonVerbs.contains(lower) {
                word = tables.eth?[lower] ?? String(lower.dropLast(3)) + "-eth"
            }
            if word == nil { word = tables.est?[lower] }
            guard let word else { return token.text }
            return matchCase(of: token.text, word)
        }.joined()
        return pinPrepared(said)
    }


    #if os(watchOS) || os(tvOS)
    // From whole-name-inventory.json: knownName, no lowercase uses, and
    // an existing pronunciation in the bundled table. No guessed readings.
    private static let narrationNames = Set("""
    aaronites abagtha abana abarim abda abdeel abdi abdon abednego abelbethmaachah abelmaim
    abelmeholah abelmizraim abelshittim abez abi abia abiah abialbon abiasaph abiathar abida abidan
    abiel abiezrite abiezrites abigail abihail abihu abijah abijam abimael abimelech abinadab
    abinoam abiram abishag abishai abishalom abishua abishur abital abitub abiud abner abram accad
    accho achaia achaicus achan achar achaz achbor achim achish achsah achshaph achzib adadah adah
    adaiah adalia adamah adami adbeel addan addar addi addon ader adin adithaim adlai admah admatha
    adna adnah adonibezek adonijah adonikam adonizedek adoraim adoram adrammelech adramyttium adria
    adriel adummim aenon agabus agag agagite agee agrippa agur aharah aharhel ahasai ahasbai
    ahasuerus ahava ahaz ahaziah ahban aher ahiah ahiam ahian ahiezer ahihud ahijah ahikam ahilud
    ahimaaz ahiman ahimelech ahimoth ahinadab ahinoam ahio ahira ahiramites ahisamach ahishahar
    ahishar ahithophel ahitub ahlab ahlai ahoah ahohite aholah aholiab aholibah aholibamah ahumai
    ahuzam ahuzzath aiah aiath aija aijalon ain ajah ajalon akkub akrabbim alammelech alexandrians
    aliah alian allon allonbachuth almodad almon almondiblathaim aloth alphaeus altaschith alush
    alvah alvan amad amal amalek amalekite amalekites amam amana amariah amasa amasai amashai
    amasiah amaziah ami aminadab amittai ammah ammiel ammihud amminadab amminadib ammishaddai
    ammizabad ammon ammonite amnon amok amon amorites amoz amphipolis amplias amram amramites
    amraphel amzi anab anah anaharath anaiah anak anakims anamim anammelech anani ananiah ananias
    anath anathoth andronicus anem aner anethothite anetothite aniam antioch antipas antipatris
    antothijah antothite anub apharsachites apharsathchites apharsites aphek aphekah aphiah aphik
    aphrah aphses apollos appaim apphia appii aquila ara arabah arad arah aram aramnaharaim
    aramzobah aran ararat araunah arbah arbathite arbite archevites archi archippus archite arcturus
    ard ardites ardon areli arelites aretas argob aridai aridatha arieh ariel arimathaea arioch
    arisai aristarchus aristobulus armoni arnan arnon arod arodi arodites aroer aroerite arpad
    arphad arphaxad artaxerxes aruboth arumah arvad arvadite arza asahiah asaiah asareel asarelah
    asenath aser ashan ashbea ashbel ashbelites ashchenaz ashdod ashdodites ashdothites
    ashdothpisgah asher ashima ashkelon ashkenaz ashnah ashpenaz ashriel ashtaroth ashterathite
    ashteroth ashtoreth ashur ashurites ashvath asiel askelon asnah asnappar aspatha asriel
    asrielites asshur asshurim assir assos assur astaroth asuppim asyncritus atad atarah ataroth
    atarothadar atarothaddar ater athach athaiah athaliah athlai atroth attai attalia ava aven avim
    avims avites avith azal azaliah azaniah azarael azareel azariah azaz azaziah azbuk azekah azel
    azem azgad aziel aziza azmaveth azmon aznothtabor azor azotus azriel azrikam azubah azur azzah
    azzan azzur baal baalah baalathbeer baalberith baale baalgad baalhamon baalhanan baalhazor
    baalhermon baalim baalis baalmeon baalpeor baalperazim baalshalisha baaltamar baalzebub
    baalzephon baana baanah baara baaseiah baasha babel babylonish baca bachrites baharumite bahurim
    bajith bakbakkar bakbuk bakbukiah balaam balac baladan balah balak bamothbaal bani barabbas
    barachel barachias barak barhumite bariah barjesus barjona barkos barsabas bartholomew
    bartimaeus baruch barzillai bashan bashanhavothjair bashemath basmath bathrabbim bathsheba
    bathshua bavai bazlith bazluth bealiah bealoth bebai bechorath bedad bedan bedeiah beeliada
    beera beerah beerelim beeri beerlahairoi beeroth beerothites beersheba beeshterah bel bela
    belial belshazzar belteshazzar ben benaiah benammi beneberak benejaakan benhadad benhail
    benhanan beninu benjamite benjamites benoni beon beor bera berachah berachiah beraiah berea
    berechiah bered beriah beriites berites berodachbaladan berothah berothai berothite besai
    besodeiah besor betah beten bethanath bethanoth bethany betharabah betharam betharbel bethaven
    bethbaalmeon bethbarah bethbirei bethcar bethdagon bethdiblathaim bethelite bethemek bether
    bethezel bethgader bethgamul bethhaccerem bethharan bethhogla bethhoglah bethhoron bethjeshimoth
    bethjesimoth bethlebaoth bethlehemjudah bethmaachah bethmarcaboth bethmeon bethnimrah bethpalet
    bethpazzez bethpeor bethphage bethphelet bethrapha bethrehob bethsaida bethshan bethshean
    bethshemesh bethshemite bethshittah bethtappuah bethul bethzur betonim beulah bezai bezaleel
    bezek bezer bichri bidkar bigtha bigthana bigvai bildad bileam bilgah bilgai bilhah bilhan
    bilshan bimhal binea binnui birsha birzavith bishlam bithiah bithron bithynia bizjothjah biztha
    blastus boaz bocheru bochim bohan booz boscath bosor bozez bozkath bozrah bukki bukkiah bul
    bunah bunni buzi buzite cabbon cabul caesarea caiaphas cainan calah calcol calebephratah calneh
    calno camon canaanite canneh capernaum caphthorim caphtorim caphtorims cappadocia carcas
    carchemish careah carmel carmelite carmi carmites carshena casiphia casluhim cenchrea chalcol
    chaldaeans chaldea chaldeans chaldees chanaan charashim charran chebar chedorlaomer chelal
    chelluh chelub chelubai chemarims chemosh chenaanah chenani chenaniah chepharhaammonai chephirah
    cheran cherethims cherethites cherith chesalon chesed chesulloth chezib chidon chileab chilmad
    chimham chinneroth chios chisleu chislon chislothtabor chittim chiun chorashan chorazin chozeba
    chub chushanrishathaim chuza cilicia cinneroth clauda cleopas cleophas cnidus colhozeh colosse
    conaniah coniah cononiah corinthus cornelius cosam coz cozbi crescens cretes cretians crispus
    cush cushan cushi cuthah cyrene cyrenians cyrenius dabareh daberath dagon dalaiah dalmanutha
    dalmatia dalphon damaris danites danjaan dannah dara darda darkon dathan debir decapolis
    dehavites dekar delaiah demas demetrius derbe deuel diblaim diblath dibon dibongad dibri diklah
    dilean dimnah dimon dimonah dinah dinaites dinhabah dionysius diotrephes dishan dishon dizahab
    dodai dodanim dodavah dodo dophkah dothan drusilla dumah dura ebal ebed ebedmelech eber ebiasaph
    ebronah edar eder edom edomite edomites edrei eglah eglaim eglon ehi ehud ekron ekronites eladah
    elah elam elamites elasah elath elbethel eldaah eldad elead elealeh eleasah eleazar
    eleloheisrael eleph elhanan eliab eliada eliadah eliah eliahba eliakim eliam eliasaph eliashib
    eliathah elidad eliel elienai eliezer elihoenai elihoreph elihu elijah elika elim elimelech
    elioenai eliphal eliphaz elipheleh eliphelet eliseus elisha elishama elishaphat elisheba elishua
    eliud elizaphan elizur elkanah elmodam elnaam elnathan eloi elonbethhanan elonites eloth elpaal
    elpalet elparan eltekeh eltekon eltolad elul eluzai elymas elzabad elzaphan emims emmaus emmor
    enan endor eneglaim engannim engedi enhaddah enhakkore enhazor enmishpat enoch enrimmon enrogel
    enshemesh entappuah epaenetus epaphras epaphroditus ephai epher ephesdammim ephesus ephlal
    ephraim ephraimite ephraimites ephrain ephratah ephrath ephrathites ephron eran eranites erastus
    erech eri erites esaias esarhaddon esek eshbaal eshban eshcol eshean eshek eshkalonites eshtaol
    eshtaulites eshtemoa eshtemoh eshton esli esrom etam etham ethan ethanim ethbaal ether ethiopia
    ethiopian ethnan ethni eubulus euodias euphrates eutychus evi evilmerodach ezbai ezbon ezekias
    ezekiel ezel ezem ezer eziongaber eziongeber eznite ezrahite ezri festus fortunatus gaal gaash
    gaba gabbai gabbatha gadarenes gaddiel gadite gadites gaham gahar galal galatia galeed galilaean
    galilaeans gallim gallio gamaliel gammadims gamul gareb garmite gashmu gatam gathhepher
    gathrimmon gaza gazathites gazez gazites gazzam geba gebal geber gebim gedaliah gedeon geder
    gederah gederoth gederothaim gedor gehazi geliloth gemalli gemariah gennesaret genubath gera
    gerar gergesenes gerizim gershom gershonites geshan geshem geshur geshuri gethsemane geuel gezer
    gezrites giah gibbethon gibea gibeah gibeath gibeathite gibeon gibeonite gibeonites giblites
    giddalti giddel gideoni gidom gihon gilalai gilboa gilead gileadite gileadites gilgal giloh
    gilonite gimzo ginath ginnetho ginnethon girgashites gispa gittahhepher gittaim gittites
    gizonite goath gob golan golgotha gomorrah gomorrha gozan grecia greece gudgodah guni gunites
    gurbaal haahashtari habaiah habakkuk habaziniah habor hachaliah hachilah hachmoni hachmonite
    hadad hadadezer hadadrimmon hadar hadarezer hadashah hadassah hadattah hadid hadlai hadoram
    hadrach hagab hagaba hagabah hagarenes hagarites hagerite haggai haggeri haggi haggiah haggites
    haggith hai hakkatan hakkoz hakupha halah halak halhul hali hallohesh halohesh haman hamath
    hamathzobah hammath hammedatha hammelech hammon hammothdor hamonah hamongog hamor hamuel hamul
    hamutal hanameel hanan hananeel hanani hananiah hanes haniel hannah hannathon hanniel hanoch
    hanochites hanun hapharaim hara haradah haran hararite harbona hareph harhaiah harhas harhur
    harim hariph harnepher harod harodite haroeh harorite harsha harum harumaph haruphite haruz
    hasadiah hasenuah hashabiah hashabnah hashabniah hashbadana hashem hashmonah hashub hashubah
    hashum hashupha hasrah hassenaah hasshub hasupha hatach hathath hatipha hatita hattil hattush
    hauran havilah havothjair hazael hazaiah hazaraddar hazarenan hazargaddah hazarhatticon
    hazarshual hazarsusah hazarsusim hazazontamar hazelelponi hazerim hazeroth hazezontamar haziel
    hazo hazor heber heberites hebrew hebrews hebron hebronites hegai hege helah helam helbah helbon
    heldai heleb heled helek helekites helem heleph helez heli helkai helkath helkathhazzurim helon
    hemam hemath hemdan hena henadad henoch hepher hepherites hephzibah heresh hermas hermogenes
    hermon hermonites herod herodians herodias herodion hesed heshbon heshmon heth hethlon hezeki
    hezekiah hezion hezir hezrai hezro hiddai hiddekel hiel hierapolis hilen hilkiah hillel hinnom
    hirah hiram hittite hittites hivite hivites hizkiah hizkijah hobab hobah hod hodaiah hodaviah
    hodesh hodevah hodiah hodijah hoglah hoham holon hophni horam horeb horem horhagidgad hori
    horims horite horites hormah horonaim hosah hoshaiah hoshama hoshea hotham hothan hothir hukkok
    hukok humtah hupham huphamites huppim hurai huram huri hushah hushai husham hushathite hushim
    huzzab ibhar ibleam ibneiah ibnijah ibri ibzan ichabod iconium idalah idbash iddo idumaea idumea
    igal igdaliah igeal iim ijeabarim ijon ikkesh ilai illyricum imla imlah immanuel immer imna
    imnah imrah imri india iphedeiah ira iri irijah irnahash irpeel irshemesh iru isaiah iscah
    ishbah ishbak ishbibenob ishbosheth ishi ishiah ishijah ishma ishmaelite ishmaelites ishmaiah
    ishmeelite ishmeelites ishmerai ishod ishpan ishtob ishuah ishuai ishui ismachiah ismaiah ispah
    israelite israelitish issachar isshiah isuah isui ithai ithamar ithiel ithmah ithnan ithra
    ithran ithream ithrite ithrites ittahkazin ittai ituraea ivah izehar izeharites izhar izharites
    izrahiah izrahite izri jaakan jaakobah jaala jaalah jaalam jaanai jaareoregim jaasau jaasiel
    jaazaniah jaazer jaaziah jaaziel jabal jabbok jabesh jabeshgilead jabez jabin jabneel jabneh
    jachan jachin jachinites jada jadau jaddua jadon jael jagur jahath jahaz jahazah jahaziah
    jahaziel jahdai jahdiel jahdo jahleel jahleelites jahmai jahzah jahzeel jahzeelites jahzerah
    jahziel jair jairite jairus jakan jakeh jakim jalon jambres jamin jaminites jamlech janna jannes
    janoah janohah janum japhia japhlet japhleti japho jarah jareb jared jaresiah jarha jarib
    jarmuth jaroah jashen jasher jashobeam jashub jashubilehem jashubites jasiel jathniel jattir
    jazer jaziz jearim jeaterai jeberechiah jebus jebusite jebusites jecamiah jecholiah jechonias
    jecoliah jeconiah jedaiah jediael jedidah jedidiah jeduthun jeezer jeezerites jegarsahadutha
    jehaleleel jehalelel jehdeiah jehezekel jehiah jehiel jehieli jehizkiah jehoadah jehoaddan
    jehoahaz jehoash jehohanan jehoiachin jehoiada jehoiakim jehoiarib jehonadab jehonathan jehoram
    jehoshabeath jehoshaphat jehosheba jehoshua jehovah jehovahjireh jehovahnissi jehovahshalom
    jehozabad jehozadak jehu jehubbah jehucal jehudi jehudijah jehush jeiel jekabzeel jekameam
    jekamiah jekuthiel jemima jemuel jephthae jephthah jephunneh jerah jered jeremai jeremiah
    jeremoth jeriah jeribai jeriel jerijah jerimoth jerioth jeroboam jeroham jerubbaal jeruel
    jerusha jerushah jesaiah jeshaiah jeshanah jesharelah jeshebeab jesher jeshimon jeshishai
    jeshohaiah jeshua jeshurun jesiah jesimiel jesui jesuites jesurun jether jethlah jethro jetur
    jeuel jeush jeuz jewry jezaniah jezer jezerites jeziel jezliah jezoar jezrahiah jezreel
    jezreelitess jibsam jidlaph jimna jimnah jimnites jiphtah jiphthahel joab joah joahaz joash
    joatham jobab jochebed joed joelah joezer jogbehah jogli joha johanan joiada joiakim joiarib
    jokdeam jokim jokmeam jokneam jokshan joktan joktheel jona jonadab jonan jonathelemrechokim
    joppa jorah jorai jorim jorkoam josabad josaphat josedech joses joshah joshaphat joshaviah
    joshbekashah josiah josias josibiah josiphiah jotbah jotbath jotbathah jotham jozabad jozachar
    jozadak jubal jucal juda judaea judea judith junia jushabhesed juttah kabzeel kadesh
    kadeshbarnea kadmiel kadmonites kallai kanah kareah karkaa karkor karnaim kartah kartan kattath
    kedar kedemah kedemoth kedesh kedeshnaphtali kehelathah keilah kelaiah kelita kemuel kenan
    kenath kenaz kenezite kenite kenites kenizzites kerenhappuch kerioth keturah kezia keziz
    kibrothhattaavah kibzaim kidron kirharesh kirheres kiriathaim kirjath kirjathaim kirjatharba
    kirjatharim kirjathbaal kirjathhuzoth kirjathjearim kirjathsannah kirjathsepher kish kishi
    kishion kison kithlish kitron kittim koa kohath kohathites kolaiah korah korahites korathites
    kore korhites kushaiah laadah laadan laban lachish lael lahad lahairoi lahmam lahmi laish lakum
    lamech laodicea laodiceans lapidoth lasea lasha lasharon leannoth lebana lebanah lebanon lebaoth
    lebbaeus lebonah lecah lehabim lemuel leshem letushim leummim levi levite levites libnah libni
    libnites libya likhi lodebar loruhamah lubim lubims lucas lucifer ludim luhith lycaonia lycia
    lydda lydians lysanias lysias lystra maacah maachah maachathi maachathite maachathites maadai
    maadiah maai maalehacrabbim maarath maaseiah maasiai maath maaz maaziah machbanai machbenah
    machir machirites machnadebai machpelah madai madian madmannah madmenah madon magbish magdala
    magdiel magog magormissabib magpiash mahalah mahalaleel mahalath mahali mahanaim mahanehdan
    maharai mahath mahavite mahazioth mahershalalhashbaz mahlah mahli mahlites mahlon mahol makaz
    makheloth makkedah maktesh malachi malcham malchiah malchiel malchielites malchijah malchiram
    malchishua maleleel mallothi malluch mamre manaen manahath manahethites manasseh manasses
    manassites manoah maoch maon maonites mara maralah marcus mareshah maroth marsena maschil mash
    masrekah massah mathusala matred matri mattan mattanah mattaniah mattatha mattathah mattathias
    mattenai matthan matthat matthias mattithiah mazzaroth meah mearah mebunnai mecherathite medad
    medan mede medeba medes media median megiddo mehetabeel mehetabel mehida mehir meholathite
    mehujael mehuman mehunim mehunims mejarkon mekonah melatiah melchi melchiah melchisedec
    melchishua melchizedek melea melech melicu melita melzar memphis memucan menahem menan meonenim
    meonothai mephaath mephibosheth merab meraiah meraioth merari merarites merathaim meremoth
    meribah meribahkadesh meribbaal merodachbaladan merom meronothite meroz mesech mesha meshach
    meshelemiah meshezabeel meshillemith meshillemoth meshobab meshullam mesobaite mesopotamia
    messiah methegammah methusael methuselah meunim mezahab miamin mibhar mibsam mibzar micaiah
    micha michah michaiah michal michmas michmash michmethah michri michtam middin midian midianite
    midianites migdalel migdalgad migdol migron mijamin mikloth mikneiah milalai milcah milcom
    miletum miletus millo miniamin minni minnith miphkad mirma misgab mishael mishal misham misheal
    mishma mishmannah mishraites mispar misrephothmaim mithcah mithnite mithredath mitylene mizar
    mizpah mizpeh mizzah mnason moab moabites moabitess moadiah moladah molech molid moloch
    morasthite moreh moreshethgath moriah mosera moseroth moza mozah muppim mushi mushites
    muthlabben mysia naamah naaman naamathite naamites naarah naarai naaran naarath naashon naasson
    nabal nachon nachor nadab nagge nahalal nahaliel nahallal nahalol naham nahamani naharai nahash
    nahath nahbi nahshon naioth naphish naphtuhim narcissus nathanmelech naum nazarene nazarite neah
    neapolis neariah nebai nebajoth neballat nebat nebo nebuchadnezzar nebuchadrezzar nebushasban
    nebuzaradan necho nedabiah neginah nehelamite nehemiah nehum nehushta nehushtan neiel nekeb
    nekoda nemuel nemuelites nepheg nephish nephishesim nephthalim nephtoah nephusim nepthalim
    nereus nergal nergalsharezer neriah nero nethaneel nethaniah nethinims netophah netophathi
    netophathite netophathites neziah nezib nibhaz nibshan nicanor nicodemus nicolaitans nicopolis
    niger nimrah nimrim nimrod nineve nineveh ninevites nisan nisroch noadiah nob nobah nod nodab
    noe nogah nohah nophah nun nymphas obadiah obal obed obededom obil oboth ocran oded ohad ohel
    olivet olympas omar omri onam onesimus onesiphorus ophel ophir ophni ophrah oreb oren orion
    ornan orpah osee othni othniel outcast ozem ozni oznites paarai pacatiana padan padanaram padon
    pagiel pahathmoab pai palal palestina palti paltiel paltite pamphylia paphos paran parbar
    parmashta parmenas parnach parosh parshandatha parthians paruah parvaim pasach pasdammim paseah
    pashur patara pathros patrobas pau pedahel pedahzur pedaiah pekah pekahiah pekod pelaiah
    pelaliah pelatiah peleg pelet pelethites pelonite peniel peninnah penuel peor perazim peresh
    perez perezuzza perezuzzah perga pergamos perida perizzite perizzites persia persian peruda
    pethahiah pethor pethuel peulthai phalec phallu phalti phaltiel phanuel pharaoh pharaohhophra
    pharaohnecho pharaohnechoh phares pharez pharisees pharosh pharpar pharzites phaseah phenice
    phenicia phichol philemon philetus philippi philistim philistine philistines philologus phinehas
    phlegon phurah phuvah phygellus pihahiroth pilate pildash pileha piltai pinon piram pirathon
    pirathonite pisidia pison pispah pithom pithon pleiades poratha porcius potiphar potipherah
    prisca prochorus ptolemais puah publius pudens puhites pul punites punon purim puteoli putiel
    raamah raamiah raamses rabbah rabbath rabbith rabmag rabsaris rabshakeh raca rachab rachal
    raddai ragau raguel rahab raham rahel rakem rakkath rakkon ramah ramath ramathaimzophim
    ramathite ramathlehi ramathmizpeh rameses ramiah ramoth ramothgilead rapha raphu reaia reaiah
    reba rechab rechabites rechah reelaiah regem regemmelech rehabiah rehob rehoboam rehum rekem
    remaliah remmon remmonmethoar remphan rephah rephaiah rephaim rephaims rephidim resen resheph
    reu reubenite reumah rezeph rezia rezin rezon rhegium rhesa ribai riblah rimmon rimmonparez
    rinnah riphath rissah rithmah rizpah roboam rogelim rohgah romamtiezer ruhamah rumah sabeans
    sabta sabtah sabtecha sacar sadducees sadoc salah salamis salathiel salcah salchah salem salim
    sallai sallu salmon salu samlah samos samothracia sansannah saphir sapphira sarai saraph sardis
    sardites sarepta sargon sarid saruch sceva secacah sechu segub seir seirath sela selah
    selahammahlekoth seled semachiah semei seneh senir sennacherib senuah seorim sephar sepharvaim
    sepharvites serah seraiah serug seth sethur shaalabbin shaalbim shaalbonite shaaph shaaraim
    shaashgaz shabbethai shachia shadrach shage shahar shaharaim shahazimah shalem shalim shalisha
    shallum shallun shalmai shalman shalmaneser shamariah shamgar shamhuth shamma shammah shammai
    shammoth shammua shamsherai shapham shaphan shaphat shapher sharai sharaim sharar sharon
    sharonite sharuhen shashai shashak shaulites shaveh shavsha shealtiel sheariah shearjashub sheba
    shebah shebam shebaniah shebarim sheber shebna shebuel shecaniah shechaniah shechem shedeur
    shehariah shelanites shelemiah sheleph shelesh shelomi shelomith shelomoth shelumiel shemaah
    shemaiah shemariah shemeber shemer shemida shemidaites shemiramoth shemuel shenazar shenir
    shepham shephathiah shephatiah shephi shepho shephuphan sherah sherebiah sheresh sherezer
    sheshach sheshai sheshan sheshbazzar shethar shetharboznai sheva shibboleth shibmah shicron
    shihor shihorlibnath shilhi shilhim shillem shillemites shiloah shiloh shiloni shilonite
    shilonites shilshah shimea shimeah shimeam shimeath shimeathites shimei shimeon shimhi shimi
    shimites shimma shimon shimrath shimri shimrith shimron shimronites shimronmeron shimshai shinab
    shinar shion shiphi shiphmite shiphrah shiphtan shisha shishak shitrai shiza shoa shobab shobach
    shobai shobal shobek shobi shocho shochoh shoco shoham shomer shophach shophan shoshannim shua
    shuah shual shubael shuham shuhamites shuhite shulamite shumathites shunem shuni shunites
    shupham shuphamites shuppim shushan shushaneduth shuthalhites shuthelah siaha sibbecai sibbechai
    sibmah sibraim sichem siddim sidon sidonians sihon sihor silla siloah simeonites simri sinai
    sinim siphmoth sippai sirah sirion sisamai sisera sitnah sivan socho sochoh socoh sodi sodoma
    sopater sorek sosipater sosthenes sotai stachys stephanas stoicks suah succoth succothbenoth
    suchathites sukkiims sur susanchites sychar sychem syene syntyche syracuse syria syriack
    syriadamascus syriamaachah syrian syrophenician taanach taanathshiloh tabbaoth tabbath tabeal
    tabeel taberah tabrimon tachmonite tadmor tahan tahanites tahapanes tahath tahpanhes tahpenes
    tahrea tahtimhodshi talmai talmon tamah tamar tammuz taphath tappuah tarah taralah tarpelites
    tarshish tartak tartan tatnai tebah tebaliah tehaphnehes tehinnah tekel tekoa tekoah tekoite
    tekoites telabib telah telaim telassar telem telharesha telharsa telmelah temani temanites
    temeni terah teresh tertullus thaddaeus thahash thamah thamar thara tharshish thebez thelasar
    theophilus thessalonica theudas thimnathah thummim thyatira tiberias tibhath tibni tidal
    tiglathpileser tikvah tikvath tilgathpilneser tilon timna timnah timnath timnathheres
    timnathserah timnite timotheus tiphsah tiras tirathites tirhakah tirhanah tiria tirzah tishbite
    tizite toah tobadonijah tobijah tochen togarmah tohu tola tolaites tophel tophet topheth
    trachonitis troas trogyllium trophimus tryphena tryphosa tubal tubalcain tychicus tyrus uel ulai
    ulam ummah unni uphaz urias uriel urijah urim uthai uzai uzal uzza uzzah uzzensherah uzzi uzzia
    uzziah uzziel uzzielites vajezatha vaniah vashni vashti vophsi zaanaim zaanan zaanannim zaavan
    zabad zabbai zabbud zabdi zabdiel zabud zabulon zaccai zacchaeus zacchur zaccur zachariah
    zacharias zacher zadok zaham zair zalaph zalmon zalmonah zalmunna zamzummims zanoah
    zaphnathpaaneah zaphon zara zarah zareah zareathites zared zarephath zaretan zarethshahar
    zarhites zartanah zarthan zatthu zattu zavan zaza zebadiah zebah zebaim zebina zeboiim zeboim
    zebudah zebul zebulonite zebulun zebulunites zechariah zedad zedekiah zeeb zelah zelek
    zelophehad zelotes zelzah zemaraim zemarite zemira zenan zenas zephaniah zephath zephathah zephi
    zepho zephon zephonites zerah zerahiah zered zereda zeredathah zererath zeresh zeri zeror zeruah
    zerubbabel zeruiah zetham zethan zethar zia ziba zibeon zibia zibiah zichri ziddim zidkijah
    zidon zidonians ziha ziklag zilpah zilthai zimmah zimran zimri zina zior ziphah ziphims ziphion
    ziphites ziphron zippor zipporah zithri ziza zizah zoan zoar zoba zobah zobebah zohar zophah
    zophai zophar zophim zorah zorathites zoreah zorites zorobabel zuar zuriel zurishaddai
    zuzims
    """.split(whereSeparator: { $0.isWhitespace }).map { String($0) })

    // Only inventory verb forms are eligible. Never infer a verb from the
    // last letters of a name (Nazareth), ordinal (twentieth) or noun (priest).
    // Use the shared table first. The fallback forms are speech rules, not
    // listener approvals or additional attestations of Received Pronunciation.
    private static let inflectionIPA: [String: String] = {
        var result: [String: String] = [:]
        let bundled = """
        abhorrest abhorreth abideth abodest aboundeth acceptest accepteth accuseth acknowledgeth
        advantageth affecteth barest calveth carriest carrieth castest casteth causest ceaseth changest
        chargest chastenest chasteneth chastiseth cherisheth choosest chooseth clothest commandest
        commandeth concealeth concerneth condemnest condemneth confirmeth considerest considereth
        consulteth consumeth continueth converteth coverest covereth criest crieth crownest crowneth
        cuttest cutteth darkeneth dasheth dealeth decayeth declareth defendest delayeth deliverest
        delivereth denieth departeth descendeth deserveth desirest desireth devoureth dieth directeth
        disappointeth discerneth discovereth disguiseth dishonourest dishonoureth dissolvest
        distributeth divideth doubteth draweth dreameth dresseth drieth driveth endeth enlargeth
        entereth entreateth erreth escapeth establisheth exaltest exerciseth exhorteth faintest
        fashioneth fighteth findest findeth flourisheth foameth followeth forbeareth forbiddeth
        forgettest forgetteth formeth forsaketh frustrateth gatherest gathereth gloriest glorieth
        groaneth gropeth groweth hearest heareth hearkeneth heweth hindereth honourest honoureth
        hurleth increasest increaseth knocketh laugheth leaveneth licketh livest liveth loatheth
        lodgest lodgeth looseth maketh meanest mockest mocketh mourneth nourisheth observest observeth
        occupieth openest openeth opposest opposeth ordaineth ordereth oughtest overcometh owest oweth
        pardoneth passest passeth perceivest perceiveth performeth perisheth persecutest pertaineth
        pitieth planteth pondereth possessest possesseth preachest preacheth preparest prepareth
        preservest preserveth prevailest prevaileth preventest proceedeth proclaimeth procureth
        profiteth prolongeth prophesieth prospereth proveth provoketh purgeth purifieth pursueth
        puttest putteth receiveth refuseth reignest reigneth rejecteth remainest remaineth rememberest
        remembereth removeth renewest reproachest reproacheth reproveth requirest requireth resisteth
        restoreth returneth revealeth rideth roareth runnest runneth saluteth sanctifieth savest saveth
        scattereth scornest scorneth searchest searcheth seduceth seemeth sendest sendeth separateth
        serveth sewest seweth sharpeneth slanderest slandereth slumbereth smelleth speakest speaketh
        spendest spendeth spreadest spreadeth strengthenedst strengtheneth striketh subdueth sufferest
        suffereth sufficeth swimmest swimmeth tarrieth tasteth teareth tempteth thirsteth troublest
        troubleth uncovereth understandest understandeth usest useth valuest vomiteth wanderest
        wandereth wanteth washest weareth wearieth withholdeth worshippeth woundeth writest
        writeth
        """
        for key in bundled.split(whereSeparator: { $0.isWhitespace }) {
            let word = String(key)
            result[word] = tables.ipa[word]
        }
        // Whole forms from the saved Wiktionary evidence (unlabelled IPA),
        // then irregular forms and derived British stem + suffix readings.
        let rows = """
        abidest əˈbaɪdɪst
        drinkest ˈdrɪŋkɪst
        healest ˈhiːlɪst
        hopest ˈhəʊpɪst
        offerest ˈɒfərɪst
        praisest ˈpreɪzɪst
        receivest rɪˈsiːvɪst
        shuttest ˈʃʌtɪst
        sojournest ˈsɒdʒənɪst
        waitest ˈweɪtɪst
        workest ˈwɜːkɪst
        worshippest ˈwɜːʃɪpɪst
        magnifieth ˈmæɡnɪfaɪɪθ
        mortifieth ˈmɔːtɪfaɪɪθ
        cometh ˈkʌməθ
        diddest ˈdɪdɛst
        doest ˈduːɪst
        doeth ˈduːɪθ
        loveth ˈlʌvəθ
        readeth ˈriːdəθ
        sayest ˈseɪɪst
        didst dɪdst
        hadst hædst
        canst kænst
        dost dʌst
        hast hæst
        wast wɒst
        saidst sɛdst
        laidst leɪdst
        durst dɜːst
        wouldst wʊdst
        couldst kʊdst
        shouldst ʃʊdst
        doth dʌθ
        saith sɛθ
        hath hæθ
        addeth ˈædɪθ
        adorneth əˈdɔːnɪθ
        afflictest əˈflɪktɪst
        agreeth əˈɡriːɪθ
        aileth ˈeɪlɪθ
        alloweth əˈlaʊɪθ
        altereth ˈɔːltərɪθ
        anointedst əˈnɔɪntɪdst
        anointest əˈnɔɪntɪst
        answeredst ˈɑːnsərɪdst
        answerest ˈɑːnsərɪst
        answereth ˈɑːnsərɪθ
        appeareth əˈpɪərɪθ
        appeaseth əˈpiːzɪθ
        appertaineth ˌæpəˈteɪnɪθ
        appointeth əˈpɔɪntɪθ
        approacheth əˈprəʊtʃɪθ
        approvest əˈpruːvɪst
        approveth əˈpruːvɪθ
        ariseth əˈraɪzɪθ
        ascendeth əˈsɛndɪθ
        askest ˈɑːskɪst
        asketh ˈɑːskɪθ
        availeth əˈveɪlɪθ
        avengeth əˈvɛndʒɪθ
        awakest əˈweɪkɪst
        awaketh əˈweɪkɪθ
        backbiteth ˈbækbaɪtɪθ
        badest ˈbeɪdɪst
        baketh ˈbeɪkɪθ
        baptizest bæpˈtaɪzɪst
        baptizeth bæpˈtaɪzɪθ
        bearest ˈbɛərɪst
        beareth ˈbɛərɪθ
        beatest ˈbiːtɪst
        beateth ˈbiːtɪθ
        becamest bɪˈkeɪmɪst
        becometh bɪˈkʌmɪθ
        befalleth bɪˈfɔːlɪθ
        begettest bɪˈɡɛtɪst
        begetteth bɪˈɡɛtɪθ
        beginnest bɪˈɡɪnɪst
        behaveth bɪˈheɪvɪθ
        beholdest bɪˈhəʊldɪst
        beholdeth bɪˈhəʊldɪθ
        believest bɪˈliːvɪst
        believeth bɪˈliːvɪθ
        belongest bɪˈlɒŋɪst
        belongeth bɪˈlɒŋɪθ
        bendeth ˈbɛndɪθ
        bereaveth bɪˈriːvɪθ
        betrayest bɪˈtreɪɪst
        betrayeth bɪˈtreɪɪθ
        bewaileth bɪˈweɪlɪθ
        bewrayeth bɪˈreɪɪθ
        biddeth ˈbɪdɪθ
        bindeth ˈbaɪndɪθ
        biteth ˈbaɪtɪθ
        blasphemest blæsˈfiːmɪst
        blasphemeth blæsˈfiːmɪθ
        blessest ˈblɛsɪst
        blesseth ˈblɛsɪθ
        blindeth ˈblaɪndɪθ
        blotteth ˈblɒtɪθ
        bloweth ˈbləʊɪθ
        boastest ˈbəʊstɪst
        boasteth ˈbəʊstɪθ
        borroweth ˈbɒrəʊɪθ
        boweth ˈbaʊɪθ
        brakest ˈbreɪkɪst
        breakest ˈbreɪkɪst
        breaketh ˈbreɪkɪθ
        breatheth ˈbriːðɪθ
        bridleth ˈbraɪdəlɪθ
        bringest ˈbrɪŋɪst
        bringeth ˈbrɪŋɪθ
        broughtest ˈbrɔːtɪst
        buildedst ˈbɪldɪdst
        buildest ˈbɪldɪst
        buildeth ˈbɪldɪθ
        burneth ˈbɜːnɪθ
        buyest ˈbaɪɪst
        buyeth ˈbaɪɪθ
        calledst ˈkɔːlɪdst
        callest ˈkɔːlɪst
        calleth ˈkɔːlɪθ
        camest ˈkeɪmɪst
        carest ˈkɛərɪst
        careth ˈkɛərɪθ
        castedst ˈkɑːstɪdst
        catcheth ˈkætʃɪθ
        causeth ˈkɔːzɪθ
        challengeth ˈtʃælɪndʒɪθ
        chanceth ˈtʃɑːnsɪθ
        changeth ˈtʃeɪndʒɪθ
        chargedst ˈtʃɑːdʒɪdst
        chaseth ˈtʃeɪsɪθ
        cheereth ˈtʃɪərɪθ
        cheweth ˈtʃuːɪθ
        clappeth ˈklæpɪθ
        cleanseth ˈklɛnzɪθ
        cleaveth ˈkliːvɪθ
        climbeth ˈklaɪmɪθ
        comest ˈkʌmɪst
        comfortedst ˈkʌmfətɪdst
        comforteth ˈkʌmfətɪθ
        commandedst kəˈmɑːndɪdst
        commendeth kəˈmɛndɪθ
        committest kəˈmɪtɪst
        committeth kəˈmɪtɪθ
        compassest ˈkʌmpəsɪst
        compasseth ˈkʌmpəsɪθ
        compellest kəmˈpɛlɪst
        compoundeth kəmˈpaʊndɪθ
        confesseth kənˈfɛsɪθ
        consentedst kənˈsɛntɪdst
        consisteth kənˈsɪstɪθ
        constraineth kənˈstreɪnɪθ
        containeth kənˈteɪnɪθ
        contemneth kənˈtɛmɪθ
        contendest kənˈtɛndɪst
        contendeth kənˈtɛndɪθ
        convinceth kənˈvɪnsɪθ
        correcteth kəˈrɛktɪθ
        corrupteth kəˈrʌptɪθ
        coucheth ˈkaʊtʃɪθ
        couldest ˈkʊdɪst
        counteth ˈkaʊntɪθ
        coupleth ˈkʌpəlɪθ
        coveredst ˈkʌvərɪdst
        coveteth ˈkʌvətɪθ
        craveth ˈkreɪvɪθ
        createth kriˈeɪtɪθ
        creepeth ˈkriːpɪθ
        croucheth ˈkraʊtʃɪθ
        crownedst ˈkraʊnɪdst
        cumbereth ˈkʌmbərɪθ
        cursedst ˈkɜːsɪdst
        cursest ˈkɜːsɪst
        curseth ˈkɜːsɪθ
        dealest ˈdiːlɪst
        deceiveth dɪˈsiːvɪθ
        deckedst ˈdɛkɪdst
        deckest ˈdɛkɪst
        decketh ˈdɛkɪθ
        declineth dɪˈklaɪnɪθ
        deferreth dɪˈfɜːrɪθ
        defiledst dɪˈfaɪlɪdst
        defileth dɪˈfaɪlɪθ
        delightest dɪˈlaɪtɪst
        delighteth dɪˈlaɪtɪθ
        deliveredst dɪˈlɪvərɪdst
        describeth dɪˈskraɪbɪθ
        desiredst dɪˈzaɪərɪdst
        despisest dɪˈspaɪzɪst
        despiseth dɪˈspaɪzɪθ
        destroyest dɪˈstrɔɪɪst
        destroyeth dɪˈstrɔɪɪθ
        deviseth dɪˈvaɪzɪθ
        devourest dɪˈvaʊərɪst
        diest ˈdaɪɪst
        differeth ˈdɪfərɪθ
        diggedst ˈdɪɡɪdst
        diggeth ˈdɪɡɪθ
        dippeth ˈdɪpɪθ
        disannulleth ˌdɪsəˈnʌlɪθ
        dissembleth dɪˈsɛmbəlɪθ
        divineth dɪˈvaɪnɪθ
        drewest ˈdruːɪst
        driedst ˈdraɪɪdst
        drinketh ˈdrɪŋkɪθ
        droppeth ˈdrɒpɪθ
        dureth ˈdjʊərɪθ
        dwellest ˈdwɛlɪst
        dwelleth ˈdwɛlɪθ
        earneth ˈɜːnɪθ
        eatest ˈiːtɪst
        eateth ˈiːtɪθ
        edifieth ˈɛdɪfaɪɪθ
        emboldeneth ɪmˈbəʊldənɪθ
        encampeth ɪnˈkæmpɪθ
        endureth ɪnˈdjʊərɪθ
        enrichest ɪnˈrɪtʃɪst
        entangleth ɪnˈtæŋɡəlɪθ
        enticeth ɪnˈtaɪsɪθ
        enviest ˈɛnviɪst
        envieth ˈɛnviɪθ
        escheweth ɪsˈtʃuːɪθ
        esteemeth ɪˈstiːmɪθ
        exacteth ɪɡˈzæktɪθ
        exalteth ɪɡˈzɔːltɪθ
        exceedest ɪkˈsiːdɪst
        exceedeth ɪkˈsiːdɪθ
        excellest ɪkˈsɛlɪst
        excelleth ɪkˈsɛlɪθ
        executedst ˈɛksɪkjuːtɪdst
        executest ˈɛksɪkjuːtɪst
        executeth ˈɛksɪkjuːtɪθ
        extendeth ɪkˈstɛndɪθ
        fadeth ˈfeɪdɪθ
        faileth ˈfeɪlɪθ
        fainteth ˈfeɪntɪθ
        fallest ˈfɔːlɪst
        falleth ˈfɔːlɪθ
        fastest ˈfɑːstɪst
        favourest ˈfeɪvərɪst
        favoureth ˈfeɪvərɪθ
        fearest ˈfɪərɪst
        feareth ˈfɪərɪθ
        feedest ˈfiːdɪst
        feedeth ˈfiːdɪθ
        feignest ˈfeɪnɪst
        fellest ˈfɛlɪst
        fetcheth ˈfɛtʃɪθ
        filledst ˈfɪlɪdst
        fillest ˈfɪlɪst
        filleth ˈfɪlɪθ
        fitteth ˈfɪtɪθ
        flattereth ˈflætərɪθ
        fleddest ˈflɛdɪst
        fleeth ˈfliːɪθ
        flieth ˈflaɪɪθ
        floweth ˈfləʊɪθ
        fluttereth ˈflʌtərɪθ
        foldeth ˈfəʊldɪθ
        followedst ˈfɒləʊɪdst
        foreseeth fɔːˈsiːɪθ
        forgavest fəˈɡeɪvɪst
        forgiveth fəˈɡɪvɪθ
        forsookest fəˈsʊkɪst
        fouledst ˈfaʊlɪdst
        foundest ˈfaʊndɪst
        frameth ˈfreɪmɪθ
        fretteth ˈfrɛtɪθ
        gaddest ˈɡædɪst
        gavest ˈɡeɪvɪst
        gendereth ˈdʒɛndərɪθ
        getteth ˈɡɛtɪθ
        girdedst ˈɡɜːdɪdst
        girdeth ˈɡɜːdɪθ
        givest ˈɡɪvɪst
        giveth ˈɡɪvɪθ
        glorifieth ˈɡlɔːrɪfaɪɪθ
        gnasheth ˈnæʃɪθ
        goest ˈɡəʊɪst
        goeth ˈɡəʊɪθ
        graveth ˈɡreɪvɪθ
        greeteth ˈɡriːtɪθ
        grieveth ˈɡriːvɪθ
        halteth ˈhɔːltɪθ
        handleth ˈhændəlɪθ
        hangeth ˈhæŋɪθ
        happeneth ˈhæpənɪθ
        hardeneth ˈhɑːdənɪθ
        hasteneth ˈheɪsənɪθ
        hasteth ˈheɪstɪθ
        hatcheth ˈhætʃɪθ
        hatest ˈheɪtɪst
        hateth ˈheɪtɪθ
        healeth ˈhiːlɪθ
        heapeth ˈhiːpɪθ
        heardest ˈhɜːdɪst
        hearkenedst ˈhɑːkənɪdst
        helpeth ˈhɛlpɪθ
        hidest ˈhaɪdɪst
        hideth ˈhaɪdɪθ
        hirest ˈhaɪərɪst
        holdest ˈhəʊldɪst
        holdeth ˈhəʊldɪθ
        hopeth ˈhəʊpɪθ
        humbledst ˈhʌmbəlɪdst
        humbleth ˈhʌmbəlɪθ
        huntest ˈhʌntɪst
        hunteth ˈhʌntɪθ
        imagineth ɪˈmædʒɪnɪθ
        imputeth ɪmˈpjuːtɪθ
        inclineth ɪnˈklaɪnɪθ
        inhabitest ɪnˈhæbɪtɪst
        inhabiteth ɪnˈhæbɪtɪθ
        inheriteth ɪnˈhɛrɪtɪθ
        inquirest ɪnˈkwaɪərɪst
        intendest ɪnˈtɛndɪst
        intermeddleth ˌɪntəˈmɛdəlɪθ
        judgest ˈdʒʌdʒɪst
        judgeth ˈdʒʌdʒɪθ
        justifieth ˈdʒʌstɪfaɪɪθ
        keepest ˈkiːpɪst
        keepeth ˈkiːpɪθ
        killedst ˈkɪlɪdst
        killest ˈkɪlɪst
        killeth ˈkɪlɪθ
        kindleth ˈkɪndəlɪθ
        knewest ˈnjuːɪst
        knowest ˈnəʊɪst
        knoweth ˈnəʊɪθ
        laboureth ˈleɪbərɪθ
        lackest ˈlækɪst
        lacketh ˈlækɪθ
        ladeth ˈleɪdɪθ
        languisheth ˈlæŋɡwɪʃɪθ
        lappeth ˈlæpɪθ
        layedst ˈleɪɪdst
        layest ˈleɪɪst
        layeth ˈleɪɪθ
        leadest ˈliːdɪst
        leadeth ˈliːdɪθ
        leaneth ˈliːnɪθ
        leaveth ˈliːvɪθ
        leddest ˈlɛdɪst
        leftest ˈlɛftɪst
        lendeth ˈlɛndɪθ
        lettest ˈlɛtɪst
        letteth ˈlɛtɪθ
        liest ˈlaɪɪst
        lieth ˈlaɪɪθ
        liftest ˈlɪftɪst
        lifteth ˈlɪftɪθ
        lighteneth ˈlaɪtənɪθ
        lightest ˈlaɪtɪst
        lighteth ˈlaɪtɪθ
        liketh ˈlaɪkɪθ
        limiteth ˈlɪmɪtɪθ
        lingereth ˈlɪŋɡərɪθ
        listeth ˈlɪstɪθ
        loadeth ˈləʊdɪθ
        longedst ˈlɒŋɪdst
        longeth ˈlɒŋɪθ
        lookest ˈlʊkɪst
        looketh ˈlʊkɪθ
        loseth ˈluːzɪθ
        lotheth ˈləʊðɪθ
        lovedst ˈlʌvɪdst
        lovest ˈlʌvɪst
        loweth ˈləʊɪθ
        lusteth ˈlʌstɪθ
        madest ˈmeɪdɪst
        maintainest meɪnˈteɪnɪst
        makest ˈmeɪkɪst
        marchedst ˈmɑːtʃɪdst
        markest ˈmɑːkɪst
        marketh ˈmɑːkɪθ
        marrieth ˈmæriɪθ
        mayest ˈmeɪɪst
        meaneth ˈmiːnɪθ
        meddleth ˈmɛdəlɪθ
        meetest ˈmiːtɪst
        meeteth ˈmiːtɪθ
        melteth ˈmɛltɪθ
        mightest ˈmaɪtɪst
        ministereth ˈmɪnɪstərɪθ
        movedst ˈmuːvɪdst
        moveth ˈmuːvɪθ
        multipliedst ˈmʌltɪplaɪɪdst
        multiplieth ˈmʌltɪplaɪɪθ
        mustereth ˈmʌstərɪθ
        nameth ˈneɪmɪθ
        needest ˈniːdɪst
        needeth ˈniːdɪθ
        numberest ˈnʌmbərɪst
        obeyedst əˈbeɪɪdst
        obeyeth əˈbeɪɪθ
        obtaineth əbˈteɪnɪθ
        offereth ˈɒfərɪθ
        oppresseth əˈprɛsɪθ
        overfloweth ˌəʊvəˈfləʊɪθ
        overtaketh ˌəʊvəˈteɪkɪθ
        overthroweth ˌəʊvəˈθrəʊɪθ
        overturneth ˌəʊvəˈtɜːnɪθ
        owneth ˈəʊnɪθ
        pacifieth ˈpæsɪfaɪɪθ
        paintedst ˈpeɪntɪdst
        panteth ˈpæntɪθ
        partakest pɑːˈteɪkɪst
        parteth ˈpɑːtɪθ
        passedst ˈpɑːsɪdst
        paweth ˈpɔːɪθ
        payeth ˈpeɪɪθ
        persuadest pəˈsweɪdɪst
        persuadeth pəˈsweɪdɪθ
        perverteth pəˈvɜːtɪθ
        pierceth ˈpɪəsɪθ
        pineth ˈpaɪnɪθ
        pisseth ˈpɪsɪθ
        plantedst ˈplɑːntɪdst
        playedst ˈpleɪɪdst
        playeth ˈpleɪɪθ
        pleadeth ˈpliːdɪθ
        pleaseth ˈpliːzɪθ
        plotteth ˈplɒtɪθ
        ploweth ˈplaʊɪθ
        plucketh ˈplʌkɪθ
        pouredst ˈpɔːrɪdst
        poureth ˈpɔːrɪθ
        praiseth ˈpreɪzɪθ
        prayest ˈpreɪɪst
        prayeth ˈpreɪɪθ
        preparedst prɪˈpɛərɪdst
        presseth ˈprɛsɪθ
        profaneth prəˈfeɪnɪθ
        promisedst ˈprɒmɪsɪdst
        provideth prəˈvaɪdɪθ
        provokedst prəˈvəʊkɪdst
        publisheth ˈpʌblɪʃɪθ
        puffeth ˈpʌfɪθ
        purposeth ˈpɜːpəsɪθ
        quickeneth ˈkwɪkənɪθ
        quieteth ˈkwaɪətɪθ
        rageth ˈreɪdʒɪθ
        raiseth ˈreɪzɪθ
        rattleth ˈrætəlɪθ
        reacheth ˈriːtʃɪθ
        readest ˈriːdɪst
        reapest ˈriːpɪst
        reapeth ˈriːpɪθ
        rebellest rɪˈbɛlɪst
        rebuketh rɪˈbjuːkɪθ
        receivedst rɪˈsiːvɪdst
        reckoneth ˈrɛkənɪθ
        recompensest ˈrɛkəmpɛnsɪst
        redeemedst rɪˈdiːmɪdst
        redeemeth rɪˈdiːmɪθ
        refraineth rɪˈfreɪnɪθ
        refresheth rɪˈfrɛʃɪθ
        refusedst rɪˈfjuːzɪdst
        regardest rɪˈɡɑːdɪst
        regardeth rɪˈɡɑːdɪθ
        rejoicest rɪˈdʒɔɪsɪst
        rejoiceth rɪˈdʒɔɪsɪθ
        relieveth rɪˈliːvɪθ
        renderest ˈrɛndərɪst
        rendereth ˈrɛndərɪθ
        rentest ˈrɛntɪst
        repayeth rɪˈpeɪɪθ
        repeateth rɪˈpiːtɪθ
        repentest rɪˈpɛntɪst
        repenteth rɪˈpɛntɪθ
        repliest rɪˈplaɪɪst
        rescueth ˈrɛskjuːɪθ
        reserveth rɪˈzɜːvɪθ
        respecteth rɪˈspɛktɪθ
        restest ˈrɛstɪst
        resteth ˈrɛstɪθ
        restrainest rɪˈstreɪnɪst
        retaineth rɪˈteɪnɪθ
        revengeth rɪˈvɛndʒɪθ
        revilest rɪˈvaɪlɪst
        rewardeth rɪˈwɔːdɪθ
        risest ˈraɪzɪst
        riseth ˈraɪzɪθ
        roasteth ˈrəʊstɪθ
        robbeth ˈrɒbɪθ
        rolleth ˈrəʊlɪθ
        rulest ˈruːlɪst
        ruleth ˈruːlɪθ
        rusheth ˈrʌʃɪθ
        sacrificedst ˈsækrɪfaɪsɪdst
        sacrificeth ˈsækrɪfaɪsɪθ
        satest ˈsætɪst
        satisfiest ˈsætɪsfaɪɪst
        satisfieth ˈsætɪsfaɪɪθ
        savourest ˈseɪvərɪst
        sawest ˈsɔːɪst
        scaleth ˈskeɪlɪθ
        scarest ˈskɛərɪst
        scourgeth ˈskɔːdʒɪθ
        sealest ˈsiːlɪst
        sealeth ˈsiːlɪθ
        seekest ˈsiːkɪst
        seeketh ˈsiːkɪθ
        seest ˈsiːɪst
        seeth ˈsiːɪθ
        sellest ˈsɛlɪst
        selleth ˈsɛlɪθ
        sentest ˈsɛntɪst
        servedst ˈsɜːvɪdst
        servest ˈsɜːvɪst
        settest ˈsɛtɪst
        setteth ˈsɛtɪθ
        settlest ˈsɛtəlɪst
        shaketh ˈʃeɪkɪθ
        shameth ˈʃeɪmɪθ
        sheddeth ˈʃɛdɪθ
        shewedst ˈʃəʊɪdst
        shewest ˈʃəʊɪst
        sheweth ˈʃəʊɪθ
        shineth ˈʃaɪnɪθ
        shooteth ˈʃuːtɪθ
        shouldest ˈʃʊdɪst
        shouteth ˈʃaʊtɪθ
        shutteth ˈʃʌtɪθ
        sighest ˈsaɪɪst
        sigheth ˈsaɪɪθ
        signifieth ˈsɪɡnɪfaɪɪθ
        singeth ˈsɪŋɪθ
        sinnest ˈsɪnɪst
        sinneth ˈsɪnɪθ
        sittest ˈsɪtɪst
        sitteth ˈsɪtɪθ
        skippedst ˈskɪpɪdst
        slayeth ˈsleɪɪθ
        sleepest ˈsliːpɪst
        sleepeth ˈsliːpɪθ
        slewest ˈsluːɪst
        slideth ˈslaɪdɪθ
        slippeth ˈslɪpɪθ
        smitest ˈsmaɪtɪst
        smiteth ˈsmaɪtɪθ
        smootheth ˈsmuːðɪθ
        smotest ˈsməʊtɪst
        snuffeth ˈsnʌfɪθ
        sojourneth ˈsɒdʒənɪθ
        sorroweth ˈsɒrəʊɪθ
        soundeth ˈsaʊndɪθ
        sowedst ˈsəʊɪdst
        sowest ˈsəʊɪst
        soweth ˈsəʊɪθ
        spakest ˈspeɪkɪst
        spareth ˈspɛərɪθ
        spoilest ˈspɔɪlɪst
        spoileth ˈspɔɪlɪθ
        springeth ˈsprɪŋɪθ
        sprinkleth ˈsprɪŋkəlɪθ
        stablisheth ˈstæblɪʃɪθ
        staggereth ˈstæɡərɪθ
        standest ˈstændɪst
        standeth ˈstændɪθ
        stayeth ˈsteɪɪθ
        stealeth ˈstiːlɪθ
        steppeth ˈstɛpɪθ
        sticketh ˈstɪkɪθ
        stillest ˈstɪlɪst
        stilleth ˈstɪlɪθ
        stingeth ˈstɪŋɪθ
        stinketh ˈstɪŋkɪθ
        stirreth ˈstɜːrɪθ
        stonest ˈstəʊnɪst
        stoodest ˈstʊdɪst
        stoopeth ˈstuːpɪθ
        stoppeth ˈstɒpɪθ
        straiteneth ˈstreɪtənɪθ
        stretchedst ˈstrɛtʃɪdst
        stretchest ˈstrɛtʃɪst
        stretcheth ˈstrɛtʃɪθ
        striveth ˈstraɪvɪθ
        studieth ˈstʌdiɪθ
        stumbleth ˈstʌmbəlɪθ
        subduedst səbˈdjuːɪdst
        succeedest səkˈsiːɪst
        supplieth səˈplaɪɪθ
        swalloweth ˈswɒləʊɪθ
        swarest ˈswɛərɪst
        sweareth ˈswɛərɪθ
        takest ˈteɪkɪst
        taketh ˈteɪkɪθ
        talkest ˈtɔːkɪst
        talketh ˈtɔːkɪθ
        tarriest ˈtæriɪst
        teachest ˈtiːtʃɪst
        teacheth ˈtiːtʃɪθ
        tellest ˈtɛlɪst
        telleth ˈtɛlɪθ
        tendeth ˈtɛndɪθ
        terrifiest ˈtɛrɪfaɪɪst
        testifiedst ˈtɛstɪfaɪɪdst
        testifieth ˈtɛstɪfaɪɪθ
        thinkest ˈθɪŋkɪst
        thinketh ˈθɪŋkɪθ
        thoughtest ˈθɔːtɪst
        thresheth ˈθrɛʃɪθ
        threwest ˈθruːɪst
        thrusteth ˈθrʌstɪθ
        thundereth ˈθʌndərɪθ
        tillest ˈtɪlɪst
        tilleth ˈtɪlɪθ
        tookest ˈtʊkɪst
        toucheth ˈtʌtʃɪθ
        transgressest trænzˈɡrɛsɪst
        transgresseth trænzˈɡrɛsɪθ
        travailest ˈtræveɪlɪst
        travaileth ˈtræveɪlɪθ
        travelleth ˈtrævəlɪθ
        treadeth ˈtrɛdɪθ
        treasurest ˈtrɛʒərɪst
        trembleth ˈtrɛmbəlɪθ
        trickleth ˈtrɪkəlɪθ
        triest ˈtraɪɪst
        trieth ˈtraɪɪθ
        trimmest ˈtrɪmɪst
        troubledst ˈtrʌbəlɪdst
        trustedst ˈtrʌstɪdst
        trustest ˈtrʌstɪst
        trusteth ˈtrʌstɪθ
        turnest ˈtɜːnɪst
        turneth ˈtɜːnɪθ
        upbraideth ʌpˈbreɪdɪθ
        upholdest ʌpˈhəʊldɪst
        upholdeth ʌpˈhəʊldɪθ
        uttereth ˈʌtərɪθ
        vanisheth ˈvænɪʃɪθ
        vaunteth ˈvɔːntɪθ
        visitest ˈvɪzɪtɪst
        visiteth ˈvɪzɪtɪθ
        vowedst ˈvaʊɪdst
        vowest ˈvaʊɪst
        voweth ˈvaʊɪθ
        waiteth ˈweɪtɪθ
        wakeneth ˈweɪkənɪθ
        waketh ˈweɪkɪθ
        walkedst ˈwɔːkɪdst
        walkest ˈwɔːkɪst
        walketh ˈwɔːkɪθ
        warmeth ˈwɔːmɪθ
        warreth ˈwɔːrɪθ
        wasteth ˈweɪstɪθ
        watcheth ˈwɒtʃɪθ
        wateredst ˈwɔːtərɪdst
        waterest ˈwɔːtərɪst
        watereth ˈwɔːtərɪθ
        wavereth ˈweɪvərɪθ
        waxeth ˈwæksɪθ
        weakeneth ˈwiːkənɪθ
        weavest ˈwiːvɪst
        weepest ˈwiːpɪst
        weepeth ˈwiːpɪθ
        weigheth ˈweɪɪθ
        wentest ˈwɛntɪst
        whirleth ˈwɜːlɪθ
        willeth ˈwɪlɪθ
        winketh ˈwɪŋkɪθ
        winneth ˈwɪnɪθ
        winnoweth ˈwɪnəʊɪθ
        wipeth ˈwaɪpɪθ
        withdrawest wɪðˈdrɔːɪst
        withdraweth wɪðˈdrɔːɪθ
        withereth ˈwɪðərɪθ
        withheldest wɪðˈhɛldɪst
        witnesseth ˈwɪtnəsɪθ
        worketh ˈwɜːkɪθ
        wotteth ˈwɒtɪθ
        wouldest ˈwʊdɪst
        woundedst ˈwuːndɪdst
        wrongeth ˈrɒŋɪθ
        wroughtest ˈrɔːtɪst
        yieldeth ˈjiːldɪθ
        """
        for row in rows.split(separator: "\n") {
            let fields = row.split(separator: " ")
            guard fields.count == 2 else { continue }
            let word = String(fields[0])
            result[word] = tables.ipa[word] ?? String(fields[1])
        }
        return result
    }()

    static func narrationText(_ source: String) -> String {
        tokenise(spoken(source)).map { token -> String in
            guard token.word else { return token.text }
            let key = token.text.lowercased()
            // Retain single-word spelling fixes such as shew -> show.
            guard inflectionIPA[key] == nil, let plain = tables.plain?[key], !plain.contains("-"),
                  !senseWords.contains(key), !narrationNames.contains(key),
                  !plain.contains(" ") else { return token.text }
            return matchCase(of: token.text, plain)
        }.joined()
    }
    #endif

    /// Annotate the exact prepared string without changing its UTF-16 offsets.
    /// Match complete tokens, including possessives, rather than pieces of names.
    static func pinPrepared(_ text: String) -> NSAttributedString {
        let attributed = NSMutableAttributedString(string: text)
        let ns = text as NSString
        guard let regex = try? NSRegularExpression(pattern: "[A-Za-z]+(?:[-'][A-Za-z]+)*(?:(?<=[sS])'(?=\\W|$))?") else { return attributed }
        for match in regex.matches(in: text, range: NSRange(location: 0, length: ns.length)) {
            let word = ns.substring(with: match.range).lowercased()
            // Listener-reported syllable gaps: retain natural system pronunciation.
            if ["waters", "beginning", "without"].contains(word) { continue }
            #if os(watchOS) || os(tvOS)
            // Attach one phoneme range to the original word, preserving cue offsets.
            let psalmArticle = word == "a" && ns.substring(from: NSMaxRange(match.range))
                .range(of: #"^\s+psalm\b"#, options: [.regularExpression, .caseInsensitive]) != nil
            // Preserve the complete kindness syllable and plural ending.
            let compoundIPA: [String: String] = [
                "doer": "ˈduːə",
                "doers": "ˈduːəz",
                "many": "ˈmɛni",
                "lovingkindness": "ˌlʌvɪŋˈkaɪndnəs",
                "lovingkindnesses": "ˌlʌvɪŋˈkaɪndnəsɪz"
            ]
            let selectedIPA: String? = psalmArticle ? "ə" : (compoundIPA[word] ?? inflectionIPA[word])
            if let ipa = selectedIPA {
                attributed.addAttribute(NSAttributedString.Key(rawValue: AVSpeechSynthesisIPANotationAttribute),
                                        value: ipa, range: match.range)
                continue
            }
            // Keep AVSpeech's sentence rhythm for ordinary words. Preserve
            // contextual replacements and only pin names with matching case.
            let baseName = word.hasSuffix("'s") ? String(word.dropLast(2)) :
                (word.hasSuffix("'") ? String(word.dropLast()) : word)
            guard ns.substring(with: match.range).first?.isUppercase == true,
                  narrationNames.contains(baseName.replacingOccurrences(of: "-", with: "")) else { continue }
            #endif
            var reading = tables.ipa[word] ?? tables.ipa[word.replacingOccurrences(of: "-", with: "")]
            if reading == nil, word.hasSuffix("'s"), let base = tables.ipa[String(word.dropLast(2))] {
                let ending = ["s", "z", "ʃ", "ʒ", "tʃ", "dʒ"].contains(where: { base.hasSuffix($0) }) ? "ɪz" :
                    (["p", "t", "k", "f", "θ"].contains(where: { base.hasSuffix($0) }) ? "s" : "z")
                reading = base + ending
            } else if reading == nil, word.hasSuffix("s'") {
                reading = tables.ipa[String(word.dropLast())]
            }
            if let reading {
                attributed.addAttribute(NSAttributedString.Key(rawValue: AVSpeechSynthesisIPANotationAttribute),
                                        value: reading, range: match.range)
            }
        }
        return attributed
    }

    // MARK: - Helpers

    private static func tokenise(_ text: String) -> [(text: String, word: Bool)] {
        var out: [(text: String, word: Bool)] = []
        var current = ""
        var currentIsWord: Bool?
        let characters = Array(text)
        for (index, character) in characters.enumerated() {
            let internalHyphen = character == "-" && index > 0 && index + 1 < characters.count
                && characters[index - 1].isLetter && characters[index + 1].isLetter
            let isWord = character.isLetter || character == "'" || internalHyphen
            if currentIsWord == nil || isWord == currentIsWord {
                current.append(character)
                currentIsWord = isWord
            } else {
                out.append((current, currentIsWord ?? false))
                current = String(character)
                currentIsWord = isWord
            }
        }
        if !current.isEmpty { out.append((current, currentIsWord ?? false)) }
        return out
    }

    /// The respelling is returned in the case of the printed word, so a word
    /// that opens a sentence stays a capital and is never spelled out.
    private static func matchCase(of original: String, _ replacement: String) -> String {
        guard let first = original.first, first.isUppercase else { return replacement }
        return replacement.prefix(1).uppercased() + replacement.dropFirst()
    }

    /// Which sense the verse settles, from the words either side.
    private static func say(_ word: String, _ prev: String, _ next: String, _ next2: String, _ before: String, _ after: String) -> String {
        func preceding(_ pattern: String) -> Bool { before.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil }
        func following(_ pattern: String) -> Bool { after.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil }
        switch word {
        // read: present "reed", past "red"
        case "read":
            let presentPatterns = [
                #"\b(?:shall|shalt|will|wilt|would|wouldst|may|mayest|might|must|can|canst|could|couldest|should|shouldst|to|let|do|doth|dost|did|didst)\s+(?:not\s+)?$"#,
                #"\b(?:heard him|when ye|what ye|ye likewise|did\s+ye\s+never)\s*$"#,
                #"\b(?:go thou|sit down now),\s*and\s*$"#,
                #"\bseek ye out\b[^.!?]*\band\s*$"#,
            ]
            if presentPatterns.contains(where: { before.range(of: $0, options: [.regularExpression, .caseInsensitive]) != nil }) { return "reed" }
            if next == "this", before.range(of: #"\bsaying,\s*$"#, options: [.regularExpression, .caseInsensitive]) != nil { return "reed" }
            return "red"
        case "readeth", "readest", "reading":
            return "reed" + String(word.dropFirst(4))
        // live: the verb is liv, the adjective in "a live coal" is lyve
        case "live":
            // "live coal" and "live ox" are adjectives (long i); the verb
            // "live in the land" has the short vowel.
            return ["coal", "coals", "ox", "goat"].contains(next) ? "lyve" : "liv"
        // lead: the metal is led, the verb is leed
        case "lead":
            if next == "captive" { return "leed" }
            if preceding(#"\b(?:gold|silver|brass|iron|tin|pen|weight|talent)\b[^.!?;:]{0,90}$"#) { return "led" }
            if prev == "the" || preceding(#"\biron pen and\s*$"#) { return "led" }
            if ["as", "like", "of", "with", "than", "from", "upon"].contains(prev) { return "led" }
            if ["and", "or"].contains(prev),
               !["the", "a", "an", "his", "her", "their", "thy", "my", "your", "our", "them", "me", "thee", "you", "him", "it", "us", "forth", "away", "up", "out", "into", "unto", "to", "through", "in", "about"].contains(next) { return "led" }
            return "leed"
        case "leadeth", "leadest", "leading", "leads":
            return "leed" + String(word.dropFirst(4))
        // Bow: same source-context rules as the shared TypeScript path.
        case "bow":
            if preceding(#"\b(?:bent|bendeth|draw)\s+(?:their|his|the)\s*$"#) || prev == "by" { return "boh" }
            if following(#"^\s+and\s+(?:arrows|spear|shield)\b"#) { return "boh" }
            if ["bent", "battle", "deceitful"].contains(prev) { return "boh" }
            if ["down", "yourselves", "yourself", "thyself", "himself", "themselves", "unto", "to", "before"].contains(next) { return "bough" }
            if next == "the", ["knee", "knees"].contains(next2) { return "bough" }
            if ["my", "his", "her", "their", "thy", "our", "your", "the", "a", "this", "that", "with", "whose"].contains(prev) { return "boh" }
            return "bough"
        case "bows": return "bohz"
        case "bowed": return "boughd"
        case "boweth", "bowing": return "bough" + String(word.dropFirst(3))
        // sow: scattering seed is soh, the pig is sau
        case "sow":
            return prev == "the" && next == "that" ? "sau" : "soh"
        case "sowed": return "sohd"
        case "soweth", "sowest": return "soh" + String(word.dropFirst(3))
        // tear: weeping is teer, rending is tair
        case "tear":
            return "tair"
        case "tears":
            return "teerz"
        // The noun and verb of use have different final consonants.
        case "use":
            return ["the", "a", "an", "any", "no", "other", "unclean", "natural", "master's", "necessary", "every", "of", "its", "their", "his", "her", "thy", "my", "our", "your"].contains(prev) ? "yoos" : "yooz"
        case "uses": return "yoos-es"
        // Match the shared contextual speech rules before applying native IPA.
        case "present":
            if ["thyself", "yourselves", "yourself", "himself", "herself", "themselves", "them", "him", "her", "thee", "me", "you", "us", "it"].contains(next) { return "pre-sent" }
            if next == "the", ["man", "beast"].contains(next2) { return "pre-sent" }
            if ["their", "your", "our"].contains(next), ["supplication", "supplications", "bodies"].contains(next2) { return "pre-sent" }
            if next == "every", next2 == "man" { return "pre-sent" }
            return word
        case "record":
            return ["to", "i"].contains(prev) ? "re-cord" : word
        case "rebel":
            return "re-bel"
        case "increase":
            if preceding(#"\busury\b"#) { return word }
            if prev == "that", next == "vanity" { return "in-crease" }
            if ["the", "a", "an", "her", "his", "its", "their", "thy", "my", "our", "your", "thine", "mine", "of", "much", "any", "no", "all", "such", "this", "that", "every", "great", "for", "with"].contains(prev) { return word }
            if ["shall", "shalt", "will", "would", "may", "might", "must", "should", "didst", "not", "greatly", "riches", "field", "they", "righteous", "goods", "that", "ye", "and", "to"].contains(prev) { return "in-crease" }
            if ["thine", "our"].contains(next), ["army", "faith"].contains(next2) { return "in-crease" }
            return word
        case "perfect":
            if ["will", "shall", "would", "may", "might", "to", "and", "doth", "did"].contains(prev),
               ["that", "it", "them", "him", "thee", "me", "us", "his", "her", "thy", "my"].contains(next) { return "per-fect" }
            return word
        case "torment":
            return ["us", "me", "them", "him", "her", "thee", "you"].contains(next) ? "tor-ment" : word
        case "separate":
            if ["place", "places", "cities", "city"].contains(next) { return "sep-rat" }
            if prev == "undefiled" || preceding(#"\b(?:be|is|are|was|were|am|being)\s+(?:ye\s+)?$"#) { return "sep-rat" }
            return word
        case "close":
            return next == "up" && ["and", "to", "will", "shall", "then"].contains(prev) ? "cloze" : word
        case "excuse":
            return ["make", "made", "without"].contains(prev) ? "ex-kyoos" : word
        case "refuse":
            return preceding(#"\b(?:vile and|offscouring and)\s*$"#) || following(#"^\s+of the wheat\b"#) ? "reffyooss" : word
        case "object":
            return ["and", "to", "shall", "will", "may", "might", "can", "could", "would"].contains(prev) ? "ob-ject" : word

        // wound: an injury is woond, "wound about" is the past of wind
        case "wound":
            return following(#"^\s*(?:(?:it|him|them)\s+)?(?:about|round|roundabout|up|in\s+linen)\b"#) ? "wownd" : "woond"
        case "wounds": return "woondz"
        // -ed words the AV gives a syllable of their own
        case "blessed":
            if preceding(#"\b(?:have|hast|has|hath|had|having)\s+(?:(?:not|already|also|thus)\s+)?$"#) { return "blest" }
            if preceding(#"\b(?:a|an|the|most|thy|my|his|her|our|your)\s*$"#) { return "bless-ed" }
            if preceding(#"\b(?:be|am|is|are|art|was|were|being)\s*$"#) { return "bless-ed" }
            if following(#"^\s*(?:be|is|are|art|shall|shalt|of|above|for|in|with)\b"#) { return "bless-ed" }
            if preceding(#"\bcall(?:ed)?\s+(?:me|us|them|him|her|you|thee)\s*$"#) { return "bless-ed" }
            return "blest"
        case "blessedness": return "bless-ed-ness"
        case "learned":
            if preceding(#"\b(?:have|hast|has|hath|had|having)\s+(?:not\s+|never\s+)?$"#) { return "learnd" }
            if preceding(#"\b(?:am|is|are|art|was|were|being)\s+(?:not\s+)?$"#) { return "learn-ed" }
            if preceding(#"\b(?:a|an|the|most|very|more)\s*$"#) { return "learn-ed" }
            return following(#"^\s*(?:in|man|men)\b"#) ? "learn-ed" : "learnd"
        // Keep the spelling intact so the pinned NAY-kid supplies the sound.
        case "naked": return word
        case "cursed":
            if preceding(#"\b(?:have|hast|has|hath|had|having)\s+(?:not\s+)?$"#) { return "curst" }
            if following(#"^\s*(?:be|is|are|art|shall|shalt|thing|things|children|above|from)\b"#) { return "curs-ed" }
            if preceding(#"\b(?:a|an|the|be|am|is|are|art|was|were|being)\s*$"#) { return "curs-ed" }
            return "curst"
        case "aged":
            return "ay-jid"
        case "crooked": return "crook-ed"
        case "beloved": return "be-lov-ed"
        default: return word
        }
    }
}
