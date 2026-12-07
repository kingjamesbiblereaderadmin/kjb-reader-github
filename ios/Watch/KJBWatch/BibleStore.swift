import Foundation
import SwiftUI

/// Reads the Bible text bundled with the watch app (one small JSON file per
/// book, made by scripts/build-watch-bible.mjs from the same PCE text the
/// phone app uses), and keeps the reader's place, saved verses and highlights.
@MainActor
final class BibleStore: ObservableObject {
    private(set) var books: [BookInfo]
    private(set) var gospel: [String]
    private(set) var front: FrontMatter

    @Published var last: Place? {
        didSet { saveLast() }
    }
    @Published private(set) var saved: [SavedVerse] = []

    private var cache: [String: [[Verse]]] = [:]
    private static let lastKey = "kjb.last"
    private static let savedKey = "kjb.saved"

    init(deferInitialLoad: Bool = false) {
        // Vision Pro defers bundled JSON decoding until after its launch view
        // has appeared. Watch and Apple TV keep their existing eager loading.
        books = deferInitialLoad ? [] : (Self.load("books", as: [BookInfo].self) ?? [])
        gospel = deferInitialLoad ? [] : (Self.load("gospel", as: [String].self) ?? [])
        front = deferInitialLoad ? FrontMatter() : (Self.load("frontmatter", as: FrontMatter.self) ?? FrontMatter())
        if let data = UserDefaults.standard.data(forKey: Self.lastKey),
           let place = try? JSONDecoder().decode(Place.self, from: data) {
            last = place
        }
        if !deferInitialLoad,
           let data = UserDefaults.standard.data(forKey: Self.savedKey),
           let list = try? JSONDecoder().decode([SavedVerse].self, from: data) {
            // Watch and Apple TV retain eager loading. Vision Pro decodes saved
            // highlights after its lightweight launch screen has appeared.
            saved = list.map { item in
                var migrated = item
                if migrated.mark == nil { migrated.mark = .yellow }
                return migrated
            }
            if saved != list { saveSaved() }
        }
    }

    /// Vision Pro calls this after its launch screen is visible. File reads and
    /// JSON decoding happen on a detached task; published app data is assigned
    /// back on the main actor when decoding has finished.
    func loadInitialData() async {
        guard books.isEmpty else { return }
        let loaded = await Task.detached(priority: .userInitiated) {
            let books = Self.load("books", as: [BookInfo].self) ?? []
            let gospel = Self.load("gospel", as: [String].self) ?? []
            let front = Self.load("frontmatter", as: FrontMatter.self) ?? FrontMatter()
            let saved: [SavedVerse] = {
                guard let data = UserDefaults.standard.data(forKey: Self.savedKey),
                      let list = try? JSONDecoder().decode([SavedVerse].self, from: data) else {
                    return []
                }
                return list.map { item in
                    var migrated = item
                    if migrated.mark == nil { migrated.mark = .yellow }
                    return migrated
                }
            }()
            return (books, gospel, front, saved)
        }.value
        books = loaded.0
        gospel = loaded.1
        front = loaded.2
        saved = loaded.3
        // Persist the one-time legacy highlight migration after returning to
        // the main actor; the detached task performs no writes to app state.
        if let data = UserDefaults.standard.data(forKey: Self.savedKey),
           let original = try? JSONDecoder().decode([SavedVerse].self, from: data),
           original != loaded.3 {
            saveSaved()
        }
    }

    nonisolated static func load<T: Decodable>(_ name: String, as type: T.Type) -> T? {
        guard let url = Bundle.main.url(forResource: name, withExtension: "json", subdirectory: "bible"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(T.self, from: data)
    }

    private func saveLast() {
        guard let last, let data = try? JSONEncoder().encode(Place(abbr: last.abbr, chapter: last.chapter)) else { return }
        UserDefaults.standard.set(data, forKey: Self.lastKey)
    }

    private func saveSaved() {
        if let data = try? JSONEncoder().encode(saved) { UserDefaults.standard.set(data, forKey: Self.savedKey) }
    }

    func book(_ abbr: String) -> BookInfo? { books.first { $0.abbr == abbr } }

    func verses(_ abbr: String, chapter: Int) -> [Verse] {
        if cache[abbr] == nil {
            guard let chapters = Self.load(abbr, as: [[Verse]].self) else { return [] }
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

    // MARK: Saved verses and highlights

    func entry(_ abbr: String, _ chapter: Int, _ verse: Int) -> SavedVerse? {
        saved.first { $0.abbr == abbr && $0.chapter == chapter && $0.verse == verse }
    }

    func mark(_ abbr: String, _ chapter: Int, _ verse: Int) -> Mark? {
        entry(abbr, chapter, verse)?.mark
    }

    func isSaved(_ abbr: String, _ chapter: Int, _ verse: Int) -> Bool {
        entry(abbr, chapter, verse) != nil
    }

    func toggleSaved(_ abbr: String, _ chapter: Int, _ verse: Int) {
        if let index = saved.firstIndex(where: { $0.abbr == abbr && $0.chapter == chapter && $0.verse == verse }) {
            saved.remove(at: index)
        } else {
            saved.insert(SavedVerse(abbr: abbr, chapter: chapter, verse: verse, mark: .yellow, date: Date()), at: 0)
        }
        saveSaved()
    }

    /// Saving a verse always applies a colour; clearing it removes the saved verse.
    func setMark(_ mark: Mark?, _ abbr: String, _ chapter: Int, _ verse: Int) {
        if let index = saved.firstIndex(where: { $0.abbr == abbr && $0.chapter == chapter && $0.verse == verse }) {
            if let mark {
                saved[index].mark = mark
            } else {
                saved.remove(at: index)
            }
        } else if let mark {
            saved.insert(SavedVerse(abbr: abbr, chapter: chapter, verse: verse, mark: mark, date: Date()), at: 0)
        }
        saveSaved()
    }

    func remove(at offsets: IndexSet) {
        saved.remove(atOffsets: offsets)
        saveSaved()
    }

    func text(of item: SavedVerse) -> String {
        verses(item.abbr, chapter: item.chapter).first { $0.n == item.verse }?.t ?? ""
    }

    /// Owner 2026-12-04: a book's title page as the phone prints it: the
    /// testament, the PCE title and how many chapters follow.
    func titlePageLines(_ abbr: String) -> [String] {
        guard let book = book(abbr) else { return [] }
        return [book.ot ? "Old Testament" : "New Testament",
                book.fullName,
                "\(book.chapters) \(book.chapters == 1 ? "Chapter" : "Chapters")"]
    }

    func reference(_ abbr: String, _ chapter: Int, _ verse: Int? = nil) -> String {
        let name = book(abbr)?.name ?? abbr
        return verse == nil ? "\(name) \(chapter)" : "\(name) \(chapter):\(verse!)"
    }
}
