import Foundation
import SwiftUI

struct BookInfo: Codable, Identifiable, Hashable {
    let abbr: String
    let name: String
    let chapters: Int
    let ot: Bool
    var id: String { abbr }
}

struct Verse: Codable, Identifiable, Hashable {
    let n: Int
    let t: String
    let h: String?
    var id: Int { n }
}

/// A place in the Bible. Kept as plain values so it can be saved and compared.
struct Place: Codable, Hashable {
    var abbr: String
    var chapter: Int
}

/// Reads the Bible text bundled with the watch app (one small JSON file per
/// book, made by scripts/build-watch-bible.mjs from the same PCE text the
/// phone app uses) and remembers where the reader was.
@MainActor
final class BibleStore: ObservableObject {
    let books: [BookInfo]
    @Published var last: Place? {
        didSet { save() }
    }
    @Published var fontStep: Int {
        didSet { UserDefaults.standard.set(fontStep, forKey: "kjb.fontStep") }
    }

    private var cache: [String: [[Verse]]] = [:]
    private static let lastKey = "kjb.last"

    init() {
        if let url = Bundle.main.url(forResource: "books", withExtension: "json", subdirectory: "bible"),
           let data = try? Data(contentsOf: url),
           let list = try? JSONDecoder().decode([BookInfo].self, from: data) {
            books = list
        } else {
            books = []
        }
        if let data = UserDefaults.standard.data(forKey: Self.lastKey),
           let place = try? JSONDecoder().decode(Place.self, from: data) {
            last = place
        }
        fontStep = UserDefaults.standard.integer(forKey: "kjb.fontStep")
    }

    private func save() {
        guard let last, let data = try? JSONEncoder().encode(last) else { return }
        UserDefaults.standard.set(data, forKey: Self.lastKey)
    }

    func book(_ abbr: String) -> BookInfo? { books.first { $0.abbr == abbr } }

    func verses(_ abbr: String, chapter: Int) -> [Verse] {
        if cache[abbr] == nil {
            guard let url = Bundle.main.url(forResource: abbr, withExtension: "json", subdirectory: "bible"),
                  let data = try? Data(contentsOf: url),
                  let chapters = try? JSONDecoder().decode([[Verse]].self, from: data) else { return [] }
            // Only a few books are kept in memory at once; the watch has little to spare.
            if cache.count > 3 { cache.removeAll() }
            cache[abbr] = chapters
        }
        guard let chapters = cache[abbr], chapter >= 1, chapter <= chapters.count else { return [] }
        return chapters[chapter - 1]
    }

    /// The chapter before or after, crossing into the neighbouring book.
    func neighbour(of place: Place, step: Int) -> Place? {
        guard let index = books.firstIndex(where: { $0.abbr == place.abbr }) else { return nil }
        let next = place.chapter + step
        if next >= 1 && next <= books[index].chapters { return Place(abbr: place.abbr, chapter: next) }
        let otherIndex = index + step
        guard otherIndex >= 0 && otherIndex < books.count else { return nil }
        let other = books[otherIndex]
        return Place(abbr: other.abbr, chapter: step > 0 ? 1 : other.chapters)
    }

    /// One verse for the day, the same for everyone on a given date.
    func verseOfTheDay(on date: Date = Date()) -> (reference: String, text: String, place: Place)? {
        let picks: [(String, Int, Int)] = [
            ("JHN", 3, 16), ("PSA", 23, 1), ("PRO", 3, 5), ("ISA", 41, 10), ("ROM", 8, 28),
            ("PHP", 4, 13), ("JER", 29, 11), ("PSA", 46, 1), ("MAT", 11, 28), ("JOS", 1, 9),
            ("ROM", 12, 2), ("PSA", 119, 105), ("HEB", 11, 1), ("GAL", 2, 20), ("EPH", 2, 8),
            ("PSA", 27, 1), ("MAT", 6, 33), ("1JN", 1, 9), ("PSA", 121, 1), ("2TI", 1, 7),
            ("ISA", 40, 31), ("JHN", 14, 6), ("ROM", 5, 8), ("PSA", 34, 8), ("MAT", 5, 16),
            ("1CO", 13, 4), ("PRO", 16, 3), ("PHP", 4, 6), ("JAS", 1, 5), ("PSA", 91, 1),
            ("COL", 3, 23),
        ]
        let day = Calendar.current.ordinality(of: .day, in: .year, for: date) ?? 1
        let pick = picks[(day - 1) % picks.count]
        guard let info = book(pick.0),
              let verse = verses(pick.0, chapter: pick.1).first(where: { $0.n == pick.2 }) else { return nil }
        return ("\(info.name) \(pick.1):\(pick.2)", verse.t, Place(abbr: pick.0, chapter: pick.1))
    }
}
