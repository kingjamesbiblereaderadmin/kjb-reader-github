import Foundation
import AVFoundation

// Exercise the actual native-device path against the shipped pronunciation
// bundle and the complete printed PCE corpus. No audio is generated here.
@main
struct NativeLigatureSpeechTests {
    struct Book: Decodable { let abbr: String }
    struct Verse: Decodable { let t: String; let h: String? }
    struct BundleData: Decodable { let revision: String; let ipa: [String: String] }

    static func main() throws {
        precondition(CommandLine.arguments.count == 2)
        let url = URL(fileURLWithPath: CommandLine.arguments[1])
        let decoder = JSONDecoder()
        let bundle = try decoder.decode(BundleData.self, from: Data(contentsOf: url))
        let bible = url.deletingLastPathComponent()
        let books = try decoder.decode([Book].self, from: Data(contentsOf: bible.appendingPathComponent("books.json")))
        precondition(books.count == 66)
        precondition(Pronunciation.revision == bundle.revision && !bundle.revision.isEmpty)

        let ipaKey = NSAttributedString.Key(rawValue: AVSpeechSynthesisIPANotationAttribute)
        let wordPattern = try NSRegularExpression(pattern: #"[\p{L}]+(?:['’\-][\p{L}]+)*['’]?"#)
        let ligatureSet = CharacterSet(charactersIn: "æÆœŒ")
        var forms = Set<String>()
        var occurrences = 0
        for book in books {
            let chapters = try decoder.decode([[Verse]].self,
                from: Data(contentsOf: bible.appendingPathComponent(book.abbr + ".json")))
            for chapter in chapters {
                for verse in chapter {
                    for text in [verse.t, verse.h ?? ""] {
                        let range = NSRange(text.startIndex..., in: text)
                        for match in wordPattern.matches(in: text, range: range) {
                            let printed = (text as NSString).substring(with: match.range)
                            guard printed.rangeOfCharacter(from: ligatureSet) != nil else { continue }
                            forms.insert(printed)
                            occurrences += 1
                            let prepared = Pronunciation.narrationText(printed)
                            precondition(prepared == Pronunciation.expandLigatures(printed))
                            precondition(prepared.rangeOfCharacter(from: ligatureSet) == nil)
                            precondition(Pronunciation.requiresDevicePins(prepared), "Missing Vision cue trigger: \(printed)")
                            let key = prepared.lowercased()
                            let expected = bundle.ipa[key]
                                ?? (key == "caesar's" ? bundle.ipa["caesar"].map { $0 + "z" } : nil)
                            guard let expected else { fatalError("Missing canonical IPA for \(printed)") }
                            let pinned = Pronunciation.pinPrepared(prepared)
                            precondition(pinned.string == prepared)
                            var actualRange = NSRange()
                            let actual = pinned.attribute(ipaKey, at: 0, effectiveRange: &actualRange) as? String
                            precondition(actual == expected, "Incorrect IPA for \(printed)")
                            precondition(actualRange == NSRange(location: 0, length: (prepared as NSString).length))
                        }
                    }
                }
            }
        }
        // Fixed inventory anchors detect missing entries or any changes to the
        // bundled PCE ligatures; review them if the source is intentionally updated.
        precondition(forms.count == 21 && occurrences == 125)
        precondition(Pronunciation.narrationText("Cæsar's and Æneas") == "Caesar's and Aeneas")
        precondition(Pronunciation.narrationText("æ Æ œ Œ") == "ae Ae oe Oe")
        let ordinary = "Eden sheweth live calveth blessed and A Psalm of David"
        precondition(Pronunciation.narrationText(ordinary) == ordinary)
        precondition(!Pronunciation.requiresDevicePins(ordinary))
        precondition(!Pronunciation.requiresDevicePins("rainbow boweth"))
        let natural = Pronunciation.pinPrepared(ordinary)
        var accidentalPins = false
        natural.enumerateAttribute(ipaKey, in: NSRange(location: 0, length: natural.length)) { value, _, _ in
            if value != nil { accidentalPins = true }
        }
        precondition(!accidentalPins, "Other IPA overrides must remain disabled")
        for (word, ipa) in [("maketh", "ˈmeɪkəθ"), ("leadeth", "ˈliːdəθ")] {
            precondition(Pronunciation.requiresDevicePins(word))
            precondition(Pronunciation.narrationText(word) == word)
            let pinned = Pronunciation.pinPrepared(word)
            precondition(pinned.string == word)
            precondition(pinned.attribute(ipaKey, at: 0, effectiveRange: nil) as? String == ipa)
        }
        precondition(!Pronunciation.requiresDevicePins("makethx leadethx"))
        let exceptions = Pronunciation.pinPrepared("trieth bow down")
        precondition(exceptions.attribute(ipaKey, at: 0, effectiveRange: nil) as? String == "ˈtraɪəθ")
        precondition(exceptions.attribute(ipaKey, at: 7, effectiveRange: nil) as? String == "baʊ")
        precondition(Pronunciation.pinPrepared("bow and arrows").attribute(ipaKey, at: 0, effectiveRange: nil) as? String == "bəʊ")

        // Speech offsets grow by a letter, while on-screen offsets still refer
        // to the unchanged printed words. The same word-index mapping preserves
        // alignment on Watch, TV and Vision.
        let printed = "Cæsar and Judæa"
        let spoken = Pronunciation.narrationText(printed)
        precondition(printed == "Cæsar and Judæa" && spoken == "Caesar and Judaea")
        let printedWords = wordPattern.matches(in: printed, range: NSRange(printed.startIndex..., in: printed))
        let spokenWords = wordPattern.matches(in: spoken, range: NSRange(spoken.startIndex..., in: spoken))
        precondition(printedWords.count == spokenWords.count && spokenWords.count == 3)
        precondition(printedWords[2].range.location + 1 == spokenWords[2].range.location)
        print("Native ligature speech: \(books.count)/66 books, \(forms.count) printed forms, \(occurrences) occurrences, approved bundle, IPA ranges, possessives and existing exceptions passed.")
    }
}
