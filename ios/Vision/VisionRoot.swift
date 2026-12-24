import SwiftUI
import UIKit

/// visionOS reader. It shares the phone's Bible data, models and store with the
/// watch app (Models.swift, BibleStore.swift, SpeechController.swift) and adds a
/// window-sized reading layout: a book list on the left, the chapter on the
/// right, with the superscription, colophon, end marker and title pages drawn
/// the same way the phone draws them.
struct VisionRoot: View {
    @Environment(\.readerScale) private var readerScale
    @EnvironmentObject var store: BibleStore
    @State private var place = Place(abbr: "GEN", chapter: 1)
    @State private var book: BookInfo?
    @State private var page: VisionPage?
    private func openMenu(_ item: VisionPage) {
        guard page != item else { return }
        // Light menu pages need no artificial intermediate layout pass.
        withTransaction(Transaction(animation: nil)) { page = item }
    }

    private func chooseBook(_ selected: BookInfo) {
        withTransaction(Transaction(animation: nil)) {
            page = nil
            testament = nil
            testamentCarry = false
            carryOnOpen = false
            book = selected
        }
    }

    private func navigationLabel(_ title: String) -> some View {
        Text(title)
            .visionAppFont(17)
            .lineLimit(2)
            .minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity, minHeight: 28 * ReaderType.controlScale(readerScale), alignment: .leading)
    }

    /// Owner 2026-12-05: a testament title page opens in the reading column
    /// rather than over it, so it is a page of the app and not a popup.
    @State private var testament: String?
    /// Owner 2026-12-05: set when a title page sends the reading into the chapter
    /// it opens; the reader takes it once and clears it.
    @State private var carryOnOpen = false
    /// Owner 2026-12-05: a title page reached from the end of Malachi reads
    /// itself, the way the page's own Read aloud does, lighting and following
    /// each line. Opened by hand it did nothing but stand there.
    @State private var testamentCarry = false

    var body: some View {
        // A fixed sidebar is deliberate here. NavigationSplitView automatically
        // hides its sidebar at narrower visionOS window sizes, which made the
        // entire book list disappear when the reader resized the window.
        NavigationStack {
            HStack(alignment: .top, spacing: 0) {
                VStack(spacing: 0) {
                    List {
                        // Keep menu actions above the books so they are found first.
                        Section {
                            Button { openMenu(.gospel) } label: {
                                navigationLabel("Gospel")
                            }
                            .keyboardShortcut("g", modifiers: .command)
                            Button { openMenu(.resources) } label: {
                                navigationLabel("Resources")
                            }
                            .keyboardShortcut("r", modifiers: .command)
                            Button { openMenu(.search) } label: {
                                navigationLabel("Search")
                            }
                            .keyboardShortcut("f", modifiers: .command)
                            Button { openMenu(.about) } label: {
                                navigationLabel("About")
                            }
                            .keyboardShortcut("i", modifiers: .command)
                            Button { openMenu(.settings) } label: {
                                navigationLabel("Settings")
                            }
                            .keyboardShortcut(",", modifiers: .command)
                        } header: {
                            Text("Menu").visionAppFont(15, bold: true)
                        }
                        Section {
                            Button { page = nil; book = nil; testamentCarry = false; carryOnOpen = false; testament = "old" } label: {
                                Text("Title Page").visionAppFont(17)
                            }
                            ForEach(store.books.filter { $0.ot }) { b in
                                Button { chooseBook(b) } label: {
                                    navigationLabel(b.name)
                                }
                            }
                        } header: {
                            Text("Old Testament").visionAppFont(15, bold: true)
                        }
                        Section {
                            Button { page = nil; book = nil; testamentCarry = false; carryOnOpen = false; testament = "new" } label: {
                                Text("Title Page").visionAppFont(17)
                            }
                            ForEach(store.books.filter { !$0.ot }) { b in
                                Button { chooseBook(b) } label: {
                                    navigationLabel(b.name)
                                }
                            }
                        } header: {
                            Text("New Testament").visionAppFont(15, bold: true)
                        }
                    }
                    .scrollIndicators(.visible)
                }
                .frame(width: 280)
                Divider()
                Group {
                    if page == nil {
                    Group {
                    if let book {
                        VisionChapterPicker(book: book, open: { picked in
                            place = picked
                            testament = nil
                            testamentCarry = false
                            carryOnOpen = false
                            self.book = nil
                        }, close: { self.book = nil })
                        .id(book.abbr)
                        .transition(.identity)
                    } else if let key = testament {
                        VisionTestamentView(key: key,
                                            menuOpen: page != nil,
                                            carryOn: testamentCarry,
                                            carryDone: { testamentCarry = false },
                                            close: { testament = nil },
                                            open: { picked, autoplay in
                                                testament = nil
                                                book = nil
                                                place = picked
                                                carryOnOpen = autoplay
                                            })
                        .transition(.identity)
                    } else {
                        VisionReader(place: place,
                                     menuOpen: page != nil,
                                     chapters: { abbr in
                                         if let selected = store.book(abbr) { chooseBook(selected) }
                                     },
                                     openTestament: { key in
                                         testament = key == "old" ? "old" : "new"
                                         testamentCarry = true
                                     },
                                     showTestament: { key in
                                         testamentCarry = false
                                         carryOnOpen = false
                                         testament = key == "old" ? "old" : "new"
                                     },
                                     carryOn: carryOnOpen,
                                     carryDone: { carryOnOpen = false })
                            .id(place.abbr + "-" + String(place.chapter))
                            .transition(.identity)
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .animation(nil, value: book?.abbr)
                .animation(nil, value: testament)
                    .transition(.identity)
                    } else if let item = page {
                        VStack(spacing: 0) {
                            if item != .search {
                                VisionMenuPageHeader(title: item.title) {
                                    withTransaction(Transaction(animation: nil)) { page = nil }
                                }
                            }
                            Group {
                                switch item {
                                case .search: VisionSearchView(done: {
                                    withTransaction(Transaction(animation: nil)) { page = nil }
                                }) { picked in
                                    withTransaction(Transaction(animation: nil)) {
                                        page = nil
                                        book = nil
                                        testament = nil
                                        place = picked
                                    }
                                }
                                case .gospel: VisionGospelView()
                                case .resources: VisionResourcesView()
                                case .about: VisionAboutView()
                                case .settings: VisionSettingsView()
                                }
                            }
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                        }
                        // Each menu has separate page state, but exactly the
                        // same fixed title and Done placement.
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .id(item)
                        .transition(.identity)
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .clipped()
                .animation(nil, value: page)

            }
            .navigationTitle("KJB Reader")

        }
        // Keep enough width for both the permanent book list and reading page.
        .frame(minWidth: 960, minHeight: 640)

    }
}

private struct VisionLoading: View {
    let message: String

    var body: some View {
        VStack(spacing: 12) {
            ProgressView()
            Text(message).visionAppFont(16, bold: true)
        }
        .padding(24)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 16))
        .allowsHitTesting(false)
    }
}

/// One fixed header for every main-menu page, outside its scrolling content.
private struct VisionMenuPageHeader: View {
    let title: String
    var showsDone = true
    let done: () -> Void

    var body: some View {
        ZStack {
            Text(title)
                .visionAppFont(24, bold: true)
                .frame(maxWidth: .infinity, alignment: .center)
                .accessibilityAddTraits(.isHeader)
            if showsDone {
                HStack {
                    Spacer()
                    Button("Done", action: done)
                        .buttonStyle(.bordered)
                }
            }
        }
        .frame(minHeight: 48)
        .padding(.horizontal, 24)
        .padding(.vertical, 12)
    }
}

/// Owner 2026-12-05: one page for everything that changes how the text looks and
/// sounds, so the bar can stay small. Each choice applies as it is made, because
/// every control writes the same stored setting the reader reads.
struct VisionSettingsView: View {
    @Environment(\.readerScale) private var readerScale
    private var uiScale: CGFloat { ReaderType.controlScale(readerScale) }
    @AppStorage(Pref.fontStep) private var fontStep = 0
    @AppStorage(Pref.face) private var faceRaw = ""
    @AppStorage(Pref.speed) private var speed = 1
    @AppStorage(Pref.continueOn) private var continueOn = true

    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 26 * uiScale) {

                VStack(alignment: .leading, spacing: 6) {
                    Label("App size", systemImage: "textformat.size").visionAppFont(20, bold: true)
                    HStack(spacing: 16) {
                        Button { fontStep = max(-2, fontStep - 1) } label: {
                            disc("A−")
                        }
                        .buttonStyle(.plain)
                        .hoverEffect(HoverEffect.highlight)
                        .disabled(fontStep <= -2)
                        .accessibilityLabel("Decrease app size")
                        Button { fontStep = min(6, fontStep + 1) } label: {
                            disc("A+")
                        }
                        .buttonStyle(.plain)
                        .hoverEffect(.highlight)
                        .disabled(fontStep >= 6)
                        .saturation(fontStep >= 6 ? 0 : 1)
                        .opacity(fontStep >= 6 ? 0.45 : 1)
                        .accessibilityLabel("Increase app size")
                        Text("App size \(fontStep + 3) of 9")
                            .visionAppFont(16)
                            .foregroundStyle(.secondary)
                    }
                }
                .modifier(VisionSettingsGroup())

                VStack(alignment: .leading, spacing: 10) {
                    Label("Typeface", systemImage: "textformat").visionAppFont(20, bold: true)
                    ForEach(ReaderFont.allCases) { option in
                        let selected = option == face
                        Button { faceRaw = option.rawValue } label: {
                            HStack(alignment: .firstTextBaseline, spacing: 12) {
                                VStack(alignment: .leading, spacing: 4) {
                                    HStack(spacing: 10) {
                                        Text(option.label)
                                            .font(option.font(23, bold: true))
                                        if selected {
                                            Label("Selected", systemImage: "checkmark.circle.fill")
                                                .labelStyle(.titleAndIcon)
                                                .visionAppFont(15, bold: true)
                                                .padding(.horizontal, 10)
                                                .padding(.vertical, 5)
                                                .background(Color.primary.opacity(0.14), in: Capsule())
                                                .accessibilityHidden(true)
                                        }
                                    }
                                    ForEach(option.note.components(separatedBy: ", "), id: \.self) { point in
                                        HStack(alignment: .firstTextBaseline, spacing: 5) {
                                            Text("•").accessibilityHidden(true)
                                            Text(point.prefix(1).uppercased() + String(point.dropFirst()))
                                                .fixedSize(horizontal: false, vertical: true)
                                        }
                                    }
                                        .font(option.font(15))
                                        .foregroundStyle(.secondary)
                                }
                                Spacer(minLength: 0)
                            }
                            .padding(.horizontal, 14)
                            .padding(.vertical, 8)
                            .visionTap()
                            .modifier(VisionSettingsControl(selected: selected, radius: 14))
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(selected ? .isSelected : [])
                    }
                }
                .modifier(VisionSettingsGroup())

                VStack(alignment: .leading, spacing: 8) {
                    Label("Preview", systemImage: "eye").visionAppFont(20, bold: true)
                    VisionSettingsPreview(size: 20 * ReaderType.scale(fontStep), face: face)
                }
                .modifier(VisionSettingsGroup())

                VStack(alignment: .leading, spacing: 6) {
                    Label("Reading speed", systemImage: "speedometer").visionAppFont(20, bold: true)
                    HStack(spacing: 10) {
                        ForEach(1...4, id: \.self) { step in
                            Button { speed = step } label: {
                                VStack(spacing: 5) {
                                    Text("\(step)")
                                        .visionAppFont(18, bold: true)
                                    Text(speedName(step))
                                        .visionAppFont(14)
                                        .lineLimit(1)
                                        .minimumScaleFactor(0.65)
                                }
                                .padding(.horizontal, 8)
                                .frame(maxWidth: .infinity, minHeight: max(52, 52 * uiScale))
                                .modifier(VisionSettingsControl(selected: step == min(4, max(1, speed)), radius: 10))
                            }
                            .buttonStyle(.plain)
                            .hoverEffect(.highlight)
                            .accessibilityLabel("Speed \(step), \(speedName(step))")
                            .accessibilityAddTraits(step == min(4, max(1, speed)) ? .isSelected : [])
                        }
                    }
                }
                .modifier(VisionSettingsGroup())

                Button { continueOn.toggle() } label: {
                    HStack(spacing: 12) {
                        Label("Continue to next chapter", systemImage: continueOn ? "play.rectangle.fill" : "play.rectangle")
                            .visionAppFont(20, bold: true)
                        Spacer(minLength: 12)
                        Text(continueOn ? "On" : "Off")
                            .visionAppFont(17, bold: true)
                        ZStack {
                            if continueOn {
                                Circle().fill(Color.white)
                                Image(systemName: "checkmark")
                                    .font(.system(size: 19 * uiScale, weight: .heavy))
                                    .foregroundStyle(Color.black)
                            } else {
                                Circle().strokeBorder(Color.white.opacity(0.85), lineWidth: 2)
                            }
                        }
                        .frame(width: 32 * uiScale, height: 32 * uiScale)
                        .accessibilityHidden(true)
                    }
                    .padding(18)
                    .visionTap()
                    .modifier(VisionSettingsControl(selected: continueOn, radius: 18))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Continue to next chapter")
                .accessibilityValue(continueOn ? "On" : "Off")
            }
            .padding(28)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .scrollIndicators(.visible)
        .onAppear { speed = min(4, max(1, speed)) }
    }

    private func speedName(_ step: Int) -> String {
        ["Normal", "Fast", "Faster", "Fastest"][min(4, max(1, step)) - 1]
    }

    private func disc(_ label: String) -> some View {
        Text(label)
            .visionAppFont(17, bold: true)
            .frame(width: 44 * uiScale, height: max(44, 44 * uiScale))
            .modifier(VisionSettingsControl(radius: 10))
    }
}

/// Read the preview from the cached Bible data instead of synchronously
/// decoding two books on the main actor as Settings opens.
private struct VisionSettingsPreview: View {
    let size: CGFloat
    let face: ReaderFont
    @State private var first: [Verse] = []
    @State private var second: [Verse] = []

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            if first.isEmpty && second.isEmpty {
                ProgressView().frame(maxWidth: .infinity)
            }
            ForEach(Array([("1 Corinthians 15:1-4", first), ("Romans 3:25", second)].enumerated()), id: \.offset) { _, passage in
                if !passage.1.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        ForEach(passage.1) { verse in
                            Text(AttributedString.verse(verse.t, size: size, face: face))
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        Text("- " + passage.0).font(face.font(size, bold: true))
                            .foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
        .task {
            async let corinthians = VisionBibleLoader.shared.verses("1CO", chapter: 15)
            async let romans = VisionBibleLoader.shared.verses("ROM", chapter: 3)
            let (a, b) = await (corinthians, romans)
            guard !Task.isCancelled else { return }
            first = a.filter { (1...4).contains($0.n) }
            second = b.filter { $0.n == 25 }
        }
    }
}

private struct VisionSettingsGroup: ViewModifier {
    @Environment(\.readerScale) private var readerScale
    func body(content: Content) -> some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(18 * ReaderType.controlScale(readerScale))
            .background(Color.primary.opacity(0.07), in: RoundedRectangle(cornerRadius: 18))
    }
}

/// Persistent outlines distinguish interactive settings from their group
/// backgrounds. The outline never intercepts a gaze/pinch.
private struct VisionSettingsControl: ViewModifier {
    var selected = false
    let radius: CGFloat

    func body(content: Content) -> some View {
        content
            .background(selected ? Color.accentColor.opacity(0.22) : Color.primary.opacity(0.045),
                        in: RoundedRectangle(cornerRadius: radius))
            .overlay {
                RoundedRectangle(cornerRadius: radius)
                    .strokeBorder(Color.white.opacity(selected ? 0.95 : 0.55),
                                  lineWidth: selected ? 2.5 : 1.5)
                    .allowsHitTesting(false)
            }
            .contentShape(RoundedRectangle(cornerRadius: radius))
    }
}

private struct VisionSearchField: View {
    @ObservedObject var draft: VisionSearchDraft
    @Binding var keyboardVisible: Bool

    var body: some View {
        // A button, not a native text field: the only editor is our keyboard.
        Button {
            keyboardVisible = true
        } label: {
            HStack(spacing: 12) {
                Text(draft.query.isEmpty ? "Search the King James Bible" : draft.query)
                    .visionAppFont(17)
                    .foregroundStyle(Color.primary)
                    .lineLimit(1)
                    .truncationMode(.head)
                Spacer(minLength: 0)
                Image(systemName: "keyboard")
                    .foregroundStyle(Color.primary)
            }
            .padding(.horizontal, 14)
            .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
            .contentShape(RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .hoverEffect(.highlight)
        .accessibilityLabel("Search the King James Bible")
        .accessibilityValue(draft.query)
        .accessibilityHint("Opens the in-app keyboard")
        .overlay {
            RoundedRectangle(cornerRadius: 12)
                .strokeBorder(Color.primary.opacity(0.85), lineWidth: 2)
                .allowsHitTesting(false)
        }
        .padding(.horizontal, 24)
        .padding(.vertical, 8)
    }
}

/// A large keyboard contained within the search page, over the results
/// and beneath the filters. No native text focus is created in this mode.
private struct VisionSearchKeyboard: View {
    @ObservedObject var draft: VisionSearchDraft
    @Environment(\.readerFace) private var readerFace
    @Environment(\.readerScale) private var readerScale
    let submit: () -> Void
    let hide: () -> Void
    let size: CGSize
    @State private var uppercase = false
    @State private var symbols = false

    private var layout: VisionKeyboardLayout {
        VisionKeyboardLayout(width: Double(size.width), height: Double(size.height))
    }
    private var keyHeight: CGFloat { CGFloat(layout.keyHeight) }
    private var keyFont: CGFloat { CGFloat(layout.keyFont) }
    private var actionFont: CGFloat { CGFloat(layout.actionFont) }

    private var rows: [[String]] {
        symbols
            ? ["1234567890", "@#&()-+!?",
               ".,:;'’/"].map { $0.map(String.init) }
            : ["qwertyuiop", "asdfghjkl", "zxcvbnm"].map { $0.map(String.init) }
    }

    var body: some View {
        VStack(spacing: CGFloat(layout.spacing)) {
            letterRow(rows[0])
            letterRow(rows[1])
                .padding(.horizontal, 20)
            HStack(spacing: 6) {
                Button {
                    if !symbols { uppercase.toggle() }
                } label: {
                    Image(systemName: uppercase ? "shift.fill" : "shift")
                        .frame(maxWidth: .infinity)
                        .frame(height: keyHeight)
                }
                .buttonStyle(VisionSearchKeyStyle())
                .disabled(symbols)
                .accessibilityLabel("Shift")
                .accessibilityValue(uppercase ? "On" : "Off")
                ForEach(rows[2], id: \.self) { key in
                    letterKey(key)
                }
                Button {
                    draft.deleteLast()
                } label: {
                    Image(systemName: "delete.left")
                        .font(.system(size: 28, weight: .semibold))
                        .frame(maxWidth: .infinity)
                        .frame(height: keyHeight)
                }
                .buttonStyle(VisionSearchKeyStyle())
                .accessibilityLabel("Delete")
                .disabled(draft.query.isEmpty)
            }
            HStack(spacing: 8) {
                Button { symbols.toggle() } label: {
                    Text(symbols ? "ABC" : "123")
                        .frame(minWidth: 64)
                        .frame(height: keyHeight)
                }
                .buttonStyle(VisionSearchKeyStyle())
                Button { draft.clear() } label: {
                    Text("Clear")
                        .frame(minWidth: 72)
                        .frame(height: keyHeight)
                }
                .buttonStyle(VisionSearchKeyStyle())
                .disabled(draft.query.isEmpty)
                Button {
                    draft.append(" ")
                } label: {
                    Text("Space")
                        .frame(maxWidth: .infinity)
                        .frame(height: keyHeight)
                }
                .buttonStyle(VisionSearchKeyStyle())
                Button(action: submit) {
                    Label("Search", systemImage: "magnifyingglass")
                        .padding(.horizontal, 18)
                        .frame(height: keyHeight)
                }
                .buttonStyle(VisionSearchKeyStyle(prominent: true))
                .disabled(!draft.canSubmit)
                Button(action: hide) {
                    Image(systemName: "keyboard.chevron.compact.down")
                        .frame(width: 56, height: keyHeight)
                }
                .buttonStyle(VisionSearchKeyStyle())
                .accessibilityLabel("Hide keyboard")
            }
        }
        .font(readerFace.font(actionFont * readerScale))
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .padding(CGFloat(layout.padding))
        .frame(width: size.width, height: size.height)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 24))
        .overlay {
            RoundedRectangle(cornerRadius: 24)
                .strokeBorder(Color.primary.opacity(0.3), lineWidth: 1)
                .allowsHitTesting(false)
        }
    }

    private func letterRow(_ row: [String]) -> some View {
        HStack(spacing: 6) {
            ForEach(row, id: \.self) { key in
                letterKey(key)
            }
        }
    }

    private func letterKey(_ key: String) -> some View {
        let character = uppercase && !symbols ? key.uppercased() : key
        return Button {
            draft.append(character)
            if uppercase && !symbols { uppercase = false }
        } label: {
            Text(character)
                .font(readerFace.font(keyFont * readerScale))
                .lineLimit(1)
                .minimumScaleFactor(0.65)
                .frame(maxWidth: .infinity)
                .frame(height: keyHeight)
        }
        .buttonStyle(VisionSearchKeyStyle())
    }
}

// Predictable key sizes rather than the system button's additional horizontal
// padding, so ten keys remain comfortably tappable even in a resized window.
private struct VisionSearchKeyStyle: ButtonStyle {
    var prominent = false
    @Environment(\.isEnabled) private var enabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundStyle(prominent ? Color.white : Color.primary)
            .background(
                prominent
                    ? Color.accentColor.opacity(configuration.isPressed ? 0.7 : 1)
                    : Color.primary.opacity(configuration.isPressed ? 0.24 : 0.12),
                in: RoundedRectangle(cornerRadius: 12)
            )
            .contentShape(RoundedRectangle(cornerRadius: 12))
            .hoverEffect(.highlight)
            .opacity(enabled ? 1 : 0.45)
    }
}

