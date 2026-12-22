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


/// Owner 2026-12-05: where each verse sits on the page, so the reader can tell
/// whether the verse being read is already wholly in view and leave the page
/// still instead of moving it for words the reader can already see.
struct PageRows: PreferenceKey {
    static var defaultValue: [Int: CGRect] = [:]
    static func reduce(value: inout [Int: CGRect], nextValue: () -> [Int: CGRect]) {
        value.merge(nextValue()) { _, new in new }
    }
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

/// The Watch home card owns a validated, chapter-only navigation snapshot.
/// A stale saved verse, book code or chapter cannot open an invalid reader.
struct WatchResumeTarget: Hashable {
    let place: Place

    init(saved: Place?, books: [BookInfo]) {
        let code = saved?.abbr.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        if let saved, let book = books.first(where: { $0.abbr.uppercased() == code && $0.chapters > 0 }) {
            place = Place(abbr: book.abbr, chapter: min(book.chapters, max(1, saved.chapter)))
        } else {
            let fallback = books.first(where: { $0.abbr == "GEN" && $0.chapters > 0 })
                ?? books.first(where: { $0.chapters > 0 })
            place = Place(abbr: fallback?.abbr ?? "GEN", chapter: 1)
        }
    }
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
    // Owner 2026-12-04: whether the voice carries on into the next chapter.
    static let continueOn = "kjb.continueOn"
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
    /// Owner 2026-12-05: a title page is printed without paragraph marks, and
    /// the voice would say "pilcrow" out loud, so the mark is dropped from the
    /// lines the pages show and read.
    func testamentLines(_ key: String) -> [String] {
        (testaments[key] ?? []).map {
            $0.replacingOccurrences(of: "\u{00B6}", with: "")
                .trimmingCharacters(in: .whitespaces)
        }
    }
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

    /// Scale app controls without crowding the smallest reading viewport.
    static func controlScale(_ textScale: CGFloat) -> CGFloat {
        min(1.30, max(0.90, textScale))
    }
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

/// Owner 2026-12-04: one match found by a search. Every platform shares this
/// and the engine below, so the watch, the television and the headset find the
/// same words in the same places.
struct SearchHit: Identifiable, Hashable {
    /// What a search found. A Psalm's superscription is printed above verse 1
    /// and a book's colophon under its last verse, so each carries the verse it
    /// is printed beside and opens there.
    enum Kind: Hashable {
        case verse, superscription, colophon
    }
    let id = UUID()
    let place: Place
    let reference: String
    let text: String
    var kind: Kind = .verse

    /// The word printed beside a result that is not a verse.
    var note: String? {
        switch kind {
        case .verse: return nil
        case .superscription: return "Superscription"
        case .colophon: return "Colophon"
        }
    }
}

/// An immutable navigation value: the submitted query must travel with the
/// selected destination, not be read from a separate view state or UserDefaults.
struct SearchReaderTarget: Hashable {
    let place: Place
    let query: String
    let kind: SearchHit.Kind

    init(_ hit: SearchHit, query: String) {
        place = hit.place
        self.query = query.trimmingCharacters(in: .whitespacesAndNewlines)
        kind = hit.kind
    }

    /// The landing wash is independent of remote focus, saved highlights and
    /// speech. Only the exact selected Bible verse receives it.
    func selectsVerse(in current: Place, verse: Int) -> Bool {
        term(for: .verse, in: current, verse: verse) != nil
    }

    func term(for section: SearchHit.Kind, in current: Place, verse: Int? = nil) -> String? {
        guard current.abbr == place.abbr, current.chapter == place.chapter,
              section == kind, !query.isEmpty else { return nil }
        if section == .verse {
            guard let selected = place.verse, verse == selected else { return nil }
        }
        return query
    }
}

/// Owner 2026-12-04: the printed text and the typed query are compared in one
/// plain form, so the letters a reader cannot easily type still find their
/// words. "Judea" finds "Judæa", "Aeneas" finds "Æneas", "Beersheba" finds
/// "Beer-sheba", and a typed apostrophe matches the printed one. It also keeps
/// a word's letters together across a ligature, which used to split "Judæa"
/// into "jud" and "a" and return half the Bible.
enum SearchText {
    private static let fold: String.CompareOptions = [.diacriticInsensitive, .widthInsensitive, .caseInsensitive]
    private static let locale = Locale(identifier: "en_US_POSIX")

