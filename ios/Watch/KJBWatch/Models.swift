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
    static let serif = "kjb.serif"           // Bool, kept so the old choice carries over
    static let face = "kjb.face"             // ReaderFont rawValue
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

/// Owner 2026-12-04: the reading typefaces, the same four the phone app offers.
/// The two accessibility faces are bundled with every app, so a reader who needs
/// them gets them with no download and no connection.
enum ReaderFont: String, CaseIterable, Identifiable {
    case serif, sans, dyslexic, legible

    var id: String { rawValue }

    var label: String {
        switch self {
        case .serif: return "Serif"
        case .sans: return "Sans"
        case .dyslexic: return "Dyslexic"
        case .legible: return "Legible"
        }
    }

    /// Said in words in Settings, so the choice is clear without a preview.
    var note: String {
        switch self {
        case .serif: return "The printed look"
        case .sans: return "Plain and clear"
        case .dyslexic: return "OpenDyslexic, made for dyslexia"
        case .legible: return "Atkinson Hyperlegible, made for low vision"
        }
    }

    /// The bundled faces, by PostScript name. Serif and Sans use the system font.
    private var faces: (regular: String, bold: String, italic: String)? {
        switch self {
        case .dyslexic:
            return ("OpenDyslexic-Regular", "OpenDyslexic-Bold", "OpenDyslexic-Italic")
        case .legible:
            return ("AtkinsonHyperlegible-Regular", "AtkinsonHyperlegible-Bold",
                    "AtkinsonHyperlegible-Italic")
        default:
            return nil
        }
    }

    func font(_ size: CGFloat, bold: Bool = false, italic: Bool = false) -> Font {
        if let faces = faces {
            let name = italic ? faces.italic : (bold ? faces.bold : faces.regular)
            return .custom(name, size: size)
        }
        let design: Font.Design = self == .serif ? .serif : .default
        let system = Font.system(size: size, weight: bold ? .bold : .regular, design: design)
        return italic ? system.italic() : system
    }

    /// The saved choice, falling back to the old serif switch for a reader who
    /// set it before the typefaces arrived.
    static var saved: ReaderFont {
        let defaults = UserDefaults.standard
        if let raw = defaults.string(forKey: Pref.face), let face = ReaderFont(rawValue: raw) {
            return face
        }
        return defaults.object(forKey: Pref.serif) as? Bool == false ? .sans : .serif
    }
}

/// The PCE text marks supplied words with [brackets]. The website sets those in
/// italic, so every platform does the same instead of printing the brackets.
extension AttributedString {
    static func verse(_ raw: String, size: CGFloat, face: ReaderFont = .serif) -> AttributedString {
        var out = AttributedString()
        var inside = false
        var buffer = ""
        func flush() {
            guard !buffer.isEmpty else { return }
            var piece = AttributedString(buffer)
            piece.font = face.font(size, italic: inside)
            out.append(piece)
            buffer = ""
        }
        for ch in raw {
            if ch == "[" { flush(); inside = true }
            else if ch == "]" { flush(); inside = false }
            else { buffer.append(ch) }
        }
        flush()
        return out
    }

    /// A verse with its red verse number in front, as the phone prints it.
    static func numberedVerse(_ verse: Verse, size: CGFloat, numberSize: CGFloat,
                              face: ReaderFont = .serif) -> Text {
        var number = AttributedString("\(verse.n) ")
        number.font = face.font(numberSize, bold: true)
        number.foregroundColor = .red
        return Text(number + Self.verse(verse.t, size: size, face: face))
    }
}

extension String {
    /// The same verse without the italic markers, for searching and for speech.
    var plainVerse: String {
        replacingOccurrences(of: "[", with: "")
            .replacingOccurrences(of: "]", with: "")
            .replacingOccurrences(of: "\u{00B6}", with: "")
            .trimmingCharacters(in: .whitespaces)
    }
}
