import SwiftUI

struct BookInfo: Codable, Identifiable, Hashable {
    let abbr: String
    let name: String
    let chapters: Int
    let ot: Bool
    /// Owner 2026-12-04: the book's own title as the PCE source prints it, e.g.
    /// "The First Book of Samuel, Otherwise Called, the First Book of the Kings".
    let full: String?
    var id: String { abbr }
    /// The title to show where the whole book name belongs.
    var fullName: String { full ?? name }
}

struct Verse: Codable, Identifiable, Hashable {
    let n: Int
    let t: String
    let h: String?
    var id: Int { n }

    /// Owner 2026-12-04: a verse that opens with a pilcrow begins a paragraph,
    /// so the reader puts a paragraph gap above it.
    var startsParagraph: Bool {
        t.trimmingCharacters(in: .whitespaces).hasPrefix("\u{00B6}")
    }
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
    static let welcome = "kjb.welcome"       // Bool, set once the welcome is done
    static let search = "kjb.search"         // the last search, marked in the reader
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

/// Owner 2026-12-04: the text size the reader picks, as a multiplier, so one
/// setting scales every screen and not only the verses.
enum ReaderType {
    static func scale(_ step: Int) -> CGFloat { 1 + CGFloat(step) * 0.08 }
}

private struct ReaderFaceKey: EnvironmentKey { static let defaultValue: ReaderFont = .serif }
private struct ReaderScaleKey: EnvironmentKey { static let defaultValue: CGFloat = 1 }

extension EnvironmentValues {
    /// The typeface chosen in Settings, including the accessibility faces.
    var readerFace: ReaderFont {
        get { self[ReaderFaceKey.self] }
        set { self[ReaderFaceKey.self] = newValue }
    }
    /// The text size multiplier chosen in Settings.
    var readerScale: CGFloat {
        get { self[ReaderScaleKey.self] }
        set { self[ReaderScaleKey.self] = newValue }
    }
}

/// Owner 2026-12-04: one verse found by a search, for the television and the
/// headset. The watch keeps its own lighter copy.
struct SearchHit: Identifiable, Hashable {
    let id = UUID()
    let place: Place
    let reference: String
    let text: String
}

@MainActor
final class BibleSearch: ObservableObject {
    @Published var hits: [SearchHit] = []
    @Published var searching = false
    @Published var searched = false
    @Published var capped = false
    private var task: Task<Void, Never>?

    func run(_ query: String, books: [BookInfo]) {
        task?.cancel()
        let words = query.lowercased()
            .split(whereSeparator: { !$0.isLetter && !$0.isNumber && $0 != "'" })
            .map(String.init)
        guard !words.isEmpty else { hits = []; searched = false; return }
        searching = true
        searched = true
        hits = []
        task = Task.detached(priority: .userInitiated) { [weak self] in
            var found: [SearchHit] = []
            // Owner 2026-12-04: every match is returned, not the first 150.
            for book in books {
                if Task.isCancelled { return }
                guard let chapters = BibleStore.load(book.abbr, as: [[Verse]].self) else { continue }
                for (index, chapter) in chapters.enumerated() {
                    for verse in chapter {
                        let lower = verse.t.plainVerse.lowercased()
                        if words.allSatisfy({ lower.contains($0) }) {
                            found.append(SearchHit(place: Place(abbr: book.abbr,
                                                                chapter: index + 1,
                                                                verse: verse.n),
                                                   reference: "\(book.name) \(index + 1):\(verse.n)",
                                                   text: verse.t.plainVerse))
                        }
                    }
                }
            }
            let result = found
            await MainActor.run {
                guard let self else { return }
                self.hits = result
                self.capped = false
                self.searching = false
            }
        }
    }
}

extension AttributedString {
    /// Owner 2026-12-04: marks the searched words inside a verse, so a result
    /// can still be seen once it is open in the reader. The verse keeps its own
    /// attributes, italics included.
    func marking(_ query: String) -> AttributedString {
        let words = query.lowercased()
            .split(whereSeparator: { !$0.isLetter && !$0.isNumber })
            .map(String.init)
        guard !words.isEmpty else { return self }
        var out = self
        let plain = String(self.characters)
        let lower = plain.lowercased()
        var marks: [Range<Int>] = []
        for word in words {
            var from = 0
            while from < lower.count,
                  let r = lower.range(of: word,
                                      range: lower.index(lower.startIndex, offsetBy: from)..<lower.endIndex) {
                let start = lower.distance(from: lower.startIndex, to: r.lowerBound)
                let end = lower.distance(from: lower.startIndex, to: r.upperBound)
                marks.append(start..<end)
                from = max(end, start + 1)
            }
        }
        guard !marks.isEmpty else { return self }
        let length = out.characters.count
        for mark in marks {
            let lower = min(max(mark.lowerBound, 0), length)
            let upper = min(max(mark.upperBound, 0), length)
            guard lower < upper else { continue }
            let start = out.index(out.startIndex, offsetByCharacters: lower)
            let end = out.index(out.startIndex, offsetByCharacters: upper)
            out[start..<end].backgroundColor = Color.yellow.opacity(0.45)
            out[start..<end].foregroundColor = Color.black
        }
        return out
    }