// Keep result changes out of the editable search field's view hierarchy.
// A lazy scroll view formats only results near the viewport and avoids
// List row-focus or selection recognisers competing with keyboard input.
private struct VisionSearchResults: View {
    @ObservedObject var search: BibleSearch
    let submittedQuery: String

    var body: some View {
        Group {
            if search.searching {
                VisionLoading(message: "Searching…")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                VStack(spacing: 0) {
                    if search.searched {
                        Text(search.hits.count == 1 ? "1 result" : "\(search.hits.count) results")
                            .visionAppFont(13, bold: true)
                            .foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.horizontal, 24)
                            .padding(.vertical, 10)
                        Divider()
                    }
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if search.searched && search.hits.isEmpty {
                    Text("Nothing found")
                        .foregroundStyle(.secondary)
                        .padding(.vertical, 12)
                }
                ForEach(search.hits) { hit in
                    VisionSearchResultRow(hit: hit, query: submittedQuery)
                        .equatable()
                    Divider()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24)
        }
        .scrollIndicators(.visible)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

private struct VisionSearchResultRow: View, Equatable {
    let hit: SearchHit
    let query: String

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(hit.reference)
                .visionAppFont(15, bold: true)
                .foregroundStyle(.primary)
            if let note = hit.note {
                Text(note)
                    .visionAppFont(12)
                    .foregroundStyle(.secondary)
            }
            Text(AttributedString.marked(hit.text, query))
                .visionAppFont(15)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 14)
        .padding(.horizontal, 12)
        .background {
            RoundedRectangle(cornerRadius: 10)
                .fill(Color.primary.opacity(0.035))
        }
        .overlay {
            RoundedRectangle(cornerRadius: 10)
                .strokeBorder(Color.primary.opacity(0.14), lineWidth: 1)
        }
        .padding(.vertical, 4)
    }
}

/// Owner 2026-12-04: search in the headset, the same engine the television uses.
@MainActor
struct VisionSearchView: View {
    @EnvironmentObject private var store: BibleStore
    // Hold a stable engine without subscribing the parent/editor to every
    // progress or result publication. Only VisionSearchResults observes it.
    @State private var search = BibleSearch()
    @State private var submittedQuery = ""
    @State private var draft = VisionSearchDraft()
    @State private var keyboardVisible = false
    @AppStorage(Pref.search) private var lastSearch = ""
    let done: () -> Void
    let open: (Place) -> Void
    /// Owner 2026-12-04: the verse opens inside the results, so Back to Search
    /// returns to them rather than closing the whole sheet.
    @State private var opened: Place?
    /// Owner 2026-12-04: whole words only, and which testament to look in.
    @State private var wholeWords = false
    @State private var scope: TestamentScope = .all

