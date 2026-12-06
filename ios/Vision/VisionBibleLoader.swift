import Foundation

/// Vision-only chapter cache. BibleStore remains untouched because it is shared
/// with watchOS; this actor keeps disk I/O and JSON decoding off the UI thread.
actor VisionBibleLoader {
    static let shared = VisionBibleLoader()

    private struct Entry {
        let chapters: [[Verse]]
        var lastAccess: UInt64
    }

    private var books: [String: Entry] = [:]
    private var accessCounter: UInt64 = 0
    private let capacity = 4

    func verses(_ abbr: String, chapter: Int) async -> [Verse] {
        guard chapter > 0 else { return [] }

        if var entry = books[abbr] {
            accessCounter &+= 1
            entry.lastAccess = accessCounter
            books[abbr] = entry
            guard chapter <= entry.chapters.count else { return [] }
            return entry.chapters[chapter - 1]
        }

        // Decode the bundled book away from the main actor. The detached task
        // returns plain model data; SwiftUI state is only updated by the caller.
        let loaded = await Task.detached(priority: .userInitiated) {
            BibleStore.load(abbr, as: [[Verse]].self)
        }.value

        guard !Task.isCancelled, let chapters = loaded else { return [] }

        accessCounter &+= 1
        books[abbr] = Entry(chapters: chapters, lastAccess: accessCounter)

        if books.count > capacity,
           let leastRecent = books.min(by: { $0.value.lastAccess < $1.value.lastAccess })?.key {
            books.removeValue(forKey: leastRecent)
        }

        guard chapter <= chapters.count else { return [] }
        return chapters[chapter - 1]
    }
}
