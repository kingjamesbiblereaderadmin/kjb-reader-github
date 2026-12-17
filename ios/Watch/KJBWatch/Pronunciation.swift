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


    /// Annotate the exact prepared string without changing its UTF-16 offsets.
    /// Match complete tokens, including possessives, rather than pieces of names.
    static func pinPrepared(_ text: String) -> NSAttributedString {
        let attributed = NSMutableAttributedString(string: text)
        let ns = text as NSString
        guard let regex = try? NSRegularExpression(pattern: "[A-Za-z]+(?:[-'][A-Za-z]+)*(?:(?<=[sS])'(?=\\W|$))?") else { return attributed }
        for match in regex.matches(in: text, range: NSRange(location: 0, length: ns.length)) {
            let word = ns.substring(with: match.range).lowercased()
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