    var body: some View {
        VStack(spacing: 0) {
            VisionMenuPageHeader(title: "Search", done: done)
            Group {
                    VStack(spacing: 0) {
                        VisionSearchField(draft: draft, keyboardVisible: $keyboardVisible)
                        VStack(alignment: .leading, spacing: 8) {
                            Picker("Testament", selection: $scope) {
                                ForEach(TestamentScope.allCases) { option in
                                    Text(option.title).tag(option)
                                }
                            }
                            .pickerStyle(.segmented)
                            .frame(minHeight: 44)
                            .onChange(of: scope) { _, _ in rerun() }
                            Toggle("Whole words", isOn: $wholeWords)
                                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                                .contentShape(Rectangle())
                                .onChange(of: wholeWords) { _, _ in rerun() }
                        }
                        .padding(.horizontal, 24)
                        // Avoid laying out and observing a hidden results list
                        // while its space is occupied by the in-app keyboard.
                        Group {
                            if keyboardVisible {
                                GeometryReader { geometry in
                                    VisionSearchKeyboard(draft: draft,
                                                         submit: submitDraft,
                                                         hide: { keyboardVisible = false },
                                                         size: geometry.size)
                                }
                            } else {
                                VisionSearchResults(search: search, submittedQuery: submittedQuery)
                            }
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onDisappear {
            // Page switches discard both the unsubmitted draft and the
            // submitted term/results, and cancel any in-flight search.
            keyboardVisible = false
            draft.clear()
            submittedQuery = ""
            search.run("", books: [])
            lastSearch = ""
        }
    }

    private func submitDraft() {
        let query = draft.submittedQuery
        keyboardVisible = false
        run(query)
    }

    private func run(_ query: String) {
        submittedQuery = query
        lastSearch = query
        search.run(query, books: store.books, front: store.front,
                   wholeWords: wholeWords, scope: scope, progressive: false)
    }

    /// A change of option searches again, so the list matches the options
    /// without the reader having to type the words a second time.
    private func rerun() {
        guard !submittedQuery.isEmpty else { return }
        run(submittedQuery)
    }
}

private struct VisionPlayerTarget: ViewModifier {
    @Environment(\.readerScale) private var readerScale
    func body(content: Content) -> some View {
        content.frame(width: 44, height: max(44, 44 * ReaderType.controlScale(readerScale)))
    }
}

private extension View {
    func visionPlayerStyle() -> some View {
        self
            .buttonStyle(.automatic)
            .visionAppFont(17)
            .padding(.horizontal, 16)
            .padding(.vertical, 7)
            .background(.ultraThinMaterial, in: Capsule())
            .padding(.top, 2)
            .padding(.bottom, 4)
    }

    /// Owner 2026-12-04: every control in the bar is a 44pt target with a visible
    /// disc, so the pinch lands on the button it is aimed at.
    func barText(_ label: String) -> some View {
        Text(label).visionAppFont(17, bold: true)
            .modifier(VisionPlayerTarget())
            .contentShape(Rectangle())
    }

    func barIcon(_ name: String) -> some View {
        Image(systemName: name)
            .visionAppFont(17, bold: true)
            .modifier(VisionPlayerTarget())
            .contentShape(Rectangle())
    }
}


/// The testament title page: the front matter printed before Genesis and before
/// Matthew, read aloud line by line and followed as it is read.
struct VisionTestamentView: View {
    let key: String
    var menuOpen = false
    /// Owner 2026-12-05: whether the reading was handed to this page.
    var carryOn: Bool = false
    var carryDone: () -> Void = {}
    let close: () -> Void
    let open: (Place, Bool) -> Void
    @EnvironmentObject var store: BibleStore
    @EnvironmentObject var speech: SpeechController
    @AppStorage(Pref.fontStep) private var fontStep = 0
    @AppStorage(Pref.face) private var faceRaw = ""
    @AppStorage(Pref.speed) private var speed = 1
    @AppStorage(Pref.continueOn) private var continueOn = true

    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }
    private var lines: [String] { store.front.testamentLines(key) }

    // Keep spoken cue indexes identical to the Watch title page. Empty source
    // rows are layout spacing only; they must not shift the highlighted line.
    private var visibleLines: [String] {
        lines.map { $0.replacingOccurrences(of: "¶", with: "").trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
    }

    private var first: Place { Place(abbr: key == "old" ? "GEN" : "MAT", chapter: 1) }

    /// Distinguish the printed title-page blocks without changing their text.
    private func sectionGapBefore(_ index: Int) -> CGFloat {
        let starts = key == "old" ? [2, 4, 7, 8] : [2, 5, 8]
        return starts.contains(index) ? 30 : (index == 0 ? 0 : 8)
    }

    var body: some View {
        ScrollViewReader { proxy in
        VStack(spacing: 0) {
            titleControls
            if let error = speech.visionPlaybackError {
                Text(error)
                    .visionAppFont(14)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 16)
                    .padding(.bottom, 4)
            }
            GeometryReader { viewport in
                ScrollView {
                    VStack(spacing: 0) {
                        ForEach(Array(visibleLines.enumerated()), id: \.offset) { index, line in
                            Text(AttributedString.verse(line,
                                                              size: 20 * ReaderType.scale(fontStep),
                                                              face: face))
                                .multilineTextAlignment(.center)
                                .fixedSize(horizontal: false, vertical: true)
                                .frame(maxWidth: .infinity)
                                .background(
                                    RoundedRectangle(cornerRadius: 6)
                                        .fill(speech.spoken == .frontLine(index)
                                              ? Color.accentColor.opacity(0.28) : Color.clear)
                                )
                                .padding(.top, sectionGapBefore(index))
                                .id(index)
                        }
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.horizontal, 24)
                    .padding(.vertical, 24)
                    // Centre the entire printed block in the available reading
                    // space, below the fixed player. If a larger app size or
                    // smaller window needs more room, keep it fully scrollable.
                    .frame(minHeight: max(0, viewport.size.height), alignment: .center)
                }
                .scrollIndicators(.visible)
            }
            .onChange(of: speech.spoken) { _, spoken in
                guard !speech.paused, case .frontLine(let index) = spoken else { return }
                proxy.scrollTo(index)
            }
            .onChange(of: speech.playing) { _, playing in
                if playing, case .frontLine(let index) = speech.spoken { proxy.scrollTo(index) }
            }
        }
        }
        .navigationTitle("Title Page")
        .onChange(of: speed) { _, value in speech.setVisionSpeed(value) }
        // Owner 2026-12-05: a page the reading was handed to speaks its own
        // lines, so each line lights and is followed as it is said.
        .task {
            guard carryOn else { return }
            carryDone()
            await Task.yield()
            guard !Task.isCancelled, !speech.active else { return }
            read()
        }
        .onChange(of: menuOpen) { _, opened in

            if opened { speech.pauseForVisionMenu() }

        }

        .onDisappear { speech.stop() }
    }

    private var titleControls: some View {
        HStack(spacing: 10) {
            Button {
                speech.stop()
                open(Place(abbr: "MAL", chapter: 4), false)
            } label: { barIcon("chevron.left") }
                .disabled(key == "old")
                .help("Previous chapter")
            Button { read() } label: { barIcon(speech.playing ? "pause.fill" : "play.fill") }
                .help(speech.playing ? "Pause" : "Play")
            Button { speech.stop() } label: { barIcon("stop.fill") }
                .disabled(!speech.active)
                .foregroundStyle(speech.active ? Color.primary : Color.gray)
                .opacity(speech.active ? 1 : 0.45)
                .help("Stop")
            Button { speech.stop(); open(first, false) } label: { barIcon("chevron.right") }
                .help("Next chapter")
            Divider().frame(height: 16)
            Button { fontStep = max(-2, fontStep - 1) } label: { barText("A−") }
                .disabled(fontStep <= -2)
            Button { fontStep = min(6, fontStep + 1) } label: { barText("A+") }
                .disabled(fontStep >= 6)
                .saturation(fontStep >= 6 ? 0 : 1)
                .opacity(fontStep >= 6 ? 0.45 : 1)
            Button {
                let all = ReaderFont.allCases
                if let at = all.firstIndex(of: face) { faceRaw = all[(at + 1) % all.count].rawValue }
            } label: { barIcon("textformat") }
            Button { speed = speed >= 4 ? 1 : speed + 1 } label: {
                Label("\(speed)", systemImage: "speedometer")
                    .visionAppFont(15, bold: true)
                    .frame(minWidth: 64, minHeight: 44)
                    .contentShape(Rectangle())
            }
            .help("Speed: \(speed) of 4")
            Divider().frame(height: 16)
            Button { continueOn.toggle() } label: {
                barIcon(continueOn ? "play.rectangle.fill" : "play.rectangle")
            }
            .help(continueOn ? "Continue ON" : "Continue OFF")
            .accessibilityLabel("Continue to first chapter")
            .accessibilityValue(continueOn ? "On" : "Off")
            .accessibilityAddTraits(continueOn ? .isSelected : [])
        }
        .visionPlayerStyle()
    }

    private func read() {
        // A paused title-page reading is still active; resume it instead of
        // stopping and restarting the page from its first line.
        if speech.active { speech.toggle(); return }
        speech.read(lines: visibleLines, speed: speed, numbered: true) {
            guard (UserDefaults.standard.object(forKey: Pref.continueOn) as? Bool ?? true) else { return }
            close()
            open(first, true)
        }
    }
}

/// The extra pages beside the Bible itself.
enum VisionPage: String, Identifiable, Hashable {
    case gospel, search, resources, about
    /// Owner 2026-12-05: one place for the size, the typeface and the pace.
    case settings
    var id: String { rawValue }

    var title: String {
        switch self {
        case .gospel: return "The Gospel"
        case .resources: return "Resources"
        case .search: return "Search"
        case .about: return "About KJB Reader"
        case .settings: return "Settings"
        }
    }
}

struct VisionChapterPicker: View {
    @Environment(\.readerScale) private var readerScale
    private var uiScale: CGFloat { ReaderType.controlScale(readerScale) }
    let book: BookInfo
    let open: (Place) -> Void
    /// Owner 2026-12-04: a way back to the page being read, so the picker is not
    /// a one-way door.
    let close: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            // Like the reader and all menu pages, the chapter selector has
            // a fixed header outside its scrolling content.
            VStack(spacing: 8) {
                Text(book.fullName)
                    .visionAppFont(22, bold: true)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity)
                    .accessibilityAddTraits(.isHeader)
                Text("Choose a chapter")
                    .visionAppFont(15)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 16)

            ScrollView {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 64 * uiScale), spacing: 10 * uiScale)], spacing: 10 * uiScale) {
                    ForEach(1...max(book.chapters, 1), id: \.self) { chapter in
                        Button { open(Place(abbr: book.abbr, chapter: chapter)) } label: {
                            Text("\(chapter)")
                                .visionAppFont(17, bold: true)
                                .lineLimit(1)
                                .minimumScaleFactor(0.7)
                        }
                        .buttonStyle(.bordered)
                        .frame(maxWidth: .infinity, minHeight: max(44, 44 * uiScale))
                        .contentShape(Rectangle())
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
            }
            .scrollIndicators(.visible)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .navigationTitle(book.name)
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button { close() } label: { Label("Back to reading", systemImage: "chevron.left").visionAppFont(17) }
            }
        }
    }
}

