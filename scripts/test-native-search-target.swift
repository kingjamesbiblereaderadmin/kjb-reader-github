import SwiftUI

/// Regression for the navigation value used by Apple TV and Apple Watch.
/// The selection owns its query; another search, verse, book or chapter
/// must not be able to replace or inherit its highlight.
@main
struct NativeSearchTargetTests {
    static func main() {
        let place = Place(abbr: "JHN", chapter: 3, verse: 16)
        let hit = SearchHit(place: place, reference: "John 3:16",
                            text: "For God so loved the world")
        let target = SearchReaderTarget(hit, query: " God ")
        precondition(target.place == place)
        precondition(target.selectsVerse(in: place, verse: 16))
        precondition(!target.selectsVerse(in: place, verse: 17))
        precondition(!target.selectsVerse(in: Place(abbr: "JHN", chapter: 4, verse: 16), verse: 16))
        precondition(target.term(for: .verse, in: place, verse: 16) == "God")
        precondition(target.term(for: .verse, in: place, verse: 17) == nil)
        precondition(target.term(for: .verse, in: Place(abbr: "JHN", chapter: 4, verse: 16), verse: 16) == nil)
        precondition(target.term(for: .verse, in: Place(abbr: "GEN", chapter: 3, verse: 16), verse: 16) == nil)
        precondition(target.term(for: .superscription, in: place) == nil)
        let other = SearchReaderTarget(hit, query: "world")
        precondition(target != other)
        precondition(other.term(for: .verse, in: place, verse: 16) == "world")
        precondition(target.term(for: .verse, in: place, verse: 16) == "God")
        precondition(SearchReaderTarget(hit, query: "  ").term(for: .verse, in: place, verse: 16) == nil)

        // The same formatter used by the readers marks the actual Bible words,
        // not the entire verse or its reference number.
        let marked = AttributedString(hit.text).marking(target.query)
        let matches: [String] = marked.runs.compactMap { run in
            guard run.backgroundColor != nil else { return nil }
            return String(marked[run.range].characters)
        }
        precondition(matches == ["God"])
        let subtitle = SearchHit(place: Place(abbr: "PSA", chapter: 3, verse: 1),
                                 reference: "Psalm 3", text: "A Psalm of David",
                                 kind: .superscription)
        let heading = SearchReaderTarget(subtitle, query: "David")
        precondition(heading.term(for: .superscription, in: subtitle.place) == "David")
        precondition(heading.term(for: .verse, in: subtitle.place, verse: 1) == nil)
        precondition(!heading.selectsVerse(in: subtitle.place, verse: 1))
        let colophon = SearchHit(place: Place(abbr: "ROM", chapter: 16, verse: 27),
                                reference: "Romans 16", text: "Written to the Romans",
                                kind: .colophon)
        let ending = SearchReaderTarget(colophon, query: "Romans")
        precondition(ending.term(for: .colophon, in: colophon.place) == "Romans")
        precondition(ending.term(for: .verse, in: colophon.place, verse: 27) == nil)
        precondition(!ending.selectsVerse(in: colophon.place, verse: 27))
        print("Native search landing: query ownership, matching-only highlight, section and chapter isolation passed.")
    }
}
