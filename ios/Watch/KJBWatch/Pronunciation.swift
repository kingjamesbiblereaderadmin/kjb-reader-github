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

    private static let ipaKeys: [String] = tables.ipa.keys.sorted { $0.count > $1.count }
    private static let ipaRegex: NSRegularExpression? = {
        guard !ipaKeys.isEmpty else { return nil }
        let body = ipaKeys.map { NSRegularExpression.escapedPattern(for: $0) }.joined(separator: "|")
        return try? NSRegularExpression(pattern: "\\b(?:" + body + ")\\b", options: [.caseInsensitive])
    }()

    private static let hyphenRegex: NSRegularExpression? = try? NSRegularExpression(pattern: "([A-Z][a-z]+)-(?=[a-z])")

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
        out = out.replacingOccurrences(of: "(their\\s+)desert(s?)\\b", with: "$1dessert$2",
                                       options: [.regularExpression, .caseInsensitive])
        out = out.replacingOccurrences(of: "\\bdesert(s?)\\b", with: "dezert$1",
                                        options: [.regularExpression, .caseInsensitive])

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
    /// Owner 2026-12-04: the phonetic pins are optional. With pinIPA false the
    /// words still get the respellings, but the built-in voice reads them its own
    /// way, which is the plain, always-audible default.
    static func utterance(_ text: String, pinIPA: Bool = true) -> NSAttributedString {
        let prepared = spoken(text)
        let attributed = NSMutableAttributedString(string: prepared)
        guard pinIPA, let ipaRegex else { return attributed }
        let ns = prepared as NSString
        let full = NSRange(location: 0, length: ns.length)
        for match in ipaRegex.matches(in: prepared, range: full) {
            let word = ns.substring(with: match.range).lowercased()
            guard let ipa = tables.ipa[word] else { continue }
            attributed.addAttribute(NSAttributedString.Key(rawValue: AVSpeechSynthesisIPANotationAttribute),
                                    value: ipa,
                                    range: match.range)
        }
        return attributed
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
        let attributed = NSMutableAttributedString(string: said)
        guard let ipaRegex else { return attributed }
        let ns = said as NSString
        for match in ipaRegex.matches(in: said, range: NSRange(location: 0, length: ns.length)) {
            guard let ipa = tables.ipa[ns.substring(with: match.range).lowercased()] else { continue }
            attributed.addAttribute(NSAttributedString.Key(rawValue: AVSpeechSynthesisIPANotationAttribute),
                                    value: ipa, range: match.range)
        }
        return attributed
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
        // live: the verb is liv, the adjective in "a live coal" is lyve
        case "live":
            // "live coal" and "live ox" are adjectives (long i); the verb
            // "live in the land" has the short vowel.
            return ["coal", "coals", "ox", "dog", "animal", "beast"].contains(next) ? "lyve" : "liv"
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
            return "tair"
        case "tears":
            return "teerz"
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
            return "ay-jid"
        case "crooked": return "crook-ed"
        case "beloved": return "be-lov-ed"
        default: return word
        }
    }
}