struct VisionReader: View {
    @EnvironmentObject var store: BibleStore
    @EnvironmentObject var speech: SpeechController
    @State var place: Place
    var menuOpen = false
    @AppStorage(Pref.fontStep) private var fontStep = 0
    // Owner 2026-12-04: the chosen typeface, the accessibility faces included.
    @AppStorage(Pref.face) private var faceRaw = ""
    // Owner 2026-12-05: the saved pace, not a fixed 5. The reader was reading at
    // step 5 whatever the reader had chosen, which is why it sounded blazing.
    @AppStorage(Pref.speed) private var speed = 1
    @AppStorage(Pref.continueOn) private var continueOn = true
    let chapters: (String) -> Void
    /// Owner 2026-12-05: after Malachi the testament's own title page is shown
    /// before Matthew, as the printed Bible has it.
    var openTestament: (String) -> Void = { _ in }
    /// Owner 2026-12-05: shows a title page without asking it to read, which is
    /// what going back from Matthew 1 does.
    var showTestament: (String) -> Void = { _ in }
    /// Owner 2026-12-04: the verse a search result opened, washed on its own,
    /// with the way back to the results.
    var highlightVerse: Int? = nil
    /// Owner 2026-12-05: the term to wash travels with the verse that was clicked,
    /// so the wash no longer depends on the stored search still being there when
    /// the reader builds its text. That is why a clicked result opened unlit.
    var highlightTerm: String = ""
    /// Owner 2026-12-05: set when a title page hands the reading on, so this
    /// chapter begins speaking instead of arriving silent.
    var carryOn: Bool = false
    var carryDone: () -> Void = {}
    // Owner 2026-12-04: the term a search opened this chapter with, so only the
    // words searched for are marked. (The build broke because this line was
    // missing: the marking helper below reads it.)
    @AppStorage(Pref.search) private var lastSearch = ""
    @Environment(\.dismiss) private var dismiss
    /// Chapter JSON is loaded off the main thread by the Vision-only cache.
    @State private var verses: [Verse] = []
    @State private var isLoadingChapter = false
    @State private var loadedChapterKey = ""
    @State private var pendingContinuation: Bool?
    /// Owner 2026-12-05: where each verse sits and how tall the page is, so a
    /// verse already in view is read where it stands.
    private final class ViewportCache {
        var rows: [Int: CGRect] = [:]
    }
    @State private var viewport = ViewportCache()
    @State private var pageHeight: CGFloat = 0
    @State private var visibleStanza = 1
    @State private var resumeTask: Task<Void, Never>?

    private final class VerseTextCache {
        var values: [String: AttributedString] = [:]
    }
    @State private var textCache = VerseTextCache()

    private var chapterKey: String { "\(place.abbr)-\(place.chapter)" }

    /// Owner 2026-12-04: the bundled accessibility faces are drawn larger than the
    /// system serif at the same point size, which made the words tall and uneven,
    /// so they are set a little smaller to sit like the serif.
    private var faceScale: CGFloat {
        (face == .dyslexic || face == .legible) ? 0.86 : 1
    }

    private var textSize: CGFloat { (18 + CGFloat(fontStep) * 2) * faceScale }