    /// Owner 2026-12-04: the whole verse washed, for the one verse a search
    /// result opened. Every other verse in the chapter stays plain.
    func washing() -> AttributedString {
        var out = self
        guard !out.characters.isEmpty else { return out }
        let all = out.startIndex..<out.endIndex
        out[all].backgroundColor = Color.yellow.opacity(0.45)
        out[all].foregroundColor = Color.black
        return out
    }

    /// The same marking for plain text, as the search results use.
    static func marked(_ text: String, _ query: String) -> AttributedString {
        AttributedString(text).marking(query)
    }
}

/// Type set in the reader's chosen face at the chosen size. Every screen uses it,
/// so a reader who needs OpenDyslexic or larger words gets them everywhere.
private struct KJBFont: ViewModifier {
    @Environment(\.readerFace) private var face
    @Environment(\.readerScale) private var scale
    let size: CGFloat
    let bold: Bool

    func body(content: Content) -> some View {
        content.font(face.font(size * scale, bold: bold))
    }
}

extension View {
    func kjbFont(_ size: CGFloat, bold: Bool = false) -> some View {
        modifier(KJBFont(size: size, bold: bold))
    }
}

/// The PCE text marks supplied words with [brackets]. The website sets those in
/// italic, so every platform does the same instead of printing the brackets.
extension AttributedString {
    /// Owner 2026-12-04: the pilcrow sits at the head of the verse with a space
    /// after it. The paragraph break it stands for is the gap above the verse,
    /// not a gap beside the mark.
    static func pilcrowSpaced(_ text: String) -> String {
        guard text.contains("\u{00B6}") else { return text }
        var out = text.replacingOccurrences(of: "\u{00B6}", with: "\u{00B6} ")
        while out.contains("  ") { out = out.replacingOccurrences(of: "  ", with: " ") }
        return out.trimmingCharacters(in: .whitespaces)
    }

    static func verse(_ text: String, size: CGFloat, face: ReaderFont = .serif) -> AttributedString {
        let raw = pilcrowSpaced(text)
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

    /// Owner 2026-12-04: a superscription or colophon, which the printed King
    /// James opens with a pilcrow. The bracketed words stay italic inside.
    static func frontMatter(_ raw: String, size: CGFloat, face: ReaderFont = .serif) -> AttributedString {
        Self.verse("\u{00B6} " + raw, size: size, face: face)
    }

    /// A verse with its red verse number in front, as the phone prints it.
    static func numberedVerse(_ verse: Verse, size: CGFloat, numberSize: CGFloat,
                              face: ReaderFont = .serif) -> Text {
        Text(numberedVerseText(verse, size: size, numberSize: numberSize, face: face))
    }

    /// Owner 2026-12-04: the same numbered verse, still an AttributedString, so
    /// the searched words can be marked inside it.
    static func numberedVerseText(_ verse: Verse, size: CGFloat, numberSize: CGFloat,
                                  face: ReaderFont = .serif) -> AttributedString {
        var number = AttributedString("\(verse.n) ")
        number.font = face.font(numberSize, bold: true)
        number.foregroundColor = .red
        return number + Self.verse(verse.t, size: size, face: face)
    }
}

extension String {
    /// The same verse without the italic markers, for searching and for speech.
    var plainVerse: String {
        var out = replacingOccurrences(of: "[", with: "")
            .replacingOccurrences(of: "]", with: "")
            .replacingOccurrences(of: "\u{00B6}", with: " ")
        while out.contains("  ") { out = out.replacingOccurrences(of: "  ", with: " ") }
        return out.trimmingCharacters(in: .whitespaces)
    }
}