    /// Owner 2026-12-04: the part of a long verse around the searched words, so
    /// a keyword is never trimmed off the end of a result. An ellipsis shows
    /// where the verse was cut, before and after.
    static func snippet(_ text: String, _ query: String, before: Int = 45, after: Int = 95) -> String {
        let options: String.CompareOptions = [.caseInsensitive, .diacriticInsensitive, .widthInsensitive]
        var found: Range<String.Index>?
        for word in words(query) {
            guard let r = text.range(of: word, options: options) else { continue }
            if found == nil || r.lowerBound < found!.lowerBound { found = r }
        }
        guard let hit = found else { return text }
        let from = text.index(hit.lowerBound, offsetBy: -before, limitedBy: text.startIndex) ?? text.startIndex
        let to = text.index(hit.upperBound, offsetBy: after, limitedBy: text.endIndex) ?? text.endIndex
        var out = String(text[from..<to])
        // Cut at whole words, so the snippet never starts or ends mid-word.
        if from != text.startIndex, let space = out.firstIndex(of: " ") {
            out = String(out[out.index(after: space)...])
        }
        if to != text.endIndex, let space = out.lastIndex(of: " ") {
            out = String(out[..<space])
        }
        if from != text.startIndex { out = "…" + out }
        if to != text.endIndex { out = out + "…" }
        return out
    }


    /// One character as the search compares it. A ligature becomes its two
    /// letters; a paragraph mark, an italic bracket and a soft hyphen become a
    /// space; a hyphen or a dash joins the words either side of it; the printed
    /// apostrophes become the plain one.
    static func pieces(_ ch: Character) -> String {
        #if os(watchOS)
        let raw = String(ch)
        if raw.utf8.count == 1, let byte = raw.utf8.first {
            switch byte {
            case 65...90: return String(UnicodeScalar(byte + 32))
            case 91, 93: return " "
            case 45: return ""
            case 96: return "'"
            default: return raw
            }
        }
        #endif
        var out = ""
        for c in String(ch).folding(options: fold, locale: locale) {
            switch c {
            case "\u{00E6}", "\u{00C6}": out += "ae"
            case "[", "]", "\u{00B6}", "\u{00AD}": out += " "
            case "-", "\u{2010}", "\u{2011}", "\u{2012}", "\u{2013}", "\u{2014}": continue
            case "\u{2018}", "\u{2019}", "\u{02BC}", "`", "\u{00B4}": out += "'"
            default: out.append(c)
            }
        }
        return out
    }

    /// A whole line in the form the search compares it.
    static func normalized(_ text: String) -> String {
        // Most of the PCE corpus is ASCII. Avoid invoking Foundation's
        // Unicode folding once per letter on those verses. Keep the existing
        // character-by-character path for every non-ASCII line, including
        // ligatures, accented letters and printed punctuation.
        #if os(visionOS) || os(watchOS)
        if text.utf8.allSatisfy({ $0 < 128 }) {
            var bytes: [UInt8] = []
            bytes.reserveCapacity(text.utf8.count)
            for byte in text.utf8 {
                let value: UInt8
                switch byte {
                case 65...90: value = byte + 32 // Uppercase ASCII.
                case 91, 93: value = 32         // Italic brackets.
                case 45: continue               // Join hyphenated words.
                case 96: value = 39             // Printed apostrophe.
                default: value = byte
                }
                if value == 32, bytes.last == 32 { continue }
                bytes.append(value)
            }
            return String(decoding: bytes, as: UTF8.self)
        }
        #endif
        var out = ""
        out.reserveCapacity(text.count)
        for ch in text { out += pieces(ch) }
        while out.contains("  ") { out = out.replacingOccurrences(of: "  ", with: " ") }
        return out
    }

    /// The words a query asks for, in the same form.
    static func words(_ query: String) -> [String] {
        normalized(query)
            .split(whereSeparator: { !$0.isLetter && !$0.isNumber && $0 != "'" })
            .map(String.init)
            .filter { !$0.isEmpty }
    }