    /// Owner 2026-12-04: the verse with the searched words marked, when a search
    /// is what brought the reader here.
    private func cachedVerse(_ verse: Verse) -> AttributedString {
        let key = "\(chapterKey)-\(fontStep)-\(faceRaw)-\(verse.n)-\(highlightTerm)"
        if let cached = textCache.values[key] { return cached }
        let result = markedVerse(verse)
        textCache.values[key] = result
        return result
    }
    private func markedVerse(_ verse: Verse) -> AttributedString {
        var number = AttributedString("\(verse.n) ")
        number.font = face.font(textSize * 0.65, bold: true)
        number.foregroundColor = .primary
        let words = number + AttributedString.verse(verse.t, size: textSize, face: face)
        // Owner 2026-12-04: from search, the chosen verse marks the words
        // searched for and nothing else; the verse itself is left plain.
        if let chosen = highlightVerse, verse.n == chosen, !highlightTerm.isEmpty {
            return words.marking(highlightTerm)
        }
        // Owner 2026-12-04: nothing is washed outside a search, so a term left
        // over from an earlier search never lights the chapter up again.
        return words
    }
    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }
    private var faceBinding: Binding<String> {
        Binding(get: { face.rawValue }, set: { faceRaw = $0 })
    }

    private func followSpeech(_ proxy: ScrollViewProxy) {
        guard speech.playing, loadedChapterKey == chapterKey, !isLoadingChapter else { return }
        // Every Psalm 119 stanza starts at the top of the reading viewport.
        if isPsalm119, case .heading(let number) = speech.spoken {
            withTransaction(Transaction(animation: nil)) {
                proxy.scrollTo(number, anchor: .top)
            }
            return
        }
        var transaction = Transaction()
        transaction.disablesAnimations = true
        withTransaction(transaction) {
            // The chapter announcement and superscription are pinned above
            // the viewport. Return the verses to the top while they are read.
            switch speech.spoken {
            case .announcement, .front:
                proxy.scrollTo("chapter-top", anchor: .top)
            case .heading(let number):
                reveal(number, frame: viewport.rows[-number], proxy: proxy)
            case .verse(let number):
                reveal(number, frame: viewport.rows[number], proxy: proxy)
            case .endLine(let index):
                proxy.scrollTo("colophon-\(index)")
            case .end:
                proxy.scrollTo("end")
            default: break
            }
        }
    }

    private func reveal(_ number: Int, frame: CGRect?, proxy: ScrollViewProxy) {
        if let frame, pageHeight > 0 {
            let bottomThreshold = pageHeight * 0.80
            // Keep comfortably visible verses stationary. A tall verse already
            // aligned at the top must not trigger another redundant jump.
            if frame.minY >= -1, frame.maxY <= bottomThreshold { return }
            if abs(frame.minY) <= 1 { return }
        }
        // Near the bottom, or when a lazy row has not yet been measured,
        // align the active verse with the top of the reading viewport.
        proxy.scrollTo(number, anchor: .top)
    }

    private var isPsalm119: Bool { place.abbr == "PSA" && place.chapter == 119 }

    private var chapterHeading: some View {
        // The book name centred, the chapter under it.
        VStack(spacing: 2) {
            Text(store.book(place.abbr)?.fullName ?? place.abbr)
                .visionAppFont(30, bold: true)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 8)
                .padding(.vertical, 2)
                .background(
                    RoundedRectangle(cornerRadius: 6)
                        .fill(speech.active && speech.spoken == .announcement
                              ? Color.accentColor.opacity(0.30) : Color.clear)
                )
            Text("Chapter \(place.chapter)")
                .visionAppFont(18, bold: false)
                .padding(.horizontal, 8)
                .padding(.vertical, 2)
                .background(
                    RoundedRectangle(cornerRadius: 6)
                        .fill(speech.active && speech.spoken == .announcement
                              ? Color.accentColor.opacity(0.30) : Color.clear)
                )
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 8)
        .padding(.vertical, 5)
        .padding(.bottom, 6)
    }

    /// Select the first actually visible verse, never a lazy-stack row
    /// outside the viewport. Manual browsing changes only the pinned stanza.
    private func updateVisibleStanza(from rows: [Int: CGRect]) {
        guard isPsalm119, resumeTask == nil,
              loadedChapterKey == chapterKey, pageHeight > 0,
              let first = rows.filter({
                  $0.key > 0 && $0.value.maxY > 1 && $0.value.minY < pageHeight
              }).keys.min() else { return }
        var stanza = ((first - 1) / 8) * 8 + 1
        // A visible printed heading still belongs below the pinned strip.
        // Promote only after its bottom crosses the viewport's top edge.
        if stanza > 1, let heading = rows[-stanza], heading.maxY > 0 {
            stanza -= 8
        }
        guard stanza != visibleStanza else { return }
        var transaction = Transaction(animation: nil)
        transaction.disablesAnimations = true
        withTransaction(transaction) { visibleStanza = stanza }
    }

    var body: some View {
        ScrollViewReader { proxy in
            // Owner 2026-12-05: the bar sits above the page in its own space
            // rather than floating over it, so no verse ever passes under it.
            VStack(spacing: 0) {
                controls(proxy)
                    .transaction { transaction in
                        transaction.animation = nil
                        transaction.disablesAnimations = true
                    }
                if let error = speech.visionPlaybackError {
                    Text(error)
                        .visionAppFont(14)
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 16)
                        .padding(.bottom, 4)
                }
                // Fixed header on every chapter, not only Psalm 119. The
                // reading viewport starts below the complete pinned header.
                chapterHeading
                if isPsalm119, loadedChapterKey == chapterKey {
                    if let stanza = verses.first(where: { $0.n == visibleStanza }), let heading = stanza.h {
                        Text(AttributedString.verse(heading.uppercased(), size: textSize, face: face))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 4)
                            .overlay {
                                RoundedRectangle(cornerRadius: 6)
                                    .fill(speech.active && speech.spoken == .heading(stanza.n)
                                          ? Color.accentColor.opacity(0.30) : Color.clear)
                                    .allowsHitTesting(false)
                                    .transaction { $0.animation = nil }
                            }
                            .transaction { transaction in
                                transaction.animation = nil
                                transaction.disablesAnimations = true
                            }
                    }
                }
                if let sub = store.front.subscriptText(place.abbr, place.chapter) {
                    Text(AttributedString.frontMatter(sub, size: textSize, face: face))
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity)
                        .padding(.horizontal, 20)
                        .padding(.vertical, 4)
                        .background(
                            RoundedRectangle(cornerRadius: 6)
                                .fill(speech.active && speech.spoken == .front
                                      ? Color.accentColor.opacity(0.30) : Color.clear)
                        )
                }
                ScrollView {
                LazyVStack(alignment: .leading, spacing: 12) {
                    // Scroll target for chapter entry, Jump to Top and the
                    // pinned title/superscription speech cues.
                    Color.clear.frame(height: 1).id("chapter-top")

                    ForEach(loadedChapterKey == chapterKey ? verses : []) { verse in
                        // Keep printed stanza boundaries visible independently
                        // of the speech cue and pinned strip, even when the user
                        // browses away from the spoken verse during playback.
                        // Following speech scrolls directly to the verse below
                        // its heading. The first stanza starts in the strip.
                        if isPsalm119, verse.n > 1, let heading = verse.h {
                            Text(AttributedString.verse(heading.uppercased(), size: textSize, face: face))
                                .multilineTextAlignment(.center)
                                .frame(maxWidth: .infinity)
                                .transaction { $0.animation = nil }
                                .id("stanza-\(verse.n)")
                                .background(GeometryReader { g in
                                    Color.clear.preference(key: PageRows.self,
                                        value: [-verse.n: g.frame(in: .named("page"))])
                                })
                        }

                        VisionVerseRow(text: cachedVerse(verse),
                                       heading: isPsalm119 ? nil : verse.h.map { AttributedString.verse($0.uppercased(), size: textSize, face: face) },
                                       number: verse.n,
                                       headingActive: speech.active && speech.spoken == .heading(verse.n),
                                       verseActive: speech.active && speech.spoken == .verse(verse.n),
                                       meter: speech.meter)
                            .equatable()
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        // Owner 2026-12-04: the paragraph gap sits above a
                        // pilcrow verse, not beside the mark.
                        .padding(.top, verse.startsParagraph ? 14 : 0)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .id(verse.n)
                    }

                    if let colophon = store.front.colophonText(place.abbr, place.chapter) {
                        VStack(spacing: 3) {
                            ForEach(Array(colophonLines(colophon).enumerated()), id: \.offset) { index, line in
                                Text(AttributedString.frontMatter(line, size: textSize, face: face))
                                    .multilineTextAlignment(.center)
                                    .fixedSize(horizontal: false, vertical: true)
                                    .frame(maxWidth: .infinity)
                                    .background(
                                        RoundedRectangle(cornerRadius: 6)
                                            .fill(speech.active && speech.spoken == .endLine(index)
                                                  ? Color.accentColor.opacity(0.30) : Color.clear)
                                    )
                                    .id("colophon-\(index)")
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.top, 10)
                    }
                    if let end = store.front.endMarker(place.abbr, place.chapter) {
                        Text(end)
                            .visionAppFont(14, bold: true)
                            .tracking(3)
                            .textCase(.uppercase)
                            // Owner 2026-12-05: the closing marker is the
                            // text's own colour, not a faded grey.
                            .frame(maxWidth: .infinity)
                            .background(
                                RoundedRectangle(cornerRadius: 6)
                                    .fill(speech.active && speech.spoken == .end
                                          ? Color.accentColor.opacity(0.30) : Color.clear)
                            )
                            .id("end")
                    }
                }
                // Owner 2026-12-05: the words fill the window. The column was
                // capped at 760pt and centred, which left a wide empty margin
                // either side and made the page read like a narrow strip.
                .padding(.horizontal, 20)
                .padding(.top, 6)
                .padding(.bottom, max(24, pageHeight))
                .frame(maxWidth: .infinity)
                .opacity(loadedChapterKey == chapterKey ? 1 : 0)
                .animation(nil, value: loadedChapterKey)
                .id(chapterKey)
            }
            .coordinateSpace(name: "page")
            .onPreferenceChange(PageRows.self) { rows in
                viewport.rows = rows
                updateVisibleStanza(from: rows)
            }
            .background(
                GeometryReader { g in
                    Color.clear
                        .onAppear { pageHeight = g.size.height }
                        .onChange(of: g.size.height) { _, height in pageHeight = height }
                }
            )
            }
            // Decode the book JSON away from the UI thread. Verse formatting
            // is now lazy: SwiftUI creates attributed text only for rows it needs,
            // rather than formatting every verse before the page can respond.
            .task(id: chapterKey) {
                isLoadingChapter = true
                let requestedKey = chapterKey
                let loaded = await VisionBibleLoader.shared.verses(
                    place.abbr, chapter: place.chapter
                )
                guard !Task.isCancelled, requestedKey == chapterKey else { return }
                viewport.rows.removeAll()
                textCache.values.removeAll(keepingCapacity: true)
                verses = loaded
                visibleStanza = 1
                loadedChapterKey = chapterKey
                isLoadingChapter = false
                // Give the newly published chapter a layout turn without
                // holding the player for a fixed 150 ms timer.
                await Task.yield()
                guard !Task.isCancelled, requestedKey == chapterKey else { return }
                var reset = Transaction()
                reset.disablesAnimations = true
                if !speech.active {
                    withTransaction(reset) { proxy.scrollTo("chapter-top") }
                }
                await Task.yield()
                guard !Task.isCancelled, requestedKey == chapterKey else { return }
                if let announce = pendingContinuation {
                    pendingContinuation = nil
                    listen(announceBook: announce)
                }
                // Wait for the lazy stack to create the requested row before
                // scrolling to a verse opened from Search.
                if let chosen = highlightVerse, requestedKey == chapterKey {
                    await Task.yield()
                    guard !Task.isCancelled else { return }
                    withAnimation(.easeInOut(duration: 0.25)) {
                        proxy.scrollTo(chosen, anchor: .top)
                    }
                }
                if carryOn {
                    carryDone()
                    await Task.yield()
                    guard !Task.isCancelled, !speech.active else { return }
                    listen()
                }
            }
            // Reading aloud owns the scroll here too.
            .overlay {
                if isLoadingChapter || loadedChapterKey != chapterKey {
                    VisionLoading(message: "Loading \(store.reference(place.abbr, place.chapter))…")
                        .transition(.identity)
                } else if verses.isEmpty {
                    Text("Chapter text could not be loaded.")
                        .padding(24)
                        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 16))
                }
            }
            .animation(nil, value: isLoadingChapter)
            .onChange(of: speech.spoken) { followSpeech(proxy) }
            .onChange(of: speech.playing) { _, playing in
                // Resume can keep the same spoken cue after a manual scroll.
                if playing {
                    followSpeech(proxy)
                } else {
                    updateVisibleStanza(from: viewport.rows)
                }
            }
            .onChange(of: speed) { _, value in speech.setVisionSpeed(value) }
            .onChange(of: fontStep) { textCache.values.removeAll() }
            .onChange(of: faceRaw) { textCache.values.removeAll() }
            .onChange(of: menuOpen) { _, opened in

                if opened {
                    resumeTask?.cancel()
                    speech.pauseForVisionMenu()
                }

            }

            .onDisappear { resumeTask?.cancel(); speech.stop() }
            .onAppear { speed = min(4, max(1, speed)) }
            .toolbar {
                if highlightVerse != nil {
                    ToolbarItem(placement: .cancellationAction) {
                        Button {
                            speech.stop()
                            dismiss()
                        } label: {
                            Label("Back to Search", systemImage: "magnifyingglass")
                        }
                    }
                }
            }
        }
    }

    /// Owner 2026-12-05: one press takes the next face, Serif to Legible and
    /// round again, and every page follows because the face is a stored setting.
    private func cycleFont() {
        let all = ReaderFont.allCases
        guard let at = all.firstIndex(of: face) else {
            faceRaw = all.first?.rawValue ?? ""
            return
        }
        faceRaw = all[(at + 1) % all.count].rawValue
    }

    private func changeFont(_ step: Int) {
        fontStep = min(6, max(-2, fontStep + step))
    }

    /// Owner 2026-12-04: one compact bar of small controls, pinned above the text
    /// instead of a row of large bordered buttons inside the reading column.
    private func controls(_ proxy: ScrollViewProxy) -> some View {
        // Owner 2026-12-04: the neighbours are looked up once per draw, not twice
        // per button, so the bar answers a pinch at once.
        let previous = store.neighbour(of: place, step: -1)
        let next = store.neighbour(of: place, step: 1)
        let previousTestament: String? = place.chapter == 1
            ? (place.abbr == "GEN" ? "old" : (place.abbr == "MAT" ? "new" : nil))
            : nil
        return HStack(spacing: 8) {
            Button { chapters(place.abbr) } label: { barIcon("list.bullet") }
                .help("Chapters")
                .hoverEffect(.highlight)
                .keyboardShortcut("l", modifiers: .command)

            Divider().frame(height: 16)

            Button {
                // The first chapter of either testament returns to its title
                // page without automatically starting speech.
                if let previousTestament {
                    resumeTask?.cancel()
                    speech.stop()
                    showTestament(previousTestament)
                    return
                }
                guard let previous = previous else { return }
                speech.stop()
                place = previous
            } label: { barIcon("chevron.left") }
                .disabled(previous == nil && previousTestament == nil)
                .help(previousTestament == nil ? "Previous chapter" : "Previous title page")
                .hoverEffect(.highlight)
                .keyboardShortcut(.leftArrow, modifiers: .command)

            Button {
                if speech.active && !speech.playing {
                    guard resumeTask == nil else { return }
                    let key = chapterKey
                    var landing = Transaction(animation: nil)
                    landing.disablesAnimations = true
                    withTransaction(landing) {
                        switch speech.spoken {
                        case .verse(let n), .heading(let n):
                            if isPsalm119 { visibleStanza = ((n - 1) / 8) * 8 + 1 }
                            proxy.scrollTo(n, anchor: .top)
                        case .announcement, .front: proxy.scrollTo("chapter-top", anchor: .top)
                        case .endLine(let n): proxy.scrollTo("colophon-\(n)", anchor: .top)
                        case .end: proxy.scrollTo("end", anchor: .top)
                        default: break
                        }
                    }
                    resumeTask = Task { @MainActor in
                        defer { resumeTask = nil }
                        // The highlight has already been positioned, with
                        // no animated transition to wait for.
                        await Task.yield()
                        guard !Task.isCancelled, chapterKey == key, speech.active, !speech.playing else { return }
                        speech.toggle()
                    }
                } else if speech.active { speech.toggle() } else { listen() }
            } label: { barIcon(speech.playing ? "pause.fill" : "play.fill") }
                .disabled(verses.isEmpty || isLoadingChapter || loadedChapterKey != chapterKey)
                .help(speech.playing ? "Pause" : "Listen")
                .hoverEffect(.highlight)
                .keyboardShortcut(.space, modifiers: [])

            Button { resumeTask?.cancel(); speech.stop() } label: { barIcon("stop.fill") }
                .disabled(!speech.active)
                .foregroundStyle(speech.active ? Color.primary : Color.gray)
                .opacity(speech.active ? 1 : 0.45)
                .help("Stop")
                .hoverEffect(.highlight)
                .keyboardShortcut(".", modifiers: .command)

            Button {
                guard let next = next else { return }
                speech.stop()
                place = next
            } label: { barIcon("chevron.right") }
                .disabled(next == nil)
                .help("Next chapter")
                .hoverEffect(.highlight)
                .keyboardShortcut(.rightArrow, modifiers: .command)

            Button {
                // Only manual browsing is allowed; retain the paused cue.
                guard !speech.playing else { return }
                resumeTask?.cancel()
                withAnimation(.easeOut(duration: 0.2)) {
                    if isPsalm119 {
                        visibleStanza = 1
                    }
                    proxy.scrollTo("chapter-top", anchor: .top)
                }
            } label: { barIcon("arrow.up.to.line") }
                .help("Jump to Top")
                .accessibilityLabel("Jump to Top")
                .hoverEffect(.highlight)
                .disabled(speech.playing || resumeTask != nil || isLoadingChapter || loadedChapterKey != chapterKey)

            Divider().frame(height: 16)

            Button { changeFont(-1) } label: { barText("A−") }
                .disabled(fontStep <= -2)
                .help("Decrease app size")
                .hoverEffect(.highlight)
                .keyboardShortcut("-", modifiers: .command)

            Button { changeFont(1) } label: { barText("A+") }
                .disabled(fontStep >= 6)
                .saturation(fontStep >= 6 ? 0 : 1)
                .opacity(fontStep >= 6 ? 0.45 : 1)
                .help("Increase app size")
                .hoverEffect(.highlight)
                .keyboardShortcut("=", modifiers: .command)

            // Owner 2026-12-05: the typeface is one button that cycles the faces,
            // the way the television and the watch do it. The menu did not open
            // under the eyes, so the pinch had nothing to land on.
            Button { cycleFont() } label: { barIcon("textformat") }
                .help("Typeface: \(face.label)")
                .hoverEffect(.highlight)
                .keyboardShortcut("t", modifiers: .command)

            // Owner 2026-12-05: the pace can be changed here, one step at a time,
            // and it is the same stored step the other platforms use.
            Button { speed = speed >= 4 ? 1 : speed + 1 } label: {
                Label("\(speed)", systemImage: "speedometer")
                    .visionAppFont(15, bold: true)
                    .frame(minWidth: 64, minHeight: 44)
                    .contentShape(Rectangle())
            }
            .help("Speed: \(min(4, max(1, speed))) of 4")
                .hoverEffect(.highlight)
            .keyboardShortcut("s", modifiers: .command)

            Button { continueOn.toggle() } label: {
                barIcon(continueOn ? "play.rectangle.fill" : "play.rectangle")
            }
            .help(continueOn ? "Continue ON" : "Continue OFF")
            .accessibilityLabel("Continue to next chapter")
            .accessibilityValue(continueOn ? "On" : "Off")
            .accessibilityAddTraits(continueOn ? .isSelected : [])
            .hoverEffect(.highlight)
        }
        // Owner 2026-12-05: the bar uses the system's own button style. A glow
        // we painted ourselves was lighting the controls while the pinch went
        // nowhere, because on visionOS the hovered view is the one that gets
        // pressed, and ours was not the button.
        .visionPlayerStyle()
    }

    /// Match Apple Watch: every printed colophon line is its own speech and highlight unit.
    private func colophonLines(_ text: String) -> [String] {
        text.components(separatedBy: .newlines)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
    }

    private func listen(announceBook: Bool = true) {
        guard loadedChapterKey == chapterKey, !isLoadingChapter, !verses.isEmpty else { return }
        // Owner 2026-12-04: the PCE title at the start of a book, and only the
        // chapter when the reading carries on inside it. A book has no title
        // page of its own, so only the testament's page is read.
        let name = store.book(place.abbr)?.fullName ?? place.abbr
        let announcement = announceBook ? "\(name), chapter \(place.chapter)"
                                        : "Chapter \(place.chapter)"
        let before = [store.front.subscriptText(place.abbr, place.chapter)].compactMap { $0 }
        let colophon = store.front.colophonText(place.abbr, place.chapter)
        let lines = colophon.map { colophonLines($0) } ?? []
        let marker = [store.front.endMarker(place.abbr, place.chapter)].compactMap { $0 }
        let after = lines + marker
        speech.start(title: announcement,
                     verses: verses, from: nil, speed: speed,
                     before: before, after: after,
                     colophonLineCount: lines.count) {
            // Owner 2026-12-04: keep reading when a chapter ends.
            guard (UserDefaults.standard.object(forKey: Pref.continueOn) as? Bool ?? true), let next = store.neighbour(of: place, step: 1) else { return }
            // Owner 2026-12-05: the end of Malachi hands over to the New
            // Testament's title page rather than to Matthew.
            if place.abbr == "MAL", next.abbr == "MAT", next.chapter == 1 {
                openTestament("new")
                return
            }
            let sameBook = next.abbr == place.abbr
            pendingContinuation = !sameBook
            var reset = Transaction()
            reset.disablesAnimations = true
            withTransaction(reset) {
                loadedChapterKey = ""
                verses = []
                viewport.rows.removeAll()
                isLoadingChapter = true
                place = next
            }
        }
    }
}

