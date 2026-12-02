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

/// A place in the Bible; `verse` is only set when jumping to a verse.
struct Place: Codable, Hashable {
    var abbr: String
    var chapter: Int
    var verse: Int? = nil
}

/// The same five highlighter colours the phone app offers.
enum Mark: String, Codable, CaseIterable, Identifiable {
    case yellow, green, blue, pink, purple
    var id: String { rawValue }
    var color: Color {
        switch self {
        case .yellow: return Color.yellow
        case .green: return Color.green
        case .blue: return Color.blue
        case .pink: return Color.pink
        case .purple: return Color.purple
        }
    }
}

/// A verse the reader saved, optionally highlighted.
struct SavedVerse: Codable, Identifiable, Hashable {
    var abbr: String
    var chapter: Int
    var verse: Int
    var mark: Mark?
    var date: Date
    var id: String { "\(abbr):\(chapter):\(verse)" }
}

/// Reader preferences, shared by every screen through @AppStorage.
enum Pref {
    static let fontStep = "kjb.fontStep"     // -2 ... 6
    static let serif = "kjb.serif"           // Bool
    static let numbers = "kjb.numbers"       // Bool
    static let speed = "kjb.speed"           // 1 ... 9 (5 = normal)
}

/// The front matter the phone draws itself, exported by
/// scripts/build-watch-bible.mjs from src/lib/bibleSubscripts.js: Psalm
/// superscriptions, book colophons, the closing end markers and the two
/// testament title pages. Keys are "<abbr>:<chapter>".
struct FrontMatter: Codable {
    var subscripts: [String: String] = [:]
    var colophons: [String: String] = [:]
    var ends: [String: String] = [:]
    var testaments: [String: [String]] = [:]

    func subscriptText(_ abbr: String, _ chapter: Int) -> String? { subscripts["\(abbr):\(chapter)"] }
    func colophonText(_ abbr: String, _ chapter: Int) -> String? { colophons["\(abbr):\(chapter)"] }
    func endMarker(_ abbr: String, _ chapter: Int) -> String? { ends["\(abbr):\(chapter)"] }
    func testamentLines(_ key: String) -> [String] { testaments[key] ?? [] }
}