    /// Owner 2026-12-04: the modern spellings a reader types for the words the
    /// PCE prints with the ae ligature, and the printed spelling in the plain
    /// form above. The website carries the same list (LIGATURE_WORD_MAP in
    /// src/lib/bibleApi.js), so "Judea" finds "Judæa" on every platform.
    private static let ligatureSpellings: [String: String] = [
        "judea": "judaea",
        "enon": "aenon",
        "galilean": "galilaean",
        "galileans": "galilaeans",
        "thaddeus": "thaddaeus",
        "chaldeans": "chaldaeans",
    ]

    /// Owner 2026-12-04: whether the words are there. With whole words asked
    /// for, a hit only counts where it stands on its own, so "love" no longer
    /// finds "beloved" or "loveth".
    static func contains(_ haystack: String, _ needle: String, wholeWords: Bool) -> Bool {
        guard wholeWords else { return haystack.contains(needle) }
        func letterish(_ c: Character?) -> Bool {
            guard let c = c else { return false }
            return c.isLetter || c.isNumber || c == "'"
        }
        var from = haystack.startIndex
        while from < haystack.endIndex,
              let found = haystack.range(of: needle, range: from..<haystack.endIndex) {
            let before = found.lowerBound > haystack.startIndex
                ? haystack[haystack.index(before: found.lowerBound)] : nil
            let after = found.upperBound < haystack.endIndex ? haystack[found.upperBound] : nil
            if !letterish(before) && !letterish(after) { return true }
            from = haystack.index(after: found.lowerBound)
        }
        return false
    }

    /// Each word of the query with every spelling that counts as that word, so
    /// the search asks for a word rather than one way of spelling it.
    static func wordGroups(_ query: String) -> [[String]] {
        words(query).map { word in
            guard let printed = ligatureSpellings[word], printed != word else { return [word] }
            return [word, printed]
        }
    }
}

/// Owner 2026-12-04: which half of the Bible a search looks in.
enum TestamentScope: String, CaseIterable, Identifiable {
    case all, old, new
    var id: String { rawValue }
    var title: String {
        switch self {
        case .all: return "All"
        case .old: return "Old Testament"
        case .new: return "New Testament"
        }
    }
}

@MainActor
final class BibleSearch: ObservableObject {
    @Published var hits: [SearchHit] = []
    @Published var searching = false
    /// Owner 2026-12-04: which run is the current one. An older run finishing
    /// late used to clear the spinner the moment a new search began, so the
    /// spinner was only ever seen on the first search.
    private var runID = 0
    @Published var searched = false
    @Published var capped = false
    private var task: Task<Void, Never>?

    func run(_ query: String, books: [BookInfo], front: FrontMatter = FrontMatter(),
             wholeWords: Bool = false, scope: TestamentScope = .all,
             progressive: Bool = false) {
        task?.cancel()
        let groups = SearchText.wordGroups(query)
        // Owner 2026-12-04: which testaments to look in is settled here, before
        // the search leaves the main actor, so the books are filtered by a plain
        // flag inside the background pass.
        let wantOld = scope != .new
        let wantNew = scope != .old
        runID += 1
        let thisRun = runID
        guard !groups.isEmpty else { hits = []; searched = false; searching = false; return }
        searching = true
        searched = true
        hits = []
        task = Task.detached(priority: .userInitiated) { [weak self] in
            var found: [SearchHit] = []
            var publishedCount = 0
            var lastPublication = Date.distantPast
            func says(_ text: String) -> Bool {
                let plain = SearchText.normalized(text)
                return groups.allSatisfy { group in
                    group.contains { SearchText.contains(plain, $0, wholeWords: wholeWords) }
                }
            }
            // Owner 2026-12-04: every match is returned, not the first 150.
            for book in books {
                if Task.isCancelled { return }
                guard book.ot ? wantOld : wantNew else { continue }
                guard let chapters = BibleStore.load(book.abbr, as: [[Verse]].self) else { continue }
                for (index, chapter) in chapters.enumerated() {
                    if Task.isCancelled { return }
                    let number = index + 1
                    // Owner 2026-12-04: a Psalm's superscription is printed
                    // with the chapter, above verse 1, so the search reads it
                    // too and the result opens at verse 1.
                    if let sub = front.subscriptText(book.abbr, number), says(sub) {
                        found.append(SearchHit(place: Place(abbr: book.abbr, chapter: number, verse: 1),
                                               reference: "\(book.name) \(number)",
                                               text: sub.plainVerse,
                                               kind: .superscription))
                    }
                    for verse in chapter {
                        if says(verse.t) {
                            found.append(SearchHit(place: Place(abbr: book.abbr,
                                                                chapter: number,
                                                                verse: verse.n),
                                                   reference: "\(book.name) \(number):\(verse.n)",
                                                   text: verse.t.plainVerse))
                        }
                    }
                    // Owner 2026-12-04: a book's colophon closes its last
                    // chapter, so it is searched with that chapter and opens at
                    // the last verse, which the colophon sits under.
                    if let colophon = front.colophonText(book.abbr, number), says(colophon) {
                        found.append(SearchHit(place: Place(abbr: book.abbr,
                                                            chapter: number,
                                                            verse: chapter.last?.n),
                                               reference: "\(book.name) \(number)",
                                               text: colophon.plainVerse,
                                               kind: .colophon))
                    }
                }
                // A headset search can show its earliest matches while the
                // remaining books are scanned, without launching more searches
                // or marking the current run as finished.
                if progressive, found.count > publishedCount,
                   Date().timeIntervalSince(lastPublication) >= 0.20 {
                    if Task.isCancelled { return }
                    await self?.publishSearchProgress(found, run: thisRun)
                    publishedCount = found.count
                    lastPublication = Date()
                }
            }
            let result = found
            if Task.isCancelled { return }
            await self?.publishSearchResult(result, run: thisRun)
        }
    }
    private func publishSearchProgress(_ result: [SearchHit], run: Int) {
        guard runID == run, searching else { return }
        hits = result
    }

