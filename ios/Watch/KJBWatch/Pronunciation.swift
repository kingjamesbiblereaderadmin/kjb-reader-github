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
        "learned", "naked", "cursed", "aged", "crooked", "beloved",
    ]

    private static let modal: Set<String> = ["shall", "shalt", "will", "wilt", "would", "may", "might", "must", "can", "could", "should", "to", "let", "do", "doth", "dost", "didst"]
    private static let pastMark: Set<String> = ["have", "hast", "has", "hath", "had", "having", "did", "never", "not", "ye", "we", "they", "he", "she", "it", "i", "thou", "and", "then", "when", "after", "afterward", "also", "which", "that", "who", "whosoever", "as", "so", "thus", "but", "if", "because", "wherefore", "for", "therefore"]
    private static let objectAfter: Set<String> = ["it", "in", "all", "before", "therein", "them", "out", "the", "unto", "from", "their", "his", "her", "this", "that", "of", "thereout", "thereof"]

    // The p10 table is large. Match whole lexical tokens and look them up,
    // instead of compiling a thousands-entry alternation on first play.
    private static let hyphenRegex: NSRegularExpression? = try? NSRegularExpression(pattern: "([A-Z][a-z]+)-(?=[a-z])")

    // Equivalent of the approved Azure SSML IPA, without editing p10 tables.
    private static let approvedRules: [(word: String, ipa: String, before: String, after: String)] = [
        ("excuse", "ɪkˈskjuːs", "\\b(?:make|without)\\s+$", ""),
        ("excuse", "ɪkˈskjuːz", "", "^\\s+ourselves\\b"),
        ("bason", "ˈbeɪsən", "", ""),
        ("basons", "ˈbeɪsənz", "", ""),
        ("aul", "ɔːl", "", ""),
        ("avengeth", "ə.ˈvendʒ.ɪθ", "", ""),
        ("affrighted", "əˈfraɪtɪd", "", ""),
        ("athirst", "ə.ˈθɜːst", "", ""),
        ("bullock", "ˈbʊlək", "", ""),
        ("bullocks", "ˈbʊləks", "", ""),
        ("associate", "əˈsəʊʃieɪt", "", ""),
        ("calf", "kɑːf", "", ""),
        ("calves", "kɑːvz", "", ""),
        ("calve", "kɑːv", "", ""),
        ("calved", "kɑːvd", "", ""),
        ("calveth", "ˈkɑːvɪθ", "", ""),
        ("live", "laɪv", "", "^\\s+(?:coal|ox|goat)\\b"),
        ("live", "lɪv", "", ""),
        ("lives", "laɪvz", "\\b(?:our|their|your|his|her)\\s+$", ""),
        ("life", "laɪf", "", ""),
        ("give", "ɡɪv", "", ""),
        ("present", "prɪˈzɛnt", "", "^\\s+(?:your bodies|thyself|yourselves|yourself|himself|herself|themselves)\\b"),
        ("present", "ˈprɛzənt", "\\b(?:a|the|all|his|her|their|thy|my|our|your)\\s+$", ""),
        ("present", "ˈprɛzənt", "", "^\\s+in spirit\\b"),
        ("use", "juːs", "\\b(?:the|a|an|any|no|other|unclean|natural|master's|necessary|every|of|its|their|his|her|thy|my|our|your)\\s+$", ""),
        ("use", "juːz", "", "^\\s+not vain\\b"),
        ("selah", "ˈsiːlə", "", ""),
        ("favour", "ˈfeɪvə", "", ""),
        ("favourest", "ˈfeɪvərɪst", "", ""),
        ("wound", "waʊnd", "", "^\\s*(?:(?:it|him|them)\\s+)?(?:about|round|roundabout|up|in\\s+linen)\\b"),
        ("wound", "wuːnd", "", ""),
        ("desert", "dɪˈzɜːt", "\\btheir\\s+$", ""),
        ("deserts", "dɪˈzɜːts", "\\btheir\\s+$", ""),
        ("deserts", "ˈdɛzəts", "", ""),
        ("desert", "ˈdɛzət", "", ""),
        ("tear", "tɛə", "", ""),
        ("tears", "tɪəz", "", ""),
        ("blessed", "blɛst", "\\b(?:have|hast|has|hath|had|having)\\s+(?:(?:not|already|also|thus)\\s+)?$", ""),
        ("blessed", "ˈblɛsɪd", "\\b(?:a|an|the|most|thy|my|his|her|our|your|be|am|is|are|art|was|were|being)\\s*$", ""),
        ("blessed", "ˈblɛsɪd", "", "^\\s*(?:be|is|are|art|shall|shalt|of|above|for|in|with|hope|and\\s+holy|to\\s+give)\\b"),
        ("blessed", "ˈblɛsɪd", "\\bcall(?:ed)?\\s+(?:me|us|them|him|her|you|thee)\\s*$", ""),
        ("blessed", "blɛst", "", ""),
        ("bow", "baʊ", "", "^\\s+(?:down|myself|yourselves|yourself|thyself|himself|themselves|thine ear|thy heavens|(?:my|the) knees?)\\b"),
        ("bow", "bəʊ", "", "^\\s+and\\s+(?:arrows|spear|shield|lance)\\b"),
        ("bow", "bəʊ", "\\b(?:bent|battle|deceitful|my|his|her|their|thy|our|your|the|a|this|that|with|whose|by|on)\\s+$", ""),
        ("bow", "baʊ", "", "^\\s+(?:unto|to|before)\\b"),
        ("bow", "baʊ", "", ""),
        ("bowed", "baʊd", "", ""),
        ("boweth", "ˈbaʊɪθ", "", ""),
        ("bowing", "ˈbəʊɪŋ", "", "^\\s+wall\\b"),
        ("bowing", "ˈbaʊɪŋ", "", ""),
        ("bows", "bəʊz", "", ""),
        ("chastisement", "tʃæˈstaɪzmənt", "", ""),
        ("brasen", "ˈbreɪzən", "", ""),
        ("brood", "bruːd", "", ""),
        ("budded", "ˈbʌdɪd", "", ""),
        ("chamois", "ˈʃæmwɑː", "", ""),
        ("chapiter", "ˈtʃæpɪtə", "", ""),
        ("chapiters", "ˈtʃæpɪtəz", "", ""),
        ("chaste", "tʃeɪst", "", ""),
        ("chasten", "ˈtʃeɪsən", "", ""),
        ("chastened", "ˈtʃeɪsənd", "", ""),
        ("chasteneth", "ˈtʃeɪsənɪθ", "", ""),
        ("chastening", "ˈtʃeɪsənɪŋ", "", ""),
        ("chastise", "tʃæˈstaɪz", "", ""),
        ("chastised", "tʃæˈstaɪzd", "", ""),
        ("chastiseth", "tʃæˈstaɪzɪθ", "", ""),
        ("scourge", "skɜːdʒ", "", ""),
        ("scourged", "skɜːdʒd", "", ""),
        ("scourges", "ˈskɜːdʒɪz", "", ""),
        ("scourging", "ˈskɜːdʒɪŋ", "", ""),
        ("scourgings", "ˈskɜːdʒɪŋz", "", ""),
        ("levites", "ˈliː.vaɪts", "", ""),
        ("tithe", "taɪð", "", ""),
        ("tithes", "taɪðz", "", ""),
        ("tithing", "taɪðɪŋ", "", ""),
        ("hath", "hæθ", "", ""),
        ("doest", "ˈduːəst", "", ""),
        ("dost", "dʌst", "", ""),
        ("didst", "dɪdst", "", ""),
        ("shalt", "ʃælt", "", ""),
        ("wilt", "wɪlt", "", ""),
        ("dinah", "ˈdaɪnə", "", ""),
        ("perizzites", "ˈpɜːɪzzaɪtɪs", "", ""),
        ("perizzite", "ˈpɜːɪzaɪt", "", ""),
        ("coney", "ˈkʌni", "", ""),
        ("conies", "ˈkʌniz", "", ""),
        ("timbrel", "ˈtɪmbrəl", "", ""),
        ("timbrels", "ˈtɪmbrəlz", "", ""),
        ("couch", "kaʊtʃ", "", ""),
        ("couched", "kaʊtʃt", "", ""),
        ("couches", "ˈkaʊtʃɪz", "", ""),
        ("crowneth", "ˈkraʊnɪθ", "", ""),
        ("ephah", "ˈiːfə", "", ""),
        ("marketh", "ˈmɑːkɪθ", "", ""),
        ("imputeth", "ɪmˈpjuːtɪθ", "", ""),
        ("bade", "beɪd", "", ""),
        ("doeth", "ˈduːɪθ", "", ""),
        ("cometh", "ˈkʌmɪθ", "", ""),
        ("tabret", "ˈtæbrɪt", "", ""),
        ("tabrets", "ˈtæbrɪts", "", ""),
        ("ceaseth", "ˈsiːsɪθ", "", ""),
        ("jubile", "ˈdʒuːbɪliː", "", ""),
        ("hallowed", "ˈhæləʊd", "", ""),
        ("ewe", "juː", "", ""),
        ("ewes", "juːz", "", ""),
        ("err", "ɜː", "", ""),
        ("erred", "ɜːd", "", ""),
        ("yea", "jeɪ", "", ""),
        ("eschew", "ɪsˈtʃuː", "", ""),
        ("eschewed", "ɪsˈtʃuːd", "", ""),
        ("escheweth", "ɪsˈtʃuːɪθ", "", ""),
        ("ensign", "ˈensən", "", ""),
        ("ensigns", "ˈensənz", "", ""),
        ("esteeming", "ɪˈstiːmɪŋ", "", ""),
        ("fleeth", "ˈfliːɪθ", "", ""),
        ("floweth", "ˈfləʊɪθ", "", ""),
        ("dealeth", "ˈdiːlɪθ", "", ""),
        ("ye", "jiː", "", ""),
        ("girded", "ˈɡɜːdɪd", "", ""),
        ("girdedst", "ˈɡɜːdɪdst", "", ""),
        ("girdeth", "ˈɡɜːdɪθ", "", ""),
        ("girding", "ˈɡɜːdɪŋ", "", ""),
        ("girdle", "ˈɡɜːdəl", "", ""),
        ("girdles", "ˈɡɜːdəlz", "", ""),
        ("putteth", "ˈpʊtɪθ", "", ""),
        ("ephod", "ˈiːfɒd", "", ""),
        ("gird", "ɡɜːd", "", ""),
        ("arches", "ˈɑːtʃɪz", "", ""),
        ("asp", "æsp", "", ""),
        ("asps", "æsps", "", ""),
        ("poureth", "ˈpɔːrɪθ", "", ""),
        ("brickkiln", "ˈbrɪkˌkɪln", "", ""),
        ("buffet", "ˈbʌfɪt", "", ""),
        ("buffeted", "ˈbʌfɪtɪd", "", ""),
        ("prophecy", "ˈpɹɒfɪsi", "", ""),
        ("prophecies", "ˈpɹɒfɪsiz", "", ""),
        ("prophesy", "ˈpɹɒfɪsaɪ", "", ""),
        ("prophesied", "ˈpɹɒfɪsaɪd", "", ""),
        ("prophesieth", "ˈpɹɒfɪsaɪɪθ", "", ""),
        ("prophesying", "ˈpɹɒfɪsaɪɪŋ", "", ""),
        ("prophesyings", "ˈpɹɒfɪsaɪɪŋz", "", ""),
        ("i", "aɪ", "", "^\\s+John(?:,\\s+who|\\s+saw)\\b"),
    ]
    private static let approvedWords = Set(approvedRules.map { $0.word } + ["charge", "chargeable", "charged", "chargedst", "charger", "chargers", "charges", "chargest", "charging", "chariot", "chariots", "charitably", "charity", "charmed", "charmer", "charmers", "charming", "chase", "chased", "chaseth", "chasing", "chastenest", "chatter", "check", "checker", "cheek", "cheeks", "cheer", "cheereth", "cheerful", "cheerfully", "cheerfulness", "cheese", "cheeses", "chafed", "chaff", "chain", "chains", "chalcedony", "chalkstones", "challengeth", "chamber", "chambering", "chamberlain", "chamberlains", "chambers", "chameleon", "champaign", "champion", "chance", "chancellor", "chanceth", "change", "changeable", "changed", "changers", "changes", "changest", "changeth", "changing", "channel", "channels", "chant", "chapel", "chapmen", "chapt", "caught", "caul", "cauls", "cause", "caused", "causeless", "causes", "causest", "causeth", "causeway", "causing", "cave", "cave's", "caves", "cease", "ceased", "ceasing", "cedar", "cedars", "celebrate", "celestial", "cellars", "censer", "censers", "centurion", "centurion's", "centurions", "ceremonies", "certain", "certainly", "certainty", "certified", "certify", "carnally", "carpenter", "carpenter's", "carpenters", "carriage", "carriages", "carried", "carriest", "carrieth", "carry", "carrying", "cart", "carved", "carving", "carvings", "cattle", "case", "casement", "cases", "cassia", "cast", "castaway", "castedst", "castest", "casteth", "casting", "castle", "castles", "catch", "catcheth", "caterpiller", "caterpillers", "candle", "candles", "candlestick", "candlesticks", "cane", "canker", "cankered", "cankerworm", "cannot", "canst", "captain", "captains", "captive", "captives", "captivity", "carbuncle", "carbuncles", "carcase", "care", "cared", "careful", "carefully", "carefulness", "careless", "carelessly", "cares", "carest", "caring", "carnal", "cab", "cabins", "cage", "cake", "cakes", "calamities", "calamity", "calamus", "caldron", "caldrons", "calkers", "call", "called", "calledst", "callest", "calling", "calm", "came", "camel", "camels", "camest", "camp", "camped", "camphire", "camps", "bush", "bushel", "bushes", "bushy", "busied", "business", "busy", "busybodies", "busybody", "butler", "butlers", "butlership", "butter", "buttocks", "buy", "buyer", "buyest", "buyeth", "byways", "byword", "breathing", "brimstone", "broided", "bruit", "bulrush", "bulrushes", "bulwarks", "bunch", "bunches", "bundle", "bundles", "burden", "burdened", "burdens", "burdensome", "burial", "buried", "buriers", "burn", "burned", "burneth", "burning", "burnings", "burnished", "burnt", "burst", "bursting", "bury", "burying", "buryingplace", "bereaveth", "besiege", "besieged", "betroth", "betrothed", "bind", "bindeth", "binding", "bit", "bite", "biteth", "bitten", "blesseth", "bolled", "bondservice", "booth", "booths", "bowmen", "brake", "brakest", "breath", "breathe", "breathed", "breatheth", "bear", "beard", "beards", "bearers", "bearest", "beareth", "bearing", "bears", "befall", "befallen", "befalleth", "befell", "behemoth", "behoved", "belong", "belonged", "belongest", "belongeth", "belonging", "beloved", "bereave", "bereaved", "backslidings", "bald", "baldness", "banquet", "banqueting", "banquetings", "baptism", "baptisms", "baptize", "baptized", "baptizest", "baptizeth", "baptizing", "bare", "barefoot", "barest", "barn", "barnfloor", "barns", "bason", "basons", "bdellium", "aul", "axes", "affect", "affected", "affecteth", "affectionately", "affectioned", "anointedst", "apothecaries", "apothecary", "assured", "assuredly", "asswage", "asswaged", "attentively", "avengeth", "avoiding", "avouched", "awakest", "awaking", "abba", "almighty", "anathema", "hungred", "alpha", "omega", "corban", "fare", "scourgeth", "abode", "abodest", "accord", "according", "accordingly", "affection", "affections", "alleluia", "amen", "amend", "amends", "ancient", "ancients", "anoint", "anointed", "anointest", "anointing", "attentive", "avenge", "avenged", "avenger", "avoid", "avoided", "await", "awake", "awaked", "awaketh", "awoke", "axe", "bull", "bulls", "bullock", "bullocks", "sabaoth", "gomorrah", "gomorrha", "esteem", "esteemed", "estimation", "esteemeth", "bestead", "blaspheme", "blasphemed", "blasphemer", "blasphemers", "blasphemest", "blasphemeth", "blasphemies", "blaspheming", "blasphemous", "blasphemously", "blasphemy", "blessedness", "bough", "boughs", "hast", "athirst", "wast", "aged", "a", "absent", "abuse", "advocate", "calleth", "careth", "carcases", "ceaseth", "breeches", "levi", "leviticus", "hadst", "doth", "clave", "cleave", "cleaveth", "cloven", "hoof", "hoofs", "cometh", "comest", "contemn", "contemned", "contemneth", "contrite", "cornet", "cornets", "cote", "cotes", "sheepcotes", "counsellor", "counsellors", "countenance", "countenances", "covet", "coveted", "covetous", "covetousness", "covert", "craved", "craveth", "creep", "crept", "crowned", "crowns", "mercies", "crucify", "crucified", "cumbered", "cumbereth", "cumbrance", "curse", "cursed", "curseth", "cursing", "cut", "cutteth", "cutting", "dainty", "dainties", "damned", "damnation", "damnable", "dare", "durst", "dearth", "deceit", "deceive", "deceiveth", "deceivers", "deceived", "decree", "decrees", "defile", "defileth", "defiled", "defraud", "defrauded", "delight", "delighteth", "delivereth", "delivered", "deliverer", "deliverance", "corban", "deny", "denied", "denying", "depart", "departed", "departeth", "departing", "departure", "despise", "despised", "despiseth", "despising", "desolate", "desolation", "devour", "devoured", "devoureth", "diligent", "diligently", "diligence", "discern", "discerner", "discerning", "discomfited", "disdained", "disease", "diseased", "diseases", "disfigure", "disgrace", "dish", "dishes", "dishonest", "dishonesty", "dishonour", "dishonoureth", "disobedience", "disobedient", "disobeyed", "dispersed", "dispersion", "displeased", "displeasure", "dispose", "disposed", "dispute", "disputing", "disputings", "disquieted", "disquietness", "dissension", "dissensions", "dissimulation", "dissolve", "dissolved", "distaff", "distance", "distil", "distinct", "distress", "distressed", "distresses", "distribute", "distributing", "distribution", "diversities", "divide", "divided", "divideth", "dividing", "divination", "divinations", "divine", "diviners", "division", "divisions", "divorce", "divorced", "doctrine", "doctrines", "doers", "dogs", "dominion", "dominions", "door", "doors", "doorposts", "double", "doubled", "doubt", "doubted", "doubtful", "doubting", "doubtless", "doves", "down", "downward", "dowry", "drag", "dragon", "dragons", "dram", "drams", "drank", "draw", "drawers", "draweth", "drawing", "drawn", "dread", "dreadful", "dream", "dreamed", "dreamer", "dreamers", "dreameth", "dreams", "dregs", "dress", "dressed", "drew", "drink", "divers", "diverse", "dove", "earthen", "drinkers", "drinketh", "drinking", "drive", "driven", "driveth", "drop", "dropped", "dropping", "drops", "drought", "drove", "drowned", "drunk", "drunkard", "drunkards", "drunken", "drunkenness", "dry", "duke", "dukes", "dull", "dumb", "dung", "dungeon", "dust", "duty", "dwell", "dwellers", "dwellest", "dwelleth", "dwelling", "dwellings", "dwelt", "eagle", "eagles", "ear", "early", "earnestly", "ears", "earth", "earthly", "earthquake", "earthquakes", "ease", "eased", "east", "eastward", "easy", "eat", "eaten", "eater", "eateth", "eating", "edge", "edification", "edified", "edifieth", "edify", "edifying", "effect", "effectual", "effectually", "effeminate", "egg", "eggs", "eight", "eighteen", "eighteenth", "eighth", "eighty", "elder", "elders", "eldest", "election", "eleven", "eleventh", "elm", "eloquence", "eloquent", "embalm", "embalmed", "embrace", "embraced", "embracing", "emerald", "emeralds", "empty", "emptied", "encamp", "encamped", "encamping", "enchantments", "enchanters", "end", "earnest", "either", "elect", "eared", "even", "exact", "exacted", "exaction", "endeavour", "endeavoured", "endeavouring", "ended", "ending", "endless", "endure", "endured", "endureth", "enduring", "enemies", "enemy", "enmity", "enlarge", "enlarged", "enlargement", "enlighten", "enlightened", "enough", "enquire", "enquired", "enquiry", "enrich", "enriched", "ensample", "ensamples", "entangle", "entangled", "enter", "entered", "entereth", "entering", "entertain", "entertained", "entice", "enticed", "enticing", "entire", "entreat", "entreated", "entreaties", "envy", "envying", "envyings", "epistle", "epistles", "equal", "equality", "equally", "equity", "erect", "error", "errors", "escape", "escaped", "especially", "espied", "espousals", "espoused", "established", "establisheth", "establish", "establishment", "estate", "esteem", "esteemed", "estimation", "eternal", "eternity", "eunuch", "eunuchs", "evening", "eventide", "ever", "everlasting", "every", "everywhere", "evidence", "evident", "evidently", "evil", "evildoers", "evils", "exalt", "exalted", "exaltedst", "exaltest", "exalteth", "exalting", "exhort", "exhortation", "exhorteth", "exhorting", "expedient", "fail", "failed", "faileth", "failing", "examination", "examine", "examined", "example", "examples", "exceed", "exceeded", "exceedeth", "exceeding", "exceedingly", "excel", "excellency", "excellent", "except", "excepted", "excess", "exchange", "exchangers", "excommunicate", "excused", "executed", "executing", "execution", "executioner", "exercise", "exercised", "exile", "exodus", "expectation", "expecting", "expel", "expelled", "expense", "experience", "experiment", "expired", "exploit", "exploits", "expound", "expounded", "expressly", "extending", "extol", "extolled", "extortion", "extortioner", "extortioners", "eye", "eyes", "eyebrows", "eyelids", "eyesalve", "fable", "fables", "face", "faces", "fade", "fadeth", "faint", "fainted", "fainteth", "fainthearted", "faintness", "fair", "fairer", "fairest", "fairness", "faith", "faithful", "faithfully", "faithfulness", "faithless", "fall", "fallen", "fallest", "falleth", "falling", "false", "falsehood", "falsely", "fame", "execute", "express", "fain", "fallow", "fare", "familiars", "scourgeth", "doeth", "hast", "cometh", "taketh", "maketh", "fast", "fell", "fat", "fats", "finer", "fillet", "fillets", "filleted", "fleshly", "sitteth", "folding", "fool", "foldeth", "follow", "followed", "followeth", "followers", "following", "folly", "foolish", "foolishly", "foolishness", "heaviness", "folded", "foot", "footmen", "footstool", "forasmuch", "forbear", "forbeareth", "forbad", "forbid", "forbidding", "force", "forced", "forefathers", "forehead", "foreheads", "foreign", "foreigner", "foreigners", "foreknow", "foreknew", "foreknowledge", "foreordained", "forerunner", "foresaw", "foreseeth", "foreseeing", "ye", "forget", "forgetful", "forgetfulness", "forgetteth", "forgive", "forgiven", "forgiveness", "forgiveth", "forgiving", "forgat", "forsaketh", "arches", "bestir", "abideth", "acceptation", "awl", "hateth", "abase", "abased", "abasing", "abated", "abhor", "abhorred", "abhorrest", "abhorreth", "abhorring", "abide", "abiding", "ability", "abjects", "able", "aboard", "abolish", "abolished", "abominable", "abominably", "abomination", "abominations", "abound", "abounded", "aboundeth", "abounding", "about", "above", "abroad", "absence", "abstain", "abstinence", "abundance", "abundant", "abundantly", "abused", "abusers", "abusing", "accept", "acceptable", "acceptably", "acceptance", "accepted", "acceptest", "accepteth", "accepting", "access", "accompanied", "accompany", "accompanying", "accomplish", "accomplished", "accomplishing", "accomplishment", "account", "accounted", "accounting", "accounts", "accursed", "accusation", "accuse", "accused", "accuser", "accusers", "accuseth", "accusing", "accustomed", "acknowledge", "acknowledged", "acknowledgement", "acknowledgeth", "acknowledging", "acquaint", "acquaintance", "acquainted", "acquainting", "acquit", "acre", "acres", "act", "actions", "activity", "acts", "adamant", "add", "added", "adder", "adders", "addeth", "addicted", "addition", "additions", "adjure", "adjured", "administered", "administration", "administrations", "admiration", "admired", "admonish", "admonished", "admonishing", "admonition", "ado", "adoption", "adorn", "adorned", "adorneth", "adorning", "adulterer", "adulterers", "adulteress", "adulteresses", "adulteries", "adulterous", "adultery", "advanced", "advantage", "advantaged", "advantageth", "adventure", "adventured", "adversaries", "adversary", "adversities", "adversity", "advertise", "advice", "advise", "advised", "advisement", "afar", "affairs", "affinity", "affirm", "affirmed", "afflict", "afflicted", "afflictest", "affliction", "afflictions", "affording", "affright", "affrighted", "afoot", "afore", "aforehand", "aforetime", "afraid", "afresh", "after", "afternoon", "afterward", "afterwards", "again", "against", "agate", "agates", "age", "ages", "ago", "agone", "agony", "agree", "agreed", "agreement", "agreeth", "aground", "ague", "ah", "aha", "aided", "ailed", "aileth", "air", "alabaster", "alarm", "alas", "albeit", "algum", "alien", "alienate", "alienated", "aliens", "alike", "alive", "all", "alleging", "allegory", "allied", "allow", "allowance", "allowed", "alloweth", "allure", "almond", "almonds", "almost", "alms", "almsdeeds", "almug", "aloes", "alone", "along", "aloof", "aloud", "already", "also", "altar", "altars", "alter", "altered", "altereth", "although", "altogether", "alway", "always", "am", "amazed", "amazement", "ambassador", "ambassadors", "ambassage", "amber", "ambush", "ambushes", "ambushment", "ambushments", "amerce", "amethyst", "amiable", "amiss", "among", "amongst", "amounting", "an", "ancestors", "anchor", "anchors", "ancle", "ancles", "and", "angel", "angels", "anger", "angered", "angle", "angry", "anguish", "anon", "another", "answer", "answerable", "answered", "answeredst", "answerest", "answereth", "answering", "answers", "ant", "antiquity", "ants", "anvil", "any", "apace", "apart", "apes", "apiece", "apostle", "apostles", "apostleship", "apparel", "apparelled", "apparently", "appeal", "appealed", "appear", "appearance", "appearances", "appeared", "appeareth", "appearing", "appease", "appeased", "appeaseth", "appetite", "apple", "apples", "applied", "apply", "appoint", "appointed", "appointeth", "appointment", "apprehend", "apprehended", "approach", "approached", "approacheth", "approaching", "approve", "approved", "approvest", "approveth", "approving", "aprons", "archangel", "archer", "archers", "are", "arguing", "arguments", "aright", "arise", "ariseth", "arising", "ark", "arm", "armed", "armholes", "armies", "armour", "armourbearer", "armoury", "arms", "army", "arose", "array", "arrayed", "arrived", "arrogancy", "arrow", "arrows", "art", "artillery", "arts", "as", "ascend", "ascended", "ascendeth", "ascending", "ascent", "ascribe", "ascribed", "ash", "ashamed", "ashes", "aside", "ask", "asked", "askest", "asketh", "asking", "asleep", "assault", "assaulted", "assay", "assayed", "assaying", "assemble", "assembled", "assemblies", "assembling", "assembly", "assent", "assented", "assigned", "assist", "astonied", "astonished", "astonishment", "astray", "astrologer", "astrologers", "asunder", "at", "ate", "atonement", "atonements", "attain", "attained", "attend", "attendance", "attended", "attending", "attire", "attired", "audience", "austere", "author", "authorities", "authority", "availeth", "averse", "aware", "away", "awe", "axletrees", "babbler", "babbling", "babblings", "babe", "babes", "back", "backbiters", "backbiteth", "backbiting", "backbitings", "backbone", "backs", "backside", "backslider", "backsliding", "backward", "bad", "badest", "badgers", "badness", "bag", "bags", "bake", "baked", "bakemeats", "baken", "baker", "bakers", "baketh", "balance", "balances", "balancings", "ball", "balm", "band", "banded", "bands", "banished", "banishment", "bank", "banks", "banner", "banners", "bar", "barbarian", "barbarians", "barbarous", "barbed", "barber", "bark", "barked", "barley", "barrel", "barrels", "barren", "barrenness", "bars", "base", "baser", "bases", "basest", "basket", "baskets", "bastard", "bastards", "bat", "bath", "bathe", "bathed", "baths", "bats", "battered", "battering", "battle", "battlement", "battlements", "battles", "bay", "be", "beacon", "beam", "beams", "beans", "beast", "beasts", "beat", "beaten", "beatest", "beateth", "beating", "beauties", "beautiful", "beautify", "beauty", "became", "becamest", "because", "beckoned", "beckoning", "become", "becometh", "bed", "bedchamber", "beds", "bedstead", "bee", "been", "bees", "beetle", "beeves", "before", "beforehand", "beforetime", "beg", "began", "begat", "beget", "begettest", "begetteth", "beggar", "beggarly", "begged", "begging", "begin", "beginnest", "beginning", "beginnings", "begotten", "beguile", "beguiled", "beguiling", "begun", "behalf", "behave", "behaved", "behaveth", "behaviour", "beheaded", "beheld", "behind", "behold", "beholdest", "beholdeth", "beholding", "being", "bekah", "belch", "belied", "belief", "believe", "believed", "believers", "believest", "believeth", "believing", "bell", "bellies", "bellow", "bellows", "bells", "belly", "bemoan", "bemoaned", "bemoaning", "benches", "bend", "bendeth", "bending", "beneath", "benefactors", "benefit", "benefits", "benevolence", "bent", "berries", "beryl", "beseech", "beseeching", "beset", "beside", "besides", "besom", "besought", "best", "bestow", "bestowed", "bethink", "betimes", "betray", "betrayed", "betrayers", "betrayest", "betrayeth", "better", "bettered", "between", "betwixt", "bewail", "bewailed", "bewaileth", "beware", "bewitched", "bewray", "bewrayeth", "beyond", "bid", "bidden", "biddeth", "bidding", "bier", "bill", "billows", "bird", "birds", "birth", "birthday", "birthright", "bishop", "bishoprick", "bishops", "bits", "bitter", "bitterly", "bittern", "bitterness", "black", "blacker", "blackish", "blackness", "blade", "blains", "blame", "blamed", "blameless", "blast", "blasted", "blasting", "blaze", "bleating", "bleatings", "blemish", "blemishes", "bless", "blessest", "blessing", "blessings", "blew", "blind", "blinded", "blindeth", "blindfolded", "blindness", "blood", "bloodguiltiness", "bloodthirsty", "bloody", "bloomed", "blossom", "blossomed", "blossoms", "blot", "blotted", "blotteth", "blotting", "blow", "bloweth", "blowing", "blown", "blue", "blueness", "blunt", "blush", "boar", "board", "boards", "boast", "boasted", "boasters", "boastest", "boasteth", "boasting", "boastings", "boat", "boats", "bodies", "bodily", "body", "boil", "boiled", "boiling", "boils", "boisterous", "bold", "boldly", "boldness", "bolster", "bolt", "bolted", "bond", "bondage", "bondmaid", "bondmaids", "bondman", "bondmen", "bonds", "bondservant", "bondwoman", "bondwomen", "bone", "bones", "bonnets", "book", "books", "booties", "booty", "border", "borders", "bore", "bored", "born", "borne", "borrow", "borrowed", "borrower", "borroweth", "bosom", "bosses", "botch", "both", "bottle", "bottles", "bottom", "bottomless", "bottoms", "bought", "bound", "bounds", "bountiful", "bountifully", "bountifulness", "bounty", "bowels", "bowl", "bowls", "bowshot", "box", "boy", "boys", "bracelet", "bracelets", "bramble", "brambles", "branch", "branches", "brand", "brandish", "brands", "brass", "bravery", "brawler", "brawlers", "brawling", "bray", "brayed", "breach", "breaches", "bread", "breadth", "break", "breaker", "breakest", "breaketh", "breaking", "breakings", "breast", "breastplate", "breastplates", "breasts", "bred", "breed", "breeding", "brethren", "bribe", "bribery", "bribes", "brick", "bricks", "bride", "bridechamber", "bridegroom", "bridle", "bridles", "bridleth", "briefly", "brier", "briers", "brigandine", "brigandines", "bright", "brightness", "brim", "bring", "bringers", "bringest", "bringeth", "bringing", "brink", "broad", "broader", "broidered", "broiled", "broken", "brokenfooted", "brokenhanded", "brokenhearted", "brook", "brooks", "broth", "brother", "brotherhood", "brotherly", "brothers", "brought", "broughtest", "brow", "brown", "bruise", "bruised", "bruises", "bruising", "brute", "brutish", "bucket", "buckets", "buckler", "bucklers", "bud", "buds", "build", "builded", "buildedst", "builder", "builders", "buildest", "buildeth", "building", "buildings", "built", "anise", "appertain", "appertained", "appertaineth", "apt", "artificer", "artificers", "ass", "asses", "asp", "asps", "antichrist", "antichrists", "assurance", "assure", "attent", "aunt", "augment", "avenging", "athirst"])
    private static func approvedIPA(_ word: String, _ before: String, _ after: String) -> String? {
        approvedRules.first { rule in
            rule.word == word && (rule.before.isEmpty || before.range(of: rule.before, options: [.regularExpression, .caseInsensitive]) != nil)
                && (rule.after.isEmpty || after.range(of: rule.after, options: [.regularExpression, .caseInsensitive]) != nil)
        }?.ipa
    }

    // Original calve-family readings approved in the British voice review.
    private static let originalCalveWords: Set<String> = ["calf", "calves", "calve", "calved", "calveth"]
    private static func isOriginalCalveWord(_ word: String) -> Bool {
        let lower = word.lowercased()
        if originalCalveWords.contains(lower) { return true }
        if lower.hasSuffix("'s") { return originalCalveWords.contains(String(lower.dropLast(2))) }
        if lower.hasSuffix("s'") { return originalCalveWords.contains(String(lower.dropLast())) }
        return false
    }

    // MARK: - The words handed to the engine

    /// The verse as the voice should say it.
    static func spoken(_ text: String) -> String {
        guard !text.isEmpty else { return text }
        var out = text
        // The Authorised Version hyphenates compound names ("Beth-lehem",
        // "En-gedi"). A hyphen makes the voice read two words, so it is dropped
        // and the name is spoken as one, which is what lets its pinned form
        // (BETH-li-hem) apply.
        if let hyphenRegex {
            out = hyphenRegex.stringByReplacingMatches(in: out,
                                                       range: NSRange(out.startIndex..., in: out),
                                                       withTemplate: "$1")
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

        let tokens = tokenise(out)
        let words = tokens.filter { $0.word }.map { $0.text.lowercased() }
        var result = ""
        var index = 0
        for token in tokens {
            guard token.word else {
                result += token.text
                continue
            }
            let lower = token.text.lowercased()
            if approvedWords.contains(lower) || isOriginalCalveWord(lower) {
                result += token.text
                index += 1
                continue
            }
            let prev = index > 0 ? words[index - 1] : ""
            let next = index + 1 < words.count ? words[index + 1] : ""
            let next2 = index + 2 < words.count ? words[index + 2] : ""
            var said: String? = tables.respelled[lower]
            if said == nil, senseWords.contains(lower) {
                let candidate = say(lower, prev, next, next2)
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
    /// The new approval-cycle pins always apply. pinIPA controls only the old
    /// p10 fallback pins; the original-word approvals are never respelled.
    static func utterance(_ text: String, pinIPA: Bool = true) -> NSAttributedString {
        let prepared = spoken(text)
        return pinPrepared(prepared, includeLegacyIPA: pinIPA)
    }

    /// Prepare the historical p10 readings without applying IPA twice.
    static func narrationText(_ text: String) -> String {
        let nonVerbs = Set(tables.nonVerbs ?? [])
        return tokenise(spoken(text)).map { token -> String in
            guard token.word else { return token.text }
            let lower = token.text.lowercased()
            if approvedWords.contains(lower) || isOriginalCalveWord(lower) || tables.ipa[lower] != nil { return token.text }
            var word = tables.plain?[lower]
            if word == nil, lower.count >= 6, lower.hasSuffix("eth"), !nonVerbs.contains(lower) {
                word = tables.eth?[lower] ?? String(lower.dropLast(3)) + "-eth"
            }
            if word == nil { word = tables.est?[lower] }
            guard let word else { return token.text }
            return matchCase(of: token.text, word)
        }.joined()
    }

    static func matched(_ text: String) -> NSAttributedString {
        return pinPrepared(narrationText(text))
    }

    /// Attach p10 phonemes to the prepared text, preserving cue ranges.
    /// The possessive handling matches the shared p10 recorder.
    static func pinPrepared(_ text: String, includeLegacyIPA: Bool = true) -> NSAttributedString {
        let attributed = NSMutableAttributedString(string: text)
        let ns = text as NSString
        guard let regex = try? NSRegularExpression(pattern: "[A-Za-z]+(?:[-'][A-Za-z]+)*(?:(?<=[sS])'(?=\\W|$))?") else { return attributed }
        for match in regex.matches(in: text, range: NSRange(location: 0, length: ns.length)) {
            let word = ns.substring(with: match.range).lowercased()
            if approvedWords.contains(word) {
                let before = ns.substring(to: match.range.location)
                let after = ns.substring(from: NSMaxRange(match.range))
                if let ipa = approvedIPA(word, before, after) {
                    attributed.addAttribute(NSAttributedString.Key(rawValue: AVSpeechSynthesisIPANotationAttribute), value: ipa, range: match.range)
                }
                continue
            }
            if !includeLegacyIPA || isOriginalCalveWord(word) { continue }
            var reading = word == "lighve" ? "laɪv" : (tables.ipa[word] ?? tables.ipa[word.replacingOccurrences(of: "-", with: "")])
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
        for character in text {
            let isWord = character.isLetter || character == "'"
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
    private static func say(_ word: String, _ prev: String, _ next: String, _ next2: String) -> String {
        switch word {
        // read: present "reed", past "red"
        case "read":
            if modal.contains(prev) { return "reed" }
            if pastMark.contains(prev) { return "red" }
            if objectAfter.contains(next) { return "red" }
            return "reed"
        case "readeth", "readest", "reading":
            return "reed" + String(word.dropFirst(4))
        // live: the verb is liv, the adjective in "a live coal" is lighve
        case "live":
            // "live coal" and "live ox" are adjectives (long i); the verb
            // "live in the land" has the short vowel.
            return ["coal", "coals", "ox", "goat", "dog", "animal", "beast"].contains(next) ? "lighve" : "liv"
        // lead: the metal is led, the verb is leed
        case "lead":
            if ["as", "like", "of", "with", "than", "from", "upon"].contains(prev) { return "led" }
            if next == "in", next2 == "the" { return "led" }
            if next == "and", ["tin", "brass", "iron", "silver"].contains(next2) { return "led" }
            if ["and", "or"].contains(prev),
               !["the", "a", "an", "his", "her", "their", "thy", "my", "your", "our", "them", "me", "thee", "you", "him", "it", "us", "forth", "away", "up", "out", "into", "unto", "to", "through", "in", "about"].contains(next) {
                return "led"
            }
            return "leed"
        case "leadeth", "leadest", "leading", "leads":
            return "leed" + String(word.dropFirst(4))
        // bow: bending is bough, the weapon and the rainbow are boh
        case "bow":
            // The weapon is "boh"; bending is "bough". In the KJB the
            // unmarked noun is much more common, so do not default to the verb.
            if ["down", "yourselves", "yourself", "thyself", "himself", "themselves",
                "myself", "ourselves", "thy", "thine", "his", "her", "their", "unto", "to",
                "before", "at"].contains(next) { return "bough" }
            if next == "the", ["knee", "knees"].contains(next2) { return "bau" }
            if next == "the", ["head", "face", "neck"].contains(next2) { return "bough" }
            if ["i", "we", "they", "he", "she", "thou", "ye"].contains(prev) { return "bough" }
            return "boh"
        case "bows":
            return ["down", "before", "unto", "to"].contains(next) ? "boughz" : "bohz"
        case "bowed": return "boughd"
        case "boweth", "bowing": return "bough" + String(word.dropFirst(3))
        // sow: scattering seed is soh, the pig is sau
        case "sow":
            return ["a", "the", "that"].contains(prev) ? "sau" : "soh"
        case "sowed": return "sohd"
        case "soweth", "sowest": return "soh" + String(word.dropFirst(3))
        // tear: weeping is teer, rending is tair
        case "tear":
            return ["a", "an", "the", "his", "her", "their", "thy", "my", "your", "our"].contains(prev)
                && ["eye", "eyes"].contains(next) ? "teer" : "tair"
        case "tears":
            return ["down", "apart", "asunder", "off", "through"].contains(next) ? "tairz" : "teers"
        // wound: an injury is woond, "wound about" is the past of wind
        case "wound":
            // "wound him up" is the past of wind; a wound to the body is
            // "woond". The two-word and three-word cues preserve that distinction.
            return ["about", "round", "roundabout", "up"].contains(next)
                || next2 == "up"
                || (next == "it" && next2 == "in") ? "wownd" : "woond"
        case "wounds": return "woondz"
        // -ed words the AV gives a syllable of their own
        case "blessed":
            // Past-tense "the LORD blessed them" is one syllable. The
            // adjectival "a blessed hope" keeps the two-syllable form.
            let adjectiveLead = ["a", "an", "the", "my", "thy", "his", "her",
                                 "our", "your", "their", "most", "more", "very"].contains(prev)
            let copulaNext = ["be", "is", "are", "was", "were"].contains(next)
            let pastAux = ["have", "hast", "has", "hath", "had", "having"].contains(prev)
            return pastAux || copulaNext || !adjectiveLead ? "blest" : "bless-ed"
        case "blessedness": return "bless-ed-ness"
        case "learned":
            if ["have", "hast", "has", "hath", "had", "having", "never", "ye", "we", "they", "he", "she", "i", "thou"].contains(prev) { return "learnd" }
            if ["a", "an", "the", "was", "were", "is", "are", "being", "most", "very", "more"].contains(prev) { return "learn-ed" }
            if ["in", "of", "man", "men"].contains(next) { return "learn-ed" }
            return "learnd"
        // Keep the spelling intact so the pinned NAY-kid supplies the sound.
        case "naked": return word
        case "cursed":
            // The verb ("the Philistine cursed David") is one syllable;
            // the adjective/passive participle ("a cursed thing", "is cursed")
            // retains the extra syllable.
            let adjectiveLead = ["a", "an", "the", "this", "that", "his", "her",
                                 "their", "thy", "my", "your", "our", "is", "are",
                                 "was", "were", "be", "been", "being", "art", "most", "very"].contains(prev)
                || ["be", "is", "are", "was", "were"].contains(next)
            return adjectiveLead ? "curs-ed" : word
        case "aged":
            return ["a", "an", "the", "very", "more", "most", "so"].contains(prev)
                ? "ay-jed" : "ayjd"
        case "crooked": return "crook-ed"
        case "beloved": return "be-lov-ed"
        default: return word
        }
    }
}