/// The same "How to be saved" text the phone, watch and TV show.
struct VisionGospelView: View {
    @EnvironmentObject var store: BibleStore
    @AppStorage(Pref.fontStep) private var fontStep = 0
    @AppStorage(Pref.face) private var faceRaw = ""

    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 16) {
                ForEach(Array(store.gospel.enumerated()), id: \.offset) { index, block in
                    if index > 0 { Divider() }
                    // Owner 2026-12-04: the supplied words stay italic.
                    Text(AttributedString.verse(block, size: 17 * ReaderType.scale(fontStep), face: face))
                        .fixedSize(horizontal: false, vertical: true)
                }
                if let gospelPage = URL(string: "https://kingjamesbiblereader.com/gospel") {
                    Link("The full gospel page, with the teaching playlists", destination: gospelPage)
                        .visionAppFont(15, bold: true)
                        .visionTap()
                        .padding(.top, 6)
                }
                if let playlist = URL(string: "https://youtube.com/playlist?list=PLNGhZnJavRf3f2_NI79j5GigC6xK5_YYq") {
                    Link("YouTube playlist", destination: playlist)
                        .visionAppFont(15, bold: true)
                        .visionTap()
                }
            }
            .padding(24)
        }
        // Owner 2026-12-05: the page shows a scroll bar the eyes can take hold of.
        .scrollIndicators(.visible)
    }
}