    private func publishSearchResult(_ result: [SearchHit], run: Int) {
        guard runID == run else { return }
        hits = result
        capped = false
        searching = false
    }
}

extension AttributedString {
    /// Owner 2026-12-04: marks the searched words inside a verse, so a result
    /// can still be seen once it is open in the reader. The verse keeps its own
    /// attributes, italics included.
    func marking(_ query: String) -> AttributedString {
        // Every spelling of the asked word is marked, so a result found through
        // the modern spelling shows the printed one standing out.
        let words = SearchText.wordGroups(query).flatMap { $0 }
        guard !words.isEmpty else { return self }
        var out = self
        let plain = String(self.characters)
        // The line in the form the search compares, with every letter
        // remembering the printed character it came from, so the mark lands on
        // the word itself even when a ligature was spelled out to compare it.
        var norm = ""
        var origin: [Int] = []
        for (index, ch) in plain.enumerated() {
            for c in SearchText.pieces(ch) {
                norm.append(c)
                origin.append(index)
            }
        }
        var marks: [Range<Int>] = []
        for word in words {
            var from = 0
            while from < norm.count,
                  let r = norm.range(of: word,
                                     range: norm.index(norm.startIndex, offsetBy: from)..<norm.endIndex) {
                let start = norm.distance(from: norm.startIndex, to: r.lowerBound)
                let end = norm.distance(from: norm.startIndex, to: r.upperBound)
                if end > start, start < origin.count, end <= origin.count {
                    marks.append(origin[start]..<(origin[end - 1] + 1))
                }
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

/// Shared Settings preview: always load the exact PCE passages from the bundled
/// Bible rather than maintain a second, manually transcribed text.
@MainActor
struct ReaderSettingsPreview: View {
    @EnvironmentObject private var store: BibleStore
    let size: CGFloat
    let face: ReaderFont
    var alignment: HorizontalAlignment = .leading

    private var passages: [(String, [Verse])] {
        [("1 Corinthians 15:1-4", store.verses("1CO", chapter: 15).filter { (1...4).contains($0.n) }),
         ("Romans 3:25", store.verses("ROM", chapter: 3).filter { $0.n == 25 })]
    }

    var body: some View {
        VStack(alignment: alignment, spacing: 16) {
            ForEach(Array(passages.enumerated()), id: \.offset) { _, passage in
                VStack(alignment: alignment, spacing: 8) {
                    ForEach(passage.1) { verse in
                        Text(AttributedString.verse(verse.t, size: size, face: face))
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    Text("- " + passage.0)
                        .font(face.font(size, bold: true))
                        .foregroundStyle(.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: Alignment(horizontal: alignment, vertical: .center))
                .accessibilityElement(children: .combine)
            }
        }
        .frame(maxWidth: .infinity, alignment: Alignment(horizontal: alignment, vertical: .center))
    }
}