/// The phone's Resources list, every row opening its link.
struct VisionResourcesView: View {

    /// Owner 2026-12-05: the whole address is printed under each name, not a
    /// shortened host, so the reader can see and copy where a link goes.
    static func label(_ address: String) -> String {
        address.replacingOccurrences(of: "mailto:", with: "")
    }

    private let items: [(String, String, String)] = [
        ("KJBI.org", "Free online Bible college", "https://kjbi.org"),
        ("KJB Defence", "Materials on the King James Bible and modern versions", "https://kingjamesbiblereader.com/kjb-defence"),
        ("KJB SidePanel", "The browser extension for any web page", "https://chromewebstore.google.com/detail/kjb-reader-sidepanel"),
        ("Bible Resources (Español)", "Recursos bíblicos en español", "https://kingjamesbiblereader.com/espanol"),
        ("Discord", "The KJB Reader community and bot", "https://kingjamesbiblereader.com/discord"),
        ("YouTube", "Preaching and teaching", "https://youtube.com/@shawnr325av"),
        ("Rumble", "Preaching and teaching", "https://rumble.com/user/Godisgracious1031"),
        ("TikTok", "Short videos", "https://www.tiktok.com/@svdbyfaithinr325av"),
        ("Instagram", "Short videos", "https://www.instagram.com/svdbyfaithinhisbloodr325av/"),
        ("Linktree", "Every link in one place", "https://linktr.ee/shawnr325av"),
        ("Email", "Questions or feedback", "mailto:kingjamesbiblereader@outlook.sg"),
    ]

    private let preachers: [(name: String, note: String, links: [String])] = [
        ("Robert Breaker", "KJB missionary evangelist, rightly dividing the word of truth. Also preaches in Spanish.", [
            "https://www.youtube.com/@Robertbreaker3",
            "https://www.instagram.com/robertbreaker3/",
            "https://www.tiktok.com/@robertbreaker3",
            "https://x.com/Robert_Breaker",
            "https://www.facebook.com/thecloudchurch.org/",
            "https://thecloudchurch.org/",
            "https://laiglesiadelanube.com/",
            "https://spanishbibleissue.com/",
        ]),
        ("Robert Potthoff", "Big Red Preacher, KJB soul winner.", [
            "https://www.facebook.com/people/Mission-1611/61570948244190/",
            "https://www.instagram.com/big_red_preacher",
            "https://www.tiktok.com/@bigredpreacher87",
            "https://mission1611.com/",
        ]),
        ("Ryan Poff", "Seed of Hope Church, KJB pastor and preacher.", [
            "https://www.seedofhopechurch.org/",
            "https://youtube.com/@ryan_poff",
            "https://www.tiktok.com/@ryan_sohc",
            "https://m.facebook.com/profile.php?id=61590619977678",
        ]),
        ("Skyler (AV1611 Ministry)", "AV1611 Ministry, KJB defence and preaching.", [
            "https://youtube.com/@av1611ministries",
        ]),
        ("Crown of Thorns", "KJB preaching ministry on YouTube.", [
            "https://www.youtube.com/@CrownOfThorns",
        ]),
        ("Paul Johnson", "Biblical Salvation — KJB preaching and Bible teaching.", [
            "https://www.tiktok.com/@pauljohnson9632",
            "https://youtube.com/@biblicalsalvation",
        ]),
        ("CPR Missions", "Church Planting and Revival Missions, soul winning and church planting.", [
            "https://www.youtube.com/channel/UCWBR5DmAi2XPMFRtb-wqHwg",
            "https://www.tiktok.com/@cprmissions",
            "https://www.facebook.com/CPRmission/",
            "https://www.instagram.com/cprmissions/",
        ]),
        ("James Bray", "KJB preacher and Bible teacher.", [
            "https://youtube.com/@jamesbrayall3",
            "https://www.tiktok.com/@james.brayall.iii7",
        ]),
        ("Evangelist Joshua Michael", "Bible Believer AV1611 Gospel, KJB evangelist and preacher.", [
            "https://youtube.com/@biblebeliever1611avgospel",
            "https://www.tiktok.com/@biblebelieverav1611",
            "https://www.instagram.com/evan.gelistjoshuamichael",
            "https://www.facebook.com/share/19fDBL25qe/",
        ]),
        ("Zach Pina", "Faith in the Blood, KJB preacher.", [
            "https://www.youtube.com/@FaithintheBlood777",
            "https://www.instagram.com/zach.pina/",
            "https://www.tiktok.com/@zachpina0",
        ]),
        ("Pastor Jim Hunsucker", "KJB pastor and preacher.", [
            "https://www.youtube.com/@PastorJimHunsucker",
            "https://www.tiktok.com/@jimhunsucker",
            "https://www.facebook.com/profile.php?id=100088127371765",
        ]),
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                // Owner 2026-12-05: the preachers the website lists, with every
                // link each of them has, so the headset carries the same shelf of
                // teaching the phone and the site do instead of a short list.
                Text("Preachers")
                    .visionAppFont(22, bold: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.top, 8)
                ForEach(preachers, id: \.name) { preacher in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(preacher.name)
                            .visionAppFont(18, bold: true)
                        if !preacher.note.isEmpty {
                            Text(preacher.note)
                                .visionAppFont(13)
                                .foregroundStyle(.secondary)
                        }
                        ForEach(preacher.links, id: \.self) { address in
                            if let url = URL(string: address) {
                                Link(destination: url) {
                                    Text(VisionResourcesView.label(address))
                                        .visionAppFont(15)
                                        .foregroundStyle(.secondary)
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                        .contentShape(Rectangle())
                                }
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.vertical, 4)
                }
                Text("Study and community")
                    .visionAppFont(22, bold: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.top, 8)
                ForEach(items, id: \.0) { item in
                    if let url = URL(string: item.2) {
                        Link(destination: url) {
                            VStack(alignment: .leading, spacing: 2) {
                                // Keep the name and description in reading colours,
                                // and keep the clickable URL in readable grey.
                                Text(item.0)
                                    .visionAppFont(17, bold: true)
                                    .foregroundStyle(.primary)
                                Text(item.1)
                                    .visionAppFont(13)
                                    .foregroundStyle(.secondary)
                                Text(VisionResourcesView.label(item.2))
                                    .visionAppFont(12)
                                    .foregroundStyle(.secondary)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .padding(24)
        }
        // Owner 2026-12-05: the page shows a scroll bar the eyes can take hold of.
        .scrollIndicators(.visible)
    }
}

/// Owner 2026-12-04: the About page, in Shawn's words, with the credits.
struct VisionAboutView: View {

    /// Owner 2026-12-04: the version is the version, with no build number in
    /// brackets after it.
    private var version: String {
        Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0"
    }

    private let credits: [(String, String)] = [
        ("Bible text", "This app uses the King James Bible (Pure Cambridge Edition), the standard text of the preserved King James Bible. The text is taken directly from our authoritative PCE source document: all 66 books, 1,189 chapters and 31,102 verses, with italics and paragraph marks preserved exactly as printed."),
        ("Verification", "Verified word-for-word, verse-by-verse, against an independent Pure Cambridge Edition reference text."),
        ("Printing", "Italics shown as they appear in print, paragraph marks (pilcrows) preserved, and small-caps LORD and GOD kept intact."),
        ("Everywhere", "The same verified text is used in the reader, search, daily verses, exports, the browser extension and the Apple apps."),
        ("Website", "kingjamesbiblereader.com"),
        ("Licensing", "The King James Bible is in the public domain, and so is the Pure Cambridge Edition text used here. It is reproduced unaltered and may be quoted freely. The name Pure Cambridge Edition is used descriptively, to identify the text edition this app reproduces, and no claim is made to it. The app itself, its design and its code belong to King James Bible Reader."),
        ("UK licensing", "In the United Kingdom the King James Bible is Crown copyright, printed under Letters Patent with Cambridge University Press as the King's Printer. This app reproduces the Pure Cambridge Edition text, which is freely available, and copies no Cambridge printed edition."),
        ("Permissions", "This app asks for none. No microphone, camera, location, contacts or photo library access, no tracking, no advertising identifier, no analytics and no account. Nothing you read leaves the device."),
        ("Voice", "Reading aloud is powered by the built-in system voice on Apple Vision Pro. No audio is recorded, stored or sent anywhere."),
        ("Offline", "The Bible text and these pages are built in, so reading and listening work with no connection at all."),
        ("Typefaces", "Serif, Sans, OpenDyslexic and Atkinson Hyperlegible. The two accessibility faces are built in and work offline, used under the SIL Open Font License."),
        ("Reading aloud", "Reading aloud uses the device's own voice, Apple's speech synthesis built into the device, not a recording. It is generally clear, but it is not always exact: some words, and especially the older names, may be said differently from how you would say them."),
        // Owner 2026-12-04: the website's privacy section for this app, word for
        // word, as the TV and Watch About pages carry their own.
        ("App User Policy", "The KJB Reader app for Apple Vision Pro is a separate native app, and this section applies to it. It does not collect, share or sell any personal information. No account is needed, and there is no advertising or tracking. The Bible text and fonts are included in the app, so you can read offline. Your preferences, such as font, text size, listening speed, last search and reading position, are stored on your Apple Vision Pro. Deleting the app removes them. Listen uses the speech voices provided by Apple Vision Pro. Web addresses shown in the app lead to websites with their own privacy practices. Apple handles download and App Store account information under its own privacy policy."),
        ("Trademarks", "Apple Vision Pro and visionOS are trademarks of Apple Inc. Apple, the Apple logo, App Store, iOS and macOS are trademarks of Apple Inc., registered in the U.S. and other countries. Used only to say what this app runs on; King James Bible Reader is not affiliated with or endorsed by Apple."),
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                ForEach(credits, id: \.0) { item in
                    VStack(alignment: .leading, spacing: 3) {
                        Text(item.0.uppercased())
                            .visionAppFont(12, bold: true)
                            .foregroundStyle(.secondary)
                        Text(item.1)
                            .visionAppFont(16, bold: false)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                // Owner 2026-12-04: where to send feedback and report an issue.
                Link(destination: URL(string: "mailto:kingjamesbiblereader@outlook.sg")!) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text("CONTACT")
                            .visionAppFont(12, bold: true)
                            .foregroundStyle(.secondary)
                        Text("Feedback, corrections and issues: kingjamesbiblereader@outlook.sg")
                            .visionAppFont(16, bold: false)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .visionTap()
                .padding(.vertical, 4)

                Link(destination: URL(string: "https://kingjamesbiblereader.com/download")!) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text("MORE")
                            .visionAppFont(12, bold: true)
                            .foregroundStyle(.secondary)
                        Text("The full app, with every feature, is at kingjamesbiblereader.com/download")
                            .visionAppFont(16, bold: false)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .visionTap()
                .padding(.vertical, 6)

                Text("Version \(version)")
                    .visionAppFont(12)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .center)
            }
            .padding(24)
        }
        // Owner 2026-12-05: the page shows a scroll bar the eyes can take hold of.
        .scrollIndicators(.visible)
    }
}

/// Owner 2026-12-04: every row and link on the Vision pages answers anywhere it is
/// looked at, with a glow under the eyes, so nothing needs a second pinch and the
/// page never feels dead.
private struct VisionTap: ViewModifier {
    @Environment(\.readerScale) private var readerScale
    func body(content: Content) -> some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .frame(minHeight: max(52, 52 * ReaderType.controlScale(readerScale)))
            .contentShape(Rectangle())
            .hoverEffect(.highlight)
    }
}

private extension View {
    func visionTap() -> some View { modifier(VisionTap()) }
}


@available(visionOS 2.0, *)
private struct VisionWordOffset: TextAttribute {
    let offset: Int
}

@available(visionOS 2.0, *)
private struct VisionSpokenVerse: View {
    let taggedText: Text
    @ObservedObject var meter: SpeechMeter
    let prefixCount: Int

    init(text: AttributedString, meter: SpeechMeter, prefixCount: Int) {
        self.meter = meter
        self.prefixCount = prefixCount
        self.taggedText = Self.tag(text)
    }

    // Build the tagged text once per active row, not for every word callback.
    // Ligatures and styled runs can have fewer glyphs than source characters.
    private static func tag(_ text: AttributedString) -> Text {
        var result = Text("")
        var start = text.characters.startIndex
        var offset = 0
        while start < text.characters.endIndex {
            var end = text.characters.index(after: start)
            if !text.characters[start].isWhitespace {
                while end < text.characters.endIndex, !text.characters[end].isWhitespace {
                    end = text.characters.index(after: end)
                }
            }
            let chunk = AttributedString(text[start..<end])
            result = result + Text(chunk).customAttribute(VisionWordOffset(offset: offset))
            offset += chunk.characters.count
            start = end
        }
        return result
    }

    var body: some View {
        taggedText
            .textRenderer(VisionLineRenderer(offset: meter.characterOffset + prefixCount))
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

@available(visionOS 2.0, *)
private struct VisionLineRenderer: TextRenderer {
    let offset: Int

    func draw(layout: Text.Layout, in context: inout GraphicsContext) {
        // Select the rendered line containing the latest spoken word.
        var active = 0
        var best = -1
        for (index, line) in layout.enumerated() {
            for run in line {
                if let tag = run[VisionWordOffset.self],
                   tag.offset <= offset, tag.offset > best {
                    best = tag.offset
                    active = index
                }
            }
        }
        for (index, line) in layout.enumerated() {
            if index == active {
                let rect = line.typographicBounds.rect.insetBy(dx: -5, dy: -2)
                context.fill(Path(roundedRect: rect, cornerRadius: 4),
                             with: .color(Color.accentColor.opacity(0.30)))
            }
            context.draw(line)
        }
    }
}


/// Stable inactive rows do not rebuild their text layout on every speech cue.
private struct VisionVerseRow: View, Equatable {
    let text: AttributedString
    let heading: AttributedString?
    let number: Int
    let headingActive: Bool
    let verseActive: Bool
    let meter: SpeechMeter

    static func == (lhs: Self, rhs: Self) -> Bool {
        lhs.number == rhs.number && lhs.headingActive == rhs.headingActive &&
        lhs.verseActive == rhs.verseActive && lhs.text == rhs.text &&
        lhs.heading == rhs.heading && lhs.meter === rhs.meter
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if let heading {
                Text(heading)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
                    .background(RoundedRectangle(cornerRadius: 6)
                        .fill(headingActive ? Color.accentColor.opacity(0.30) : Color.clear))
                    .background { measure(-number) }
            }
            // Keep the same layout and accessibility text across speech cues.
            // The highlight renderer draws over that footprint without sizing the row.
            Text(text)
                .frame(maxWidth: .infinity, alignment: .leading)
                .opacity(verseActive ? 0 : 1)
                .overlay(alignment: .topLeading) {
                    if verseActive {
                        if #available(visionOS 2.0, *) {
                            VisionSpokenVerse(text: text, meter: meter,
                                              prefixCount: String(number).count + 1)
                                .accessibilityHidden(true)
                        } else {
                            Text(text).background(Color.accentColor.opacity(0.30))
                                .accessibilityHidden(true)
                        }
                    }
                }
                .background { measure(number) }
        }
    }

    // Verse numbers are positive. Negative keys identify the matching heading.
    private func measure(_ key: Int) -> some View {
        GeometryReader { g in
            Color.clear.preference(key: PageRows.self,
                                   value: [key: g.frame(in: .named("page"))])
        }
    }
}


private struct VisionAppFont: ViewModifier {
    @Environment(\.readerScale) private var scale
    @Environment(\.readerFace) private var face
    let size: CGFloat
    let bold: Bool
    func body(content: Content) -> some View {
        content.font(face.font(size * scale, bold: bold))
    }
}
private extension View {
    func visionAppFont(_ size: CGFloat, bold: Bool = false) -> some View {
        modifier(VisionAppFont(size: size, bold: bold))
    }
}
