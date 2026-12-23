import SwiftUI
import Combine

/// The watch has a small reading viewport. Use a compact nine-step scale,
/// while still respecting the user's system accessibility text size.
enum WatchReadingTypography {
    static func verseSize(_ step: Int, typeSize: DynamicTypeSize) -> CGFloat {
        (13 + CGFloat(min(6, max(-2, step)))) * typeScale(typeSize)
    }

    static func typeScale(_ typeSize: DynamicTypeSize) -> CGFloat {
        switch typeSize {
        case .small: return 0.9
        case .medium: return 1.0
        case .large: return 1.1
        case .xLarge: return 1.2
        case .xxLarge: return 1.3
        case .xxxLarge: return 1.4
        default: return 1.6
        }
    }
}

/// Reports each visible verse's complete frame in one preference update.
/// Keeping top and bottom together prevents a scroll tick from combining a
/// fresh top edge with a stale bottom edge and selecting the wrong stanza.
private struct RowFrames: PreferenceKey {
    static var defaultValue: [Int: CGRect] = [:]
    static func reduce(value: inout [Int: CGRect], nextValue: () -> [Int: CGRect]) {
        value.merge(nextValue()) { _, new in new }
    }
}

/// Measures the printed stanza label itself, not its containing verse row.
private struct StanzaBottom: PreferenceKey {
    static var defaultValue: [Int: CGFloat] = [:]
    static func reduce(value: inout [Int: CGFloat], nextValue: () -> [Int: CGFloat]) {
        value.merge(nextValue()) { _, new in new }
    }
}

/// The padded verse text target, excluding its stanza heading.
private struct SpokenTextFrames: PreferenceKey {
    static var defaultValue: [Int: CGRect] = [:]
    static func reduce(value: inout [Int: CGRect], nextValue: () -> [Int: CGRect]) {
        value.merge(nextValue()) { _, new in new }
    }
}

private struct SpokenLinePosition: Equatable, Sendable {
    let chapter: String
    let verse: Int
    let minY: CGFloat
    let maxY: CGFloat
}

/// The renderer can draw repeatedly for the same spoken line. Deduplicate
/// before creating a main-actor task, not after the task has already queued.
private final class SpokenLineGate: @unchecked Sendable {
    private let lock = NSLock()
    private var last: SpokenLinePosition?

    func accept(_ line: SpokenLinePosition) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        guard last != line else { return false }
        last = line
        return true
    }

    func reset() {
        lock.lock()
        defer { lock.unlock() }
        last = nil
    }
}

@MainActor
private final class SpokenLineObserver: ObservableObject {
    let gate = SpokenLineGate()
    let changes = PassthroughSubject<SpokenLinePosition, Never>()
    private(set) var latest: SpokenLinePosition?

    func report(_ line: SpokenLinePosition) {
        guard latest != line else { return }
        latest = line
        changes.send(line)
    }

    func reset() { latest = nil; gate.reset() }
}

/// Lights only the printed line the voice is on, using the text's real layout.
@available(watchOS 11.0, *)
private struct LineWash: TextRenderer {
    /// Associates rendered line positions with the current verse.
    let verseNumber: Int
    /// Exact Swift-Character offset in the printed verse, excluding its number.
    let characterOffset: Int
    /// Glyphs at the start that are not spoken (the verse number and its space).
    let skip: Int
    /// Keep the first verse's renderer mounted before playback, but do not
    /// paint a highlight until that verse is actually being spoken.
    let isActive: Bool
    let chapter: String
    let gate: SpokenLineGate
    let reportLine: @MainActor @Sendable (SpokenLinePosition) -> Void

    func draw(layout: Text.Layout, in context: inout GraphicsContext) {
        let lines = Array(layout)
        guard isActive else {
            for line in lines { context.draw(line) }
            return
        }
        let counts = lines.map { line in line.reduce(0) { $0 + $1.count } }
        let position = skip + characterOffset
        var before = 0
        var lit = false
        for (index, line) in lines.enumerated() {
            before += counts[index]
            if !lit, position < before || index == lines.count - 1 {
                lit = true
                let bounds = line.typographicBounds.rect.insetBy(dx: -3, dy: -1)
                context.fill(Path(roundedRect: bounds, cornerRadius: 3),
                             with: .color(Color.accentColor.opacity(0.35)))
                // Follow the exact line that is highlighted, not a fraction
                // of the height of the whole verse (or stanza heading).
                let position = SpokenLinePosition(chapter: chapter, verse: verseNumber,
                                                  minY: bounds.minY, maxY: bounds.maxY)
                if gate.accept(position) {
                    let report = reportLine
                    Task { @MainActor in report(position) }
                }
            }
            context.draw(line)
        }
    }
}

/// The verse being read. Only this view follows the voice word by word, so the
/// rest of the chapter is not redrawn.
private struct SpokenVerse: View {
    let text: Text
    let verseNumber: Int
    let skip: Int
    let isActive: Bool
    let meter: SpeechMeter
    let chapter: String
    let gate: SpokenLineGate
    let reportLine: @MainActor @Sendable (SpokenLinePosition) -> Void

    var body: some View {
        if isActive {
            ActiveSpokenVerse(text: text, verseNumber: verseNumber, skip: skip,
                              meter: meter, chapter: chapter, gate: gate, reportLine: reportLine)
        } else if #available(watchOS 11.0, *) {
            // Prewarm the first verse without subscribing it to every word
            // spoken later in the chapter.
            text.textRenderer(LineWash(verseNumber: verseNumber, characterOffset: 0,
                                       skip: skip, isActive: false, chapter: chapter,
                                       gate: gate, reportLine: reportLine))
        } else {
            text
        }
    }
}

private struct ActiveSpokenVerse: View {
    let text: Text
    let verseNumber: Int
    let skip: Int
    @ObservedObject var meter: SpeechMeter
    let chapter: String
    let gate: SpokenLineGate
    let reportLine: @MainActor @Sendable (SpokenLinePosition) -> Void

    var body: some View {
        if #available(watchOS 11.0, *) {
            text.textRenderer(LineWash(verseNumber: verseNumber,
                                       characterOffset: meter.characterOffset,
                                       skip: skip, isActive: true,
                                       chapter: chapter, gate: gate, reportLine: reportLine))
        } else {
            text.background(Color.accentColor.opacity(0.28))
        }
    }
}

struct ReaderView: View {
    @Environment(\.readerScale) private var readerScale
    private var uiScale: CGFloat { ReaderType.controlScale(readerScale) }
    @EnvironmentObject var store: BibleStore
    @EnvironmentObject var speech: SpeechController
    @EnvironmentObject private var nav: Nav
    @AppStorage(Pref.fontStep) private var fontStep = 0
    // Owner 2026-12-04: the chosen typeface, the accessibility faces included.
    @AppStorage(Pref.face) private var faceRaw = ""
    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }
    @AppStorage(Pref.speed) private var speed = 4
    // (see onAppear: a speed stored above six is brought back inside the
    // watch's range)
    @AppStorage(Pref.continueOn) private var continueOn = true
    // Owner 2026-12-04: the watch's own Text Size setting scales the words too,
    // on top of the in-app size.
    @Environment(\.dynamicTypeSize) private var typeSize
    /// Owner 2026-12-04: the reader draws its own top row, so the back button is
    /// the app's own and the player sits beside it, out of the words.
    @Environment(\.dismiss) private var dismiss

    @State var place: Place
    /// Owner 2026-12-05: set when Continue on a title page opens this chapter, so
    /// the voice carries on from the page instead of stopping on its last line.
    var carryOn: Bool = false
    @State private var startedCarry = false
    @State private var readerVisible = false
    /// Keep a search result separate from a saved verse or ordinary reader
    /// destination. No persistent or stale search term can leak into it.
    let searchTarget: SearchReaderTarget?
    /// A manual home resume must never consume a stale title-page handoff.
    let resumeFromHome: Bool
    @AppStorage("watch.lastTitlePage") private var lastTitlePage = ""
    /// Owner 2026-12-04: which chapter the voice is on, so Play always plays the
    /// chapter being read rather than resuming another one.
    @State private var playingPlace: Place?
    @State private var narrationSpeed: Int?
    /// The verse at the top of the screen, used to name the stanza in the strip.
    @State private var topVerse: Int?
    // Only bridge the heading-to-verse scroll. Once aligned, the Crown owns the strip.
    @State private var promotingStanza: Int?
    @State private var verses: [Verse] = []
    @State private var picked: Verse?
    @State private var jump: Int?
    /// Owner 2026-12-04: how tall the screen is and how tall each verse row is,
    /// so a verse taller than the screen is brought in from its top instead of
    /// having its beginning hidden above the middle.
    @State private var screenHeight: CGFloat = 0
    @StateObject private var spokenLineObserver = SpokenLineObserver()
    // Layout measurements are not UI state. Mutating this reference keeps
    // the latest geometry available to scroll callbacks without rebuilding
    // every verse each time the Crown or narration moves by a few pixels.
    private final class ReaderGeometry {
        var spokenTextFrames: [Int: CGRect] = [:]
        var rowHeights: [Int: CGFloat] = [:]
        var rowTops: [Int: CGFloat] = [:]
        var stanzaBottoms: [Int: CGFloat] = [:]
    }
    @State private var geometry = ReaderGeometry()
    @State private var currentStanzaHeadingVisible = true
    private final class ReaderTextCache {
        var identity = ""
        var values: [Int: Text] = [:]
    }
    @State private var textCache = ReaderTextCache()
    private let spokenTextPadding: CGFloat = 3
    private var chapterIdentity: String { "\(place.abbr)-\(place.chapter)" }
    /// Owner 2026-12-04: how far the tall verse on screen has been followed.
    @State private var followed: Double = 0
    /// Throttle the Watch's final-marker follow; speech progress can arrive several times per word.
    @State private var endFollowedBucket = -1
    /// A Play press while paused asks the scroll view to return to the exact
    /// verse the watch voice has highlighted, even if the reader was scrolled
    /// far away while playback was paused.
    @State private var followRequest = 0
    /// Manual top command; kept separate from verse-follow requests so it
    /// cannot interfere with stanza tracking or narration auto-scroll.
    @State private var jumpToTopRequest = 0
    @State private var jumpingPsalmTop = false
    @State private var frozenJumpStanza: String?
    @State private var jumpScrollSettled = false
    @State private var showingReaderActions = false
    /// Invalidates completion callbacks when manual navigation cancels narration.
    @State private var narrationGeneration = 0
    /// Resume only after the saved spoken verse has been brought back into view.
    @State private var resumeAfterFollow = false
    /// Each fresh Play press owns one startup request. This prevents duplicate
    /// layout callbacks or an old delayed start from submitting speech twice.
    @State private var freshStartRequest = 0
    /// First-time Play waits for the opening verse or its stanza heading to
    /// reach the top of the reading area before narration begins.
    @State private var startAfterFollow = false
    /// The testament title page standing over the reader: "new" after Malachi 4.
    @State private var testamentPage: String?
    @State private var automaticPageHandoff = false
    /// Owner 2026-12-05: set when the page took the screen by itself, so the page
    /// starts its own reading from onAppear instead of a timer fired behind it.
    @State private var pageCarry = false
    /// Owner 2026-12-05: the hand-written initializer has to take the carry flag
    /// too, or the title page's Continue cannot hand the reading on.
    init(place: Place, carryOn: Bool = false, searchTarget: SearchReaderTarget? = nil,
         resumeFromHome: Bool = false) {
        _place = State(initialValue: place)
        _jump = State(initialValue: place.verse)
        self.carryOn = carryOn
        self.searchTarget = searchTarget
        self.resumeFromHome = resumeFromHome
    }

    private var size: CGFloat { WatchReadingTypography.verseSize(fontStep, typeSize: typeSize) }

    // Scale the compact strip with App size while keeping a stable hierarchy:
    // book name > chapter > stanza/subscript. Never let the strip consume
    // the whole reading viewport on the smallest watches.
    private var headingScale: CGFloat { ReaderType.controlScale(readerScale * typeScale) }
    private var bookHeaderSize: CGFloat { min(12 * headingScale, size * 0.84) }
    private var chapterHeaderSize: CGFloat { min(10.5 * headingScale, size * 0.74) }
    private var detailHeaderSize: CGFloat { min(9.5 * headingScale, size * 0.65) }

    private var typeScale: CGFloat { WatchReadingTypography.typeScale(typeSize) }

    var body: some View {
        VStack(spacing: 0) {
                VStack(spacing: 2) {
                    // The book name and chapter sit above the player, in the
                    // strip and nowhere in the body of the text, and they step
                    // aside while a testament title page is the thing read.
                    heading
                    playerBar
                }
                // Reclaim a little of the space below the system clock without
                // making the controls overlap the reading area.
                .padding(.top, -4)
                .padding(.bottom, 1)
                .background(.ultraThinMaterial)
                reading
                    .frame(maxHeight: .infinity)
            }
        // Owner 2026-12-04: the New Testament title page takes the screen after
        // Malachi 4, and Matthew 1 follows it.
        .overlay {
            if let key = testamentPage {
                testamentOverlay(key)
                    .transition(.asymmetric(
                        insertion: .move(edge: .trailing),
                        removal: .move(edge: .leading)
                    ))
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .navigationBarBackButtonHidden(true)
        // Owner 2026-12-04: leaving the reader, by the back button or by the
        // swipe, stops the voice. Opening the verse sheet is not leaving.
        .onAppear {
            readerVisible = true
            if resumeFromHome && !startedCarry {
                startedCarry = true
                // The native destination has arrived; only now clear old
                // title-page state rather than invalidating the home push.
                if nav.carryOn { nav.carryOn = false }
                if nav.handover { nav.handover = false }
            }
        }
        // A fresh Play request can reach its layout task just before SwiftUI
        // marks this reader visible. If that task exits on the visibility
        // guard, retry the same pending request as soon as the reader appears;
        // otherwise Play can remain silently stranded until the chapter changes.
        .onChange(of: readerVisible) { visible in
            guard visible, startAfterFollow, !speech.active else { return }
            followRequest &+= 1
        }
        .onDisappear {
            readerVisible = false
            if picked == nil {
                speech.stop()
                resetStanzaTracking()
            }
        }
    }

    /// Keep Previous, Play/Pause, Next, Jump to Top and More on every Watch size.
    /// Secondary controls occupy the full-screen More panel.
    private var playerBar: some View {
        GeometryReader { geometry in
            let gap = 3 * uiScale
            let cell = max(1, (geometry.size.width - 4 * gap) / 5)
            HStack(spacing: gap) {
                transportButton("backward.end.fill", label: "Previous chapter",
                                disabled: !canMovePrevious, diameter: min(34 * uiScale, cell)) { move(-1) }
                transportButton(isPlayingHere && speech.playing ? "pause.fill" : "play.fill",
                                label: isPlayingHere && speech.playing ? "Pause reading" : "Read this chapter aloud",
                                disabled: startAfterFollow, diameter: min(34 * uiScale, cell)) {
                    toggleListen()
                }
                .overlay {
                    if startAfterFollow {
                        ProgressView()
                            .controlSize(.mini)
                            .tint(.primary)
                            .allowsHitTesting(false)
                    }
                }
                transportButton("forward.end.fill", label: "Next chapter",
                                disabled: store.neighbour(of: place, step: 1) == nil, diameter: min(34 * uiScale, cell)) { move(1) }

                compactToolbarButton("arrow.up.to.line", label: "Jump to Top",
                                     disabled: speech.playing || startAfterFollow,
                                     diameter: min(28 * uiScale, cell)) {
                    jumpToTopRequest &+= 1
                }

                Button {
                    showingReaderActions = true
                    // Opening the actions panel is a pause request, not a stop.
                    // Preserve the spoken position so Play can resume in place.
                    if speech.playing {
                        speech.toggle()
                    }
                } label: {
                    Image(systemName: "ellipsis")
                        .font(.system(size: min(14 * uiScale, cell * 0.55), weight: .semibold))
                        .frame(width: min(30 * uiScale, cell), height: min(30 * uiScale, cell))
                        .background(.ultraThinMaterial, in: Circle())
                        .frame(maxWidth: .infinity, minHeight: max(40, 40 * uiScale))
                        .contentShape(Rectangle())
                }
                .buttonStyle(WatchPressStyle())
                .accessibilityLabel("More reader actions")
                .accessibilityHint("Opens the full-screen More menu")
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .frame(height: max(40, 40 * uiScale))
        .padding(.horizontal, 2)
        .padding(.vertical, 0)
        .accessibilityElement(children: .contain)
        .fullScreenCover(isPresented: $showingReaderActions) {
            readerActionsPanel
        }
    }

    /// Use the same native List/navigation hierarchy as Contents. The
    /// system owns the clock and close control, and only the list scrolls.
    private var readerActionsPanel: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                List {
                    Section {
                        Button {
                            showingReaderActions = false
                            narrationGeneration &+= 1
                            speech.stop()
                            playingPlace = nil
                            nav.home()
                        } label: {
                            Label("Main Menu", systemImage: "house")
                                .kjbFont(13, bold: true)
                                .padding(.vertical, 5)
                                .frame(maxWidth: .infinity, minHeight: max(48, 48 * uiScale), alignment: .leading)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(WatchPressStyle())

                        Button {
                            showingReaderActions = false
                            narrationGeneration &+= 1
                            speech.stop()
                            playingPlace = nil
                            nav.contentsSelector()
                        } label: {
                            Label("Book Selector", systemImage: "books.vertical")
                                .kjbFont(13, bold: true)
                                .padding(.vertical, 5)
                                .frame(maxWidth: .infinity, minHeight: max(48, 48 * uiScale), alignment: .leading)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(WatchPressStyle())
                    } header: {
                        moreSectionHeader("Navigation")
                    }
                    .id("moreTop")

                    Section {
                        Button {
                            continueOn.toggle()
                        } label: {
                            HStack(spacing: 5) {
                                Label("Continue", systemImage: continueOn ? "play.rectangle.fill" : "play.rectangle")
                                Spacer(minLength: 2)
                                Text(continueOn ? "On" : "Off")
                                    .fontWeight(.semibold)
                                    .foregroundStyle(continueOn ? Color.green : Color.secondary)
                            }
                            .kjbFont(13, bold: true)
                            .padding(.vertical, 5)
                            .frame(maxWidth: .infinity, minHeight: max(48, 48 * uiScale))
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(WatchPressStyle())
                        .accessibilityLabel("Continue to next chapter")
                        .accessibilityValue(continueOn ? "On" : "Off")

                        VStack(spacing: 9) {
                            Text("Speed \(min(4, max(1, speed)))")
                                .kjbFont(13, bold: true)
                                .frame(maxWidth: .infinity)
                            HStack(spacing: 10) {
                                Button { speed = max(1, speed - 1) } label: {
                                    Image(systemName: "minus")
                                        .frame(maxWidth: .infinity, minHeight: max(34, 34 * uiScale))
                                }
                                .disabled(speed <= 1)
                                .accessibilityLabel("Slower")
                                Button { speed = min(4, speed + 1) } label: {
                                    Image(systemName: "plus")
                                        .frame(maxWidth: .infinity, minHeight: max(34, 34 * uiScale))
                                }
                                .disabled(speed >= 4)
                                .saturation(speed >= 4 ? 0 : 1)
                                .opacity(speed >= 4 ? 0.45 : 1)
                                .accessibilityLabel("Faster")
                            }
                            .buttonStyle(.bordered)
                        }
                        .padding(.vertical, 9 * uiScale)

                        Button {
                            narrationGeneration &+= 1
                            resumeAfterFollow = false
                            startAfterFollow = false
                            speech.stop()
                            playingPlace = nil
                            showingReaderActions = false
                        } label: {
                            Label("Stop", systemImage: "stop.fill")
                                .kjbFont(13, bold: true)
                                .padding(.vertical, 5)
                                .frame(maxWidth: .infinity, minHeight: max(48, 48 * uiScale), alignment: .leading)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(WatchPressStyle())
                        .disabled(!speech.active && !startAfterFollow)
                    } header: {
                        moreSectionHeader("Playback")
                    }

                    Section {
                        VStack(spacing: 9) {
                            Text("App size \(fontStep + 3)")
                                .kjbFont(13, bold: true)
                                .frame(maxWidth: .infinity)
                            HStack(spacing: 10) {
                                Button { fontStep = max(-2, fontStep - 1) } label: {
                                    Image(systemName: "minus")
                                        .frame(maxWidth: .infinity, minHeight: max(34, 34 * uiScale))
                                }
                                .disabled(fontStep <= -2)
                                .accessibilityLabel("Decrease app size")
                                Button { fontStep = min(6, fontStep + 1) } label: {
                                    Image(systemName: "plus")
                                        .frame(maxWidth: .infinity, minHeight: max(34, 34 * uiScale))
                                }
                                .disabled(fontStep >= 6)
                                .saturation(fontStep >= 6 ? 0 : 1)
                                .opacity(fontStep >= 6 ? 0.45 : 1)
                                .accessibilityLabel("Increase app size")
                            }
                            .buttonStyle(.bordered)
                        }
                        .padding(.vertical, 9 * uiScale)

                        Button {
                            let fonts = ReaderFont.allCases
                            let index = fonts.firstIndex(of: face) ?? 0
                            faceRaw = fonts[(index + 1) % fonts.count].rawValue
                        } label: {
                            HStack {
                                Label(face.label, systemImage: "textformat")
                                    .fixedSize(horizontal: false, vertical: true)
                                Spacer(minLength: 2)
                                Image(systemName: "arrow.triangle.2.circlepath")
                                    .foregroundStyle(.secondary)
                            }
                            .kjbFont(13)
                            .padding(.vertical, 5)
                            .frame(maxWidth: .infinity, minHeight: max(48, 48 * uiScale))
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(WatchPressStyle())
                        .accessibilityLabel("Typeface")
                        .accessibilityValue(face.label)
                    } header: {
                        moreSectionHeader("Text")
                    }
                }
                .scrollIndicators(.visible)
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button {
                            withAnimation(.easeInOut(duration: 0.3)) {
                                proxy.scrollTo("moreTop", anchor: .top)
                            }
                        } label: {
                            Label("Top", systemImage: "arrow.up")
                        }
                        .accessibilityLabel("Jump to top of More")
                    }
                }
            }
            .navigationTitle("More")
        }
    }

    private func moreSectionHeader(_ title: String) -> some View {
        Text(title)
            .kjbFont(13, bold: true)
            .foregroundStyle(.primary)
            .frame(maxWidth: .infinity, alignment: .center)
            .padding(.top, 12 * uiScale)
            .padding(.bottom, 6 * uiScale)
            .accessibilityAddTraits(.isHeader)
    }

    /// Owner 2026-12-04: the full book name with the chapter beneath it, docked
    /// above the words so it stays in view while the chapter scrolls.
    private var heading: some View {
        VStack(spacing: 0) {
            HStack(alignment: .center, spacing: 2) {
                Button { dismiss() } label: {
                    Image(systemName: "chevron.left")
                        .font(.system(size: 14, weight: .semibold))
                        .frame(width: 24, height: 24)
                        .contentShape(Rectangle())
                }
                .buttonStyle(WatchPressStyle())
                .accessibilityLabel("Back")
                // The back button no longer forces a full-height title row.
                // Stack both labels tightly beside it to reclaim verse space.
                VStack(spacing: 0) {
                    Text(store.book(place.abbr)?.fullName ?? place.abbr)
                        .font(face.font(bookHeaderSize, bold: true))
                        // Owner 2026-12-05: the book name and the chapter light while
                        // the voice announces them, as the television's docked head
                        // does. In Psalm 119 the stanza name took the light instead, so
                        // the announcement had none and the strip looked wrong.
                        .background(
                            RoundedRectangle(cornerRadius: 3)
                                .fill(announcing ? Color.accentColor.opacity(0.30) : Color.clear)
                        )
                        // Owner 2026-12-04: the book name is centred and fits on one
                        // line when it can; a name too long for the width wraps at whole
                        // words onto a second row, never broken mid-word, and only a
                        // name too long for two rows shrinks a little.
                        .multilineTextAlignment(.center)
                        .lineLimit(2)
                        .minimumScaleFactor(0.75)
                        .frame(maxWidth: .infinity)
                        .fixedSize(horizontal: false, vertical: true)
                    Text("Chapter \(place.chapter)")
                        .font(face.font(chapterHeaderSize))
                        .background(
                            RoundedRectangle(cornerRadius: 3)
                                .fill(announcing ? Color.accentColor.opacity(0.30) : Color.clear)
                        )
                }
                .frame(maxWidth: .infinity)
                Color.clear.frame(width: 24, height: 1)
                    .accessibilityHidden(true)
            }
            // Narration hands the name to the strip as the first verse begins.
            // Manual reading uses the actual bottom edge of the printed label.
            if let stanza = stripStanza {
                Text(AttributedString.verse(stanza.uppercased(), size: detailHeaderSize, face: face))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                    .frame(maxWidth: .infinity)
                    .padding(.top, 3 * uiScale)
            }
            // Owner 2026-12-04: the subscript sits in the strip with the book
            // name and chapter, so the chapter's opening line stays in view
            // instead of scrolling away, and the body of the text does not
            // repeat it. Bracketed words stay italic.
            if let sub = store.front.subscriptText(place.abbr, place.chapter) {
                Text(searchMarked(AttributedString.frontMatter(sub, size: detailHeaderSize, face: face),
                                  kind: .superscription))
                    // Apply the wash to the text itself, just like the book
                    // title above; layout and top spacing must not enlarge it.
                    .background(
                        RoundedRectangle(cornerRadius: 3)
                            .fill(speech.active && speech.spoken == .front
                                  ? Color.accentColor.opacity(0.30) : Color.clear)
                    )
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity)
                    .padding(.top, 3 * uiScale)
            }
        }
        .dynamicTypeSize(.medium)
        .frame(maxWidth: .infinity)
        .padding(.bottom, 2 * uiScale)
    }

    /// Owner 2026-12-05: the voice is on the book name and chapter, so the strip
    /// lights those two and nothing else.
    private var announcing: Bool {
        speech.active && speech.spoken == .announcement
    }

    /// Owner 2026-12-05: the voice is on a stanza name, which the page carries and
    /// lights; the strip never lights.
    private var namingNow: Bool {
        speech.playing && speech.onHeading
    }

    /// The strip follows the verse at the top of the visible reading area,
    /// whether speech is playing or not. Playback scrolls this same area as the
    /// spoken verse advances; if the reader manually scrolls during playback,
    /// the visible position takes over immediately instead of the stale spoken
    /// verse pinning the strip to an earlier stanza.
    /// Choose the first verse row that actually intersects the top edge of
    /// the reading viewport. Measuring both edges prevents a later stanza from
    /// being selected just because its row begins within an arbitrary 24pt band.
    /// Scroll narration only when the next verse is out of view or is
    /// approaching the lower edge. A verse that is already comfortably readable
    /// stays where it is; highlighting still advances independently.
    private func needsNarrationFollow(_ verse: Int) -> Bool {
        guard screenHeight > 0,
              let top = geometry.rowTops[verse],
              let height = geometry.rowHeights[verse], height > 0 else {
            return true
        }
        // A fully visible verse can be read right down to the bottom edge.
        // Do not move it merely because it is close to that edge.
        // Geometry is quantised to four points; allow two points of tolerance.
        let bottom = top + height
        return top < -2 || bottom > screenHeight + 2
    }

    private func updateTopVerse(frames: [Int: CGRect]) {
        var crossing: (number: Int, top: CGFloat)?
        var visible: (number: Int, top: CGFloat)?
        var tops: [Int: CGFloat] = [:]
        tops.reserveCapacity(frames.count)
        for (number, frame) in frames {
            tops[number] = (frame.minY / 4).rounded() * 4
            geometry.rowHeights[number] = frame.height
            if frame.minY <= 0 && frame.maxY > 0,
               crossing == nil || frame.minY > (crossing?.top ?? -.infinity) {
                crossing = (number, frame.minY)
            }
            if frame.maxY > 0 && (screenHeight <= 0 || frame.minY < screenHeight),
               visible == nil || frame.minY < (visible?.top ?? .infinity) {
                visible = (number, frame.minY)
            }
        }
        geometry.rowTops = tops
        let candidate = crossing?.number ?? visible?.number
        #if os(visionOS)
        // Lazy layout can briefly publish no rows during a scroll.
        if let candidate, candidate != topVerse { topVerse = candidate }
        #else
        if candidate != topVerse { topVerse = candidate }
        #endif
        if jumpingPsalmTop {
            finishPsalmTopIfAnchored()
            return
        }
        updateStanzaHeadingVisibility()
    }

    private var currentStanzaVerse: Verse? {
        // The visible reading position is authoritative, whether the voice is
        // playing, paused, or stopped. Playback already scrolls this viewport
        // as it advances, while manual scrolling must immediately take over
        // and move the stanza indicator in either direction.
        // Never pin the strip to speech.current: that prevents manual scrolling
        // from changing the stanza while narration is active or paused.
        // Never fall back to verse 1: an empty LazyVStack preference during a
        // scroll transition must not send Psalm 119 back to ALEPH.
        guard let n = topVerse else { return nil }
        return verses.last { $0.n <= n && $0.h != nil }
    }

    private var stripStanza: String? {
        if jumpingPsalmTop { return frozenJumpStanza }
        #if os(visionOS)
        // Keep the previous stanza until the new printed heading has fully
        // crossed the top of the reading viewport, even during narration.
        guard let current = currentStanzaVerse else { return nil }
        if currentStanzaHeadingVisible {
            return verses.last { $0.n < current.n && $0.h != nil }?.h
        }
        return current.h
        #else
        if speech.playing, let n = promotingStanza {
            return verses.first { $0.n == n }?.h
        }
        return currentStanzaHeadingVisible ? nil : currentStanzaVerse?.h
        #endif
    }

    private func finishStanzaPromotion() {
        guard !jumpingPsalmTop else { return }
        guard let n = promotingStanza, topVerse == n,
              let bottom = geometry.stanzaBottoms[n], bottom <= 0 else { return }
        promotingStanza = nil
    }

    /// True while the current stanza's printed heading is still on screen.
    /// Until row geometry arrives, treat it as visible to avoid a duplicate
    /// strip label during the first render.
    private func updateStanzaHeadingVisibility() {
        guard !jumpingPsalmTop else {
            finishPsalmTopIfAnchored()
            return
        }
        let visible: Bool
        if let headingVerse = currentStanzaVerse {
            if let bottom = geometry.stanzaBottoms[headingVerse.n] {
                visible = bottom > 0
            } else {
                visible = topVerse.map { $0 < headingVerse.n } ?? true
            }
        } else {
            visible = true
        }
        if currentStanzaHeadingVisible != visible { currentStanzaHeadingVisible = visible }
    }

    /// The strip stays unchanged throughout the explicit jump; only reveal
    /// ALEPH when verse 1 is actually at the top and its printed name is above it.
    private func finishPsalmTopIfAnchored() {
        guard jumpingPsalmTop, jumpScrollSettled,
              let first = verses.first, first.h != nil, topVerse == first.n,
              let bottom = geometry.stanzaBottoms[first.n], bottom <= 0,
              let top = geometry.rowTops[first.n], top <= 4,
              top + (geometry.rowHeights[first.n] ?? 0) > 0 else { return }
        var transaction = Transaction(animation: nil)
        transaction.disablesAnimations = true
        withTransaction(transaction) {
            currentStanzaHeadingVisible = false
            promotingStanza = nil
            clearPsalmTopJump()
        }
    }

    private func clearPsalmTopJump() {
        jumpingPsalmTop = false
        frozenJumpStanza = nil
        jumpScrollSettled = false
    }

    /// The testament title page: read it, or carry on into its first chapter.
    private func testamentOverlay(_ key: String) -> some View {
        VStack(spacing: 6) {
            ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: 0) {
                    // Owner 2026-12-05: this copy of the title page follows the
                    // voice down its lines too, so both ways of opening it behave
                    // the same and neither reads off the bottom of the watch.
                    ForEach(Array(store.front.testamentLines(key).enumerated()), id: \.offset) { index, line in
                        let blank = line.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                        let spokenIndex = store.front.testamentLines(key).prefix(index).filter {
                            !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                        }.count
                        if blank {
                            Color.clear.frame(height: 8)
                        } else {
                        Text(line)
                            .kjbFont(line.count > 14 ? 11 : 14)
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                            .background(
                                RoundedRectangle(cornerRadius: 3)
                                    .fill(speech.spoken == .frontLine(spokenIndex)
                                          ? Color.gray.opacity(0.30) : Color.clear)
                            )
                            .padding(.horizontal, 2)
                            .padding(.top, watchTestamentGapBefore(spokenIndex, key: key))
                            .id(spokenIndex)
                        }
                    }
                }
                .frame(maxWidth: .infinity)
                .padding(.bottom, 10)
            }
            .clipped()
            .padding(.top, 8)
            .onChange(of: jumpToTopRequest) { _ in
                withAnimation(.easeInOut(duration: 0.3)) {
                    proxy.scrollTo(0, anchor: .top)
                }
            }
            .onChange(of: speech.spoken) { spoken in
                guard case .frontLine(let index) = spoken else { return }
                withTransaction(Transaction(animation: nil)) { proxy.scrollTo(index, anchor: .center) }
            }
            }
            HStack(spacing: 8) {
                // The New Testament cover has a distinct Previous action to
                // Malachi 4; Back to Menu is fixed in the top clock strip.
                if key == "new" {
                    Button { openPrevious(Place(abbr: "MAL", chapter: 4)) } label: {
                        Image(systemName: "chevron.left")
                            .kjbFont(12)
                    }
                    .accessibilityLabel("Previous: Malachi 4")
                }
                Button { readTestament(key) } label: {
                    Label(speech.playing ? "Pause" : "Listen",
                          systemImage: speech.playing ? "pause.fill" : "play.fill")
                        .kjbFont(12)
                }
                // Owner 2026-12-05: the way on is an arrow beside the way back, so
                // the two buttons read as one pair and no word is needed.
                Button { openFirstChapter(key, autoRead: false) } label: {
                    Image(systemName: "chevron.right")
                        .kjbFont(12)
                }
                .accessibilityLabel("Continue to \(store.reference(key == "old" ? "GEN" : "MAT", 1))")
            }
            .padding(.bottom, 2)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(Color.black)
        // Owner 2026-12-05: the page starts its own reading the moment it takes
        // the screen, line by line, instead of relying on a timer fired from the
        // chapter behind it. A stop from that chapter can land just after, so if
        // the page is still silent a moment later it starts once more; a page
        // already speaking is never started twice.
        .onAppear {
            guard pageCarry else { return }
            pageCarry = false
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
                readTestament(key, force: true)
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
                    if !speech.active { readTestament(key, force: true) }
                }
            }
        }
    }

    private func testamentReadingLines(_ key: String) -> [String] {
        store.front.testamentLines(key).filter {
            !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        }
    }

    /// Owner 2026-12-05: a page that took the screen by itself reads even if the
    /// voice still reports itself busy from the chapter just finished. That stale
    /// state was why the page sometimes sat silent after Malachi and sometimes
    /// read: the tap turned into a pause instead of a start.
    private func readTestament(_ key: String, force: Bool = false) {
        // Pause and resume keep their place on the page.
        if !force, speech.active { speech.toggle(); return }
        narrationGeneration &+= 1
        let request = narrationGeneration
        speech.stop()
        // Numbered, so each line lights as it is read; Continue then carries
        // on into the first chapter.
        speech.read(lines: testamentReadingLines(key), speed: speed, numbered: true) {
            // A manual Next/Back cancels this hand-off; only a naturally
            // completed title-page narration may continue into the chapter.
            guard narrationGeneration == request, testamentPage == key else { return }
            // Respect the same Continue preference as every other handover.
            // When it is off, finish the title page and remain there.
            if continueOn { openFirstChapter(key, autoRead: true) }
        }
    }

    /// Owner 2026-12-05: back out of a title page into the chapter that stands
    /// before it, so the page can be left the way it was entered.
    private func openPrevious(_ previous: Place) {
        narrationGeneration &+= 1
        speech.stop()
        automaticPageHandoff = false
        testamentPage = nil
        place = previous
        load()
    }

    private func openFirstChapter(_ key: String, autoRead: Bool = false) {
        let next = Place(abbr: key == "old" ? "GEN" : "MAT", chapter: 1)
        narrationGeneration &+= 1
        let request = narrationGeneration
        automaticPageHandoff = autoRead
        speech.stop()
        withAnimation(.easeInOut(duration: 0.35)) {
            testamentPage = nil
            place = next
        }
        load()

        // Manual Next from a title page is always silent, even when the
        // global Continue preference is enabled. Clear any queued carry-over
        // request so the chapter task cannot mistake this navigation for an
        // automatic narration hand-off.
        guard autoRead else {
            nav.carryOn = false
            pageCarry = false
            return
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) {
            guard narrationGeneration == request,
                  place.abbr == next.abbr,
                  place.chapter == next.chapter,
                  !speech.active else { return }
            listen(from: nil)
            automaticPageHandoff = false
        }
    }

    private var reading: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    // The Psalm's superscription sits above verse 1, italic and
                    // centred, exactly where the phone puts it.
                    // Owner 2026-12-04: the hint is at the head of the chapter,
                    // where it is seen, not at the foot below everything else.
                    Color.clear.frame(height: 0).id(0)
                    if !speech.active {
                        Text("Hold a verse, or tap the bookmark, to save it with a highlight colour or listen from it.")
                            // The head of the chapter, so a new chapter can be
                            // scrolled to its very top.
                            .kjbFont(8)
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                            .frame(maxWidth: .infinity)
                            .padding(.bottom, 2)
                    }
                    ForEach(verses) { verse in
                        verseRow(verse)
                            // Owner 2026-12-04: the paragraph gap sits above a
                            // pilcrow verse, not beside the mark.
                            .padding(.top, verse.startsParagraph ? 10 : 0)
                            .id(verse.n)
                            // A tap used to open the verse menu, which fought the
                            // scroll gesture. Hold instead, so dragging always
                            // scrolls and the menu still opens.
                            .onLongPressGesture(minimumDuration: 0.35) { picked = verse }
                            // A VoiceOver reader cannot hold a verse, so the same
                            // menu is offered as an action.
                            .accessibilityElement(children: .combine)
                            .accessibilityAction(named: Text("Verse actions")) { picked = verse }
                    }
                    // The book's colophon closes the last chapter, and the two
                    // end markers close Malachi and Revelation.
                    if let colophon = store.front.colophonText(place.abbr, place.chapter) {
                        VStack(spacing: 3) {
                            ForEach(Array(colophonLines(colophon).enumerated()), id: \.offset) { index, line in
                                Text(searchMarked(AttributedString.frontMatter(line, size: size, face: face),
                                                  kind: .colophon))
                                    .background(
                                        RoundedRectangle(cornerRadius: 3)
                                            .fill(speech.active && speech.spoken == .endLine(index)
                                                  ? Color.accentColor.opacity(0.30) : Color.clear)
                                    )
                                    .multilineTextAlignment(.center)
                                    .fixedSize(horizontal: false, vertical: true)
                                    .frame(maxWidth: .infinity)
                                    .id("end-\(index)")
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.top, 8)
                    }
                    if let end = store.front.endMarker(place.abbr, place.chapter) {
                        Text(end)
                            .font(face.font(size, bold: true))
                            .tracking(2)
                            .textCase(.uppercase)
                            // Owner 2026-12-05: the closing marker is the
                            // text's own colour, not a faded grey.
                            .multilineTextAlignment(.center)
                            .frame(maxWidth: .infinity)
                            .padding(.top, 10)
                            // Owner 2026-12-05: the closing marker lights too.
                            .background(
                                RoundedRectangle(cornerRadius: 4)
                                    .fill(speech.active && speech.spoken == .end
                                          ? Color.accentColor.opacity(0.30) : Color.clear)
                            )
                            .id("end")
                    }
                    // Chapter navigation belongs at the foot of the reading
                    // page on both sides. Hide the pair during narration so
                    // neither control intrudes beneath the final verses.
                    if !speech.active && testamentPage == nil && !automaticPageHandoff {
                        HStack(spacing: 12) {
                            if canMovePrevious {
                                Button {
                                    move(-1)
                                } label: {
                                    if place.abbr == "GEN" && place.chapter == 1 {
                                        Text("‹ Old Testament")
                                    } else if let previous = store.neighbour(of: place, step: -1) {
                                        Text("‹ \(store.reference(previous.abbr, previous.chapter))")
                                    } else {
                                        Text("‹ Previous")
                                    }
                                }
                                .kjbFont(12)
                                .lineLimit(1)
                                .minimumScaleFactor(0.7)
                            }
                            Spacer(minLength: 0)
                            if let next = store.neighbour(of: place, step: 1) {
                                Button("\(store.reference(next.abbr, next.chapter)) ›") { move(1) }
                                    .kjbFont(12)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.7)
                            } else if place.abbr == "MAL" && place.chapter == 4 {
                                Button("New Testament ›") { move(1) }
                                    .kjbFont(12)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.7)
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.top, 6)
                    }

                }
                .padding(.horizontal, 3)
                .padding(.bottom, 8)
            }
            .opacity(jump == nil ? 1 : 0)
            .allowsHitTesting(jump == nil)
            .scrollIndicators(.visible)
            .coordinateSpace(name: "kjbScroll")
            .background(
                GeometryReader { g in
                    Color.clear
                        .onAppear { screenHeight = g.size.height }
                        .onChange(of: g.size.height) { screenHeight = $0 }
                }
            )
            .onPreferenceChange(SpokenTextFrames.self) { frames in
                let previous = speech.current.flatMap { geometry.spokenTextFrames[$0] }
                geometry.spokenTextFrames = frames
                if let line = spokenLineObserver.latest,
                   let frame = frames[line.verse],
                   previous?.size != frame.size {
                    followRenderedLine(line, proxy: proxy)
                }
            }
            .onReceive(spokenLineObserver.changes) { line in
                followRenderedLine(line, proxy: proxy)
            }
            .onChange(of: screenHeight) { _ in
                if let line = spokenLineObserver.latest {
                    followRenderedLine(line, proxy: proxy)
                }
            }
            .onPreferenceChange(RowFrames.self) { frames in
                updateTopVerse(frames: frames)
                finishStanzaPromotion()

                // Fresh playback is started by the explicit request task below,
                // not by this preference callback. A preference value may not
                // change when the reader is already at the top, which previously
                // left Play waiting forever for a callback that never arrived.
            }
            .onPreferenceChange(StanzaBottom.self) { bottoms in
                // Preserve the zero crossing even when rounding scroll positions
                // to four-point buckets. A partly visible label stays in the text.
                let measured = bottoms.mapValues { max(0, ($0 / 4).rounded(.up) * 4) }
                if geometry.stanzaBottoms != measured {
                    geometry.stanzaBottoms = measured
                    updateStanzaHeadingVisibility()
                    finishStanzaPromotion()
                }
            }
            .task(id: "\(place.abbr)-\(place.chapter)") {
                load()
                // A chapter opened by Continue on a title page waits for the
                // navigation animation to finish before the Watch starts speaking.
                if !resumeFromHome, (carryOn || nav.carryOn), !startedCarry {
                    startedCarry = true
                    nav.carryOn = false
                    speech.beginHandover()
                    try? await Task.sleep(nanoseconds: 950_000_000)
                    // Settings and other pushed pages can leave this reader
                    // underneath the navigation stack. Do not let the delayed
                    // Continue hand-off start audio after the reader has gone
                    // off-screen (for example, while changing the font).
                    guard !Task.isCancelled, readerVisible else { return }
                    if !speech.active { listen(from: nil) }
                }

                guard let target = jump else {
                    // Owner 2026-12-04: a new chapter opens at its head, whether
                    // it was reached from the strip or from the foot of the
                    // chapter, instead of holding the old scroll position.
                    proxy.scrollTo(0, anchor: .top)
                    return
                }
                // Wait for the destination row and viewport, even if the
                // navigation appearance callback has not fired yet.
                for _ in 0..<20 {
                    if readerVisible, screenHeight > 0,
                       geometry.rowHeights[target] != nil { break }
                    try? await Task.sleep(nanoseconds: 25_000_000)
                    guard !Task.isCancelled else { return }
                }
                guard !Task.isCancelled, jump == target else { return }
                var transaction = Transaction(animation: nil)
                transaction.disablesAnimations = true
                let top = geometry.rowTops[target]
                let height = geometry.rowHeights[target]
                let fullyVisible = top.map { y in
                    y >= 0 && y + (height ?? screenHeight + 1) <= screenHeight
                } ?? false
                if !fullyVisible {
                    withTransaction(transaction) {
                        proxy.scrollTo(target, anchor: .top)
                    }
                    await Task.yield()
                }
                guard !Task.isCancelled else { return }
                jump = nil
            }
            // Reading aloud owns the scroll: the verse being spoken is brought
            // into the middle of the screen as it changes. A verse taller than
            // the screen is brought in from its top instead, so its beginning is
            // never hidden above the middle.
            // Owner 2026-12-04: a new speed is heard at once. The voice cannot
            // change pace mid-utterance, so the chapter starts again from the
            // verse being read, with no announcement in the way.
            // Owner 2026-12-05: a speed stored above six is brought back inside
            // the watch's range as the chapter opens.
            .onAppear { speed = min(4, max(1, speed)) }
            .onChange(of: speed) { _ in
                // Restart the current verse at the new rate, not the chapter.
                // Then explicitly request the reader to follow that verse:
                // after a stop/restart the spoken verse can be the same number,
                // so relying only on its change event can leave the screen still.
                guard speech.playing, playingPlace == place, let verse = speech.current else { return }
                speech.stop()
                listen(from: verse, announce: false)
                followRequest &+= 1
            }
            .onChange(of: followRequest) { _ in
                clearPsalmTopJump()
                updateStanzaHeadingVisibility()
                // A Play press is an explicit reposition request. On Watch,
                // animated scrolls queue behind one another and feel very slow;
                // use a single immediate alignment, then one short layout settle.
                var transaction = Transaction()
                transaction.disablesAnimations = true

                if !speech.active {
                    if startAfterFollow, !verses.isEmpty {
                        // Always return to the opening before a fresh chapter
                        // read. Then wait explicitly for layout instead of
                        // depending on a preference callback that may not fire
                        // when the scroll position was already unchanged.
                        withTransaction(transaction) {
                            proxy.scrollTo(0, anchor: .top)
                        }
                        let request = freshStartRequest
                        let firstVerse = verses.first?.n ?? 1
                        Task { @MainActor in
                            // A row can report a non-zero frame before SwiftUI
                            // has finished the scroll/layout pass. Starting speech
                            // at that point makes the first callbacks race the
                            // TextRenderer's initial layout; reopening a chapter
                            // happens to give that layout time to settle.
                            // Require the opening row to be visible and its frame
                            // stable across several samples before starting voice.
                            var stableSamples = 0
                            var previousTop: CGFloat?
                            var previousHeight: CGFloat?
                            for _ in 0..<12 {
                                guard startAfterFollow,
                                      freshStartRequest == request,
                                      readerVisible, !speech.active else { return }

                                let top = geometry.rowTops[firstVerse]
                                let height = geometry.rowHeights[firstVerse] ?? 0
                                let visible = top.map {
                                    screenHeight > 0 && $0 >= -4 && $0 < screenHeight
                                } ?? false
                                if let top, height > 0, visible,
                                   let oldTop = previousTop,
                                   let oldHeight = previousHeight,
                                   abs(top - oldTop) < 0.5,
                                   abs(height - oldHeight) < 0.5 {
                                    stableSamples += 1
                                } else {
                                    stableSamples = 0
                                }
                                previousTop = top
                                previousHeight = height
                                if stableSamples >= 3 { break }
                                try? await Task.sleep(nanoseconds: 50_000_000)
                            }
                            guard startAfterFollow,
                                  freshStartRequest == request,
                                  readerVisible, !speech.active else { return }
                            // Layout readiness is best-effort: a tall heading or
                            // missing geometry callback must never strand Play.
                            // After the bounded wait, start the valid request.
                            // Let TextRenderer receive one final settled frame
                            // before AVSpeechSynthesizer emits its first range.
                            try? await Task.sleep(nanoseconds: 100_000_000)
                            guard startAfterFollow,
                                  freshStartRequest == request,
                                  readerVisible, !speech.active else { return }
                            startAfterFollow = false
                            listen(from: nil)
                        }
                    } else {
                        let target: AnyHashable = speech.spoken == .end
                            ? AnyHashable("end") : AnyHashable(0)
                        withTransaction(transaction) {
                            proxy.scrollTo(target, anchor: .top)
                        }
                        if resumeAfterFollow {
                            Task { @MainActor in
                                try? await Task.sleep(nanoseconds: 140_000_000)
                                guard resumeAfterFollow, speech.paused else { return }
                                resumeAfterFollow = false
                                speech.toggle()
                            }
                        }
                    }
                    return
                }

                if let verse = speech.current {
                    let height = geometry.rowHeights[verse] ?? 0
                    let currentTop = geometry.rowTops[verse]
                    let currentHeight = geometry.rowHeights[verse] ?? 0
                    let alreadyVisible = currentTop.map {
                        $0 < screenHeight && $0 + currentHeight > 0
                    } ?? false
                    if resumeAfterFollow {
                        // Resume is an explicit return to the paused reading
                        // position: put that verse at the top before speaking.
                        withTransaction(transaction) {
                            proxy.scrollTo(verse, anchor: .top)
                        }
                    } else if currentHeight > screenHeight, screenHeight > 0 {
                        let lineHeight = size * 1.25
                        // Keep the spoken line at its current reading position.
                        let index = max(0, floor(CGFloat(speech.scrollMeter.value) * currentHeight / lineHeight))
                        let anchor = index * lineHeight / (currentHeight - screenHeight)
                        withTransaction(transaction) {
                            proxy.scrollTo(verse, anchor: UnitPoint(x: 0.5, y: min(1, max(0, anchor))))
                        }
                    } else if !alreadyVisible {
                        // Restore an off-screen verse near the middle, not at
                        // the top edge, so resuming does not shove the text up.
                        withTransaction(transaction) {
                            proxy.scrollTo(verse, anchor: .center)
                        }
                    }
                    Task { @MainActor in
                        // The first jump materialises a distant lazy row. One
                        // layout pass is enough; avoid chained animated retries.
                        try? await Task.sleep(nanoseconds: 140_000_000)
                        guard speech.active, speech.current == verse else { return }
                        let laidOutHeight = geometry.rowHeights[verse] ?? 0
                        let laidOutTop = geometry.rowTops[verse]
                        let stillVisible = laidOutTop.map {
                            $0 < screenHeight && $0 + laidOutHeight > 0
                        } ?? false
                        if resumeAfterFollow {
                            // Restore the actual line before voice resumes.
                            if let line = spokenLineObserver.latest,
                               line.chapter == chapterIdentity, line.verse == verse,
                               geometry.spokenTextFrames[verse] != nil {
                                followRenderedLine(line, proxy: proxy, restoring: true)
                            } else {
                                withTransaction(transaction) {
                                    proxy.scrollTo(verse, anchor: .top)
                                }
                            }
                        } else if laidOutHeight > screenHeight, screenHeight > 0 {
                            let lineHeight = size * 1.25
                            let index = max(0, floor(CGFloat(speech.scrollMeter.value) * laidOutHeight / lineHeight))
                            let anchor = index * lineHeight / (laidOutHeight - screenHeight)
                            withTransaction(transaction) {
                                proxy.scrollTo(verse, anchor: UnitPoint(x: 0.5, y: min(1, max(0, anchor))))
                            }
                        } else if !stillVisible {
                            withTransaction(transaction) {
                                proxy.scrollTo(verse, anchor: .center)
                            }
                        }
                        if resumeAfterFollow {
                            guard resumeAfterFollow, speech.paused else { return }
                            resumeAfterFollow = false
                            speech.toggle()
                        }
                    }
                } else {
                    let target: AnyHashable = speech.spoken == .end
                        ? AnyHashable("end") : AnyHashable(0)
                    withTransaction(transaction) {
                        proxy.scrollTo(target, anchor: .top)
                    }
                    if resumeAfterFollow {
                        Task { @MainActor in
                            try? await Task.sleep(nanoseconds: 140_000_000)
                            guard resumeAfterFollow, speech.paused else { return }
                            resumeAfterFollow = false
                            speech.toggle()
                        }
                    }
                }
            }
            .onChange(of: jumpToTopRequest) { _ in
                guard testamentPage == nil else { return }
                guard place.abbr == "PSA", place.chapter == 119,
                      let first = verses.first, first.h != nil else {
                    withAnimation(.easeInOut(duration: 0.3)) {
                        proxy.scrollTo(0, anchor: .top)
                    }
                    return
                }
                let request = jumpToTopRequest
                let landing = place
                let previous = stripStanza
                var transaction = Transaction(animation: nil)
                transaction.disablesAnimations = true
                withTransaction(transaction) {
                    frozenJumpStanza = previous
                    jumpingPsalmTop = true
                    jumpScrollSettled = false
                    promotingStanza = nil
                }
                withAnimation(.easeInOut(duration: 0.3), completionCriteria: .removed) {
                    proxy.scrollTo("verse-text-\(first.n)", anchor: .top)
                } completion: {
                    guard jumpingPsalmTop, place == landing, jumpToTopRequest == request else { return }
                    jumpScrollSettled = true
                    finishPsalmTopIfAnchored()
                    if jumpingPsalmTop {
                        // Retry once after SwiftUI's final geometry pass if the
                        // nested verse target was not fully aligned.
                        withTransaction(transaction) {
                            proxy.scrollTo("verse-text-\(first.n)", anchor: .top)
                        }
                    }
                }
            }
            .task(id: jumpingPsalmTop ? jumpToTopRequest : nil) {
                guard jumpingPsalmTop else { return }
                // Do not strand the strip if a Crown gesture interrupts the
                // native animation or the reader disappears before layout.
                let request = jumpToTopRequest
                do { try await Task.sleep(for: .milliseconds(850)) } catch { return }
                guard !Task.isCancelled, jumpingPsalmTop, request == jumpToTopRequest else { return }
                finishPsalmTopIfAnchored()
                if jumpingPsalmTop {
                    clearPsalmTopJump()
                    updateStanzaHeadingVisibility()
                }
            }
            // When a stanza name moves into the fixed strip, the following
            // verse is a new reading position even though SpeechController keeps
            // the same verse number for both the heading and its verse. Follow
            // that transition explicitly: align the verse with the top of the
            // scrollable text area. This covers every stanza, including Daleth
            // and Vau, rather than relying on a current-verse change that never
            // fires between the heading and its own verse.
            .onChange(of: speech.spoken) { spoken in
                // A new spoken part starts a fresh follow interval. In particular,
                // the final marker must not inherit the previous part's throttle bucket.
                if spoken != .end { endFollowedBucket = -1 }
                promotingStanza = nil
                guard speech.active else { return }
                switch spoken {
                case .heading(let verse):
                    guard verses.first(where: { $0.n == verse })?.h != nil else { return }
                    // First bring the printed heading into view. It remains
                    // highlighted there for the whole spoken stanza name.
                    var transaction = Transaction()
                    transaction.disablesAnimations = true
                    withTransaction(transaction) {
                        proxy.scrollTo("stanza-\(verse)", anchor: .center)
                    }
                case .verse(let verse):
                    // Move the first verse to the top when the announcement ends.
                    if verse == 1, verses.first(where: { $0.n == verse })?.h == nil {
                        followed = 0
                        withTransaction(Transaction(animation: nil)) {
                            proxy.scrollTo(verse, anchor: .top)
                        }
                        return
                    }
                    guard verses.first(where: { $0.n == verse })?.h != nil else { return }
                    followed = 0
                    // Do not wait for the scrolling preferences to catch up.
                    #if !os(visionOS)
                    promotingStanza = verse
                    finishStanzaPromotion()
                    #endif
                    var transaction = Transaction()
                    transaction.disablesAnimations = true
                    withTransaction(transaction) {
                        proxy.scrollTo("verse-text-\(verse)", anchor: .top)
                    }
                case .end:
                    withTransaction(Transaction(animation: nil)) {
                        proxy.scrollTo("end", anchor: .center)
                    }
                case .endLine(let index):
                    // Colophon lines are separate speech segments. Bring each
                    // one into view as it is spoken, just like title-page lines.
                    var transaction = Transaction()
                    transaction.disablesAnimations = true
                    withTransaction(transaction) {
                        proxy.scrollTo("end-\(index)", anchor: .center)
                    }
                default:
                    break
                }
            }
            .onChange(of: speech.current) { verse in
                guard speech.active, let verse = verse else { return }
                // Do not move a stanza heading while its name is being spoken.
                // The .spoken observer first reveals and highlights the printed
                // heading, then moves the verse text only when narration begins.
                guard !speech.onHeading else { return }
                // The spoken-part observer owns the first-verse alignment.
                guard verse != 1 else { return }
                followed = 0
                // Owner 2026-12-05: the screen only moves within the verse being
                // read. A verse already whole on the screen is read where it
                // stands, and when the screen does move it brings that verse's
                // first line to the top, so it never travels up into the verses
                // behind or down into the ones below.
                // Only treat the verse as visible when the LazyVStack has
                // actually reported its position and a measured height. An
                // off-screen row has no preference value; treating its missing
                // position as zero made verse 1 look visible after a fresh Play,
                // so the watch stayed at the reader's old scroll position.
                // Psalm 119 uses the same viewport rules; its heading-to-verse
                // transition is handled separately by the spoken observer.
                guard let top = geometry.rowTops[verse],
                      let height = geometry.rowHeights[verse], height > 0 else {
                    // An unmeasured row must still be brought into view. The
                    // explicit .spoken observer below aligns stanza-opening
                    // verses at the text area's top once the heading leaves.
                    var transaction = Transaction()
                    transaction.disablesAnimations = true
                    withTransaction(transaction) {
                        proxy.scrollTo(verse, anchor: .top)
                    }
                    return
                }
                // This callback is completion-driven: the previous utterance has
                // finished before the incoming verse is positioned. A verse that
                // fits stays still, including at the bottom of the viewport.
                guard needsNarrationFollow(verse) else { return }
                let anchor: UnitPoint
                if height > screenHeight || top < -2 {
                    anchor = .top
                } else if top < screenHeight {
                    // Reveal only the clipped tail, retaining the preceding text.
                    anchor = .bottom
                } else {
                    anchor = .top
                }
                var transaction = Transaction()
                transaction.disablesAnimations = true
                withTransaction(transaction) {
                    proxy.scrollTo(verse, anchor: anchor)
                }
            }
            // Owner 2026-12-04: a verse taller than the screen used to sit stuck
            // on its top half while the voice read on. The screen now follows the
            // voice down the verse, a step at a time.
            .onReceive(speech.scrollMeter.$value) { value in
                // watchOS 11+ follows actual rendered lines; only older
                // devices need the proportional fallback.
                if #available(watchOS 11.0, *) { return }
                guard speech.active, speech.playing,
                      case .verse(let verse)? = speech.spoken,
                      speech.current == verse,
                      let top = geometry.rowTops[verse] else { return }
                let height = geometry.rowHeights[verse] ?? 0
                guard height > screenHeight, screenHeight > 0, value > 0 else { return }
                // The scroll meter reports the actual spoken word, not the
                // one-word-ahead highlight. Keep the page still until the
                // estimated current line needs more room at the bottom.
                let lineHeight = size * 1.25
                let index = max(0, floor(CGFloat(value) * height / lineHeight))
                let lineBottom = min(height, (index + 1) * lineHeight)
                guard top + lineBottom > screenHeight + 2 else { return }
                guard Double(index) > followed else { return }
                // Reveal only as much of this verse as necessary. Never scroll
                // beyond its bottom or expose the next verse as a target.
                let overflow = height - screenHeight
                let offset = min(overflow, max(0, ceil((lineBottom - screenHeight) / lineHeight) * lineHeight))
                let anchor = offset / overflow
                followed = Double(index)
                var transaction = Transaction()
                transaction.disablesAnimations = true
                withTransaction(transaction) {
                    proxy.scrollTo(verse, anchor: UnitPoint(x: 0.5, y: anchor))
                }
            }
            // Owner 2026-12-05: the colophon and the closing marker are followed
            // too, so a colophon taller than the screen is read to its end with
            // the words still in view.
            .onReceive(speech.meter.$value) { value in
                guard speech.active, speech.spoken == .end else { return }
                // AVSpeechSynthesizer can report progress several times per word.
                // Do not enqueue a fresh Watch scroll for every callback: that can
                // saturate SwiftUI's layout work and stall the highlight and controls.
                let bucket = min(12, max(0, Int(value * 12)))
                guard bucket != endFollowedBucket else { return }
                endFollowedBucket = bucket
                var transaction = Transaction()
                transaction.disablesAnimations = true
                withTransaction(transaction) {
                    proxy.scrollTo("end", anchor: UnitPoint(x: 0.5, y: min(0.9, max(0.1, value))))
                }
            }
        }
        .sheet(item: $picked) { verse in
            VerseActions(place: place, verse: verse) { start in
                picked = nil
                if start { listen(from: verse.n) }
            }
        }
    }

    private func followRenderedLine(_ line: SpokenLinePosition, proxy: ScrollViewProxy,
                                    restoring: Bool = false) {
        guard line.chapter == chapterIdentity, speech.active,
              speech.playing || restoring,
              speech.current == line.verse, speech.spoken == .verse(line.verse),
              screenHeight > 0, let frame = geometry.spokenTextFrames[line.verse],
              frame.height > 0 else { return }

        let top = max(0, line.minY + spokenTextPadding)
        let bottom = min(frame.height, line.maxY + spokenTextPadding)
        let margin: CGFloat = 2
        if !restoring, frame.minY + top >= margin,
           frame.minY + bottom <= screenHeight - margin { return }

        let overflow = frame.height - screenHeight
        let anchor: UnitPoint
        if overflow <= 0 {
            anchor = restoring || frame.minY + top < margin ? .top : .bottom
        } else {
            let offset: CGFloat
            if bottom - top > screenHeight - 2 * margin {
                offset = top - margin
            } else if restoring || frame.minY + bottom > screenHeight - margin {
                offset = bottom - screenHeight + margin
            } else {
                offset = top - margin
            }
            anchor = UnitPoint(x: 0.5, y: min(1, max(0, offset / overflow)))
        }
        var transaction = Transaction()
        transaction.disablesAnimations = true
        withTransaction(transaction) {
            proxy.scrollTo("verse-text-\(line.verse)", anchor: anchor)
        }
    }

    private func verseRow(_ verse: Verse) -> some View {
        let mark = store.mark(place.abbr, place.chapter, verse.n)
        let searchSelected = place.verse != nil &&
            searchTarget?.selectsVerse(in: place, verse: verse.n) == true
        // Owner 2026-12-05: the stanza's name is lit on its own while it is said.
        let speaking = speech.active && speech.current == verse.n && !speech.onHeading
        // Keep verse 1's line renderer alive from the initial chapter layout.
        // Otherwise its first speech callback swaps ordinary Text for a
        // TextRenderer at the same moment the first highlight is needed.
        let prewarmFirstVerse = verse.n == verses.first?.n
        // Owner 2026-12-05: this verse carries the stanza name the voice is on.
        let namingThis = namingNow && speech.current == verse.n
        let observer = spokenLineObserver
        return VStack(alignment: .leading, spacing: 2) {
            // Keep every stanza heading in the actual chapter text as well as
            // showing the current stanza in the top strip. This means scrolling
            // backwards never leaves the reader without the printed heading.
            if let heading = verse.h {
                // Keep the printed heading in the chapter even after its name
                // moves into the fixed strip. The strip is a position indicator,
                // not a replacement for the Bible's printed stanza heading.
                Text(AttributedString.verse(heading.uppercased(), size: detailHeaderSize, face: face))
                    // Match the book-title wash: highlight only the text's
                    // own bounds, before the row's full-width layout modifiers.
                    .background(
                        RoundedRectangle(cornerRadius: 3)
                            .fill(namingThis ? Color.accentColor.opacity(0.30) : Color.clear)
                    )
                    // Keep its layout until scrolling settles, without a duplicate label.
                    .opacity(speech.playing && promotingStanza == verse.n ? 0 : 1)
                    .accessibilityHidden(speech.playing && promotingStanza == verse.n)
                    .id("stanza-\(verse.n)")
                    .background(
                        GeometryReader { g in
                            Color.clear.preference(
                                key: StanzaBottom.self,
                                value: [verse.n: g.frame(in: .named("kjbScroll")).maxY]
                            )
                        }
                    )
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity)
            }
            // Keep the scroll target alive when highlighting swaps Text for SpokenVerse.
            VStack(alignment: .leading, spacing: 0) {
                if speaking || prewarmFirstVerse {
                    SpokenVerse(text: verseText(verse),
                                verseNumber: verse.n,
                                // The printed number is the only prefix before
                                // the displayed verse text. Do not infer this from
                                // string-length differences: pilcrows and bracketed
                                // PCE text make those lengths differ.
                                skip: String("\(verse.n) ").count,
                                isActive: speaking,
                                meter: speech.meter,
                                chapter: chapterIdentity,
                                gate: observer.gate,
                                reportLine: { observer.report($0) })
                } else {
                    verseText(verse)
                }
            }
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 4)
                .padding(.vertical, spokenTextPadding)
                .frame(maxWidth: .infinity, alignment: .leading)
                .id("verse-text-\(verse.n)")
                .background {
                    if speaking {
                        GeometryReader { g in
                            Color.clear.preference(key: SpokenTextFrames.self,
                                                   value: [verse.n: g.frame(in: .named("kjbScroll"))])
                        }
                    }
                }
                .background(
                    RoundedRectangle(cornerRadius: 5)
                        .fill(searchSelected ? Color.gray.opacity(0.28) : (mark?.color.opacity(0.32) ?? Color.clear))
                )
        }
        .contentShape(Rectangle())
        // Owner 2026-12-04: the row reports its own height, so the reader knows
        // whether the verse fits on the screen.
        .background(
            GeometryReader { g in
                let frame = g.frame(in: .named("kjbScroll"))
                Color.clear.preference(key: RowFrames.self, value: [verse.n: frame])
            }
        )
    }

    /// Smaller visual controls for the five-button Watch toolbar. The
    /// flexible frame preserves a generous hit region while the icon stays compact.
    private func compactToolbarButton(_ systemName: String, label: String,
                                      disabled: Bool = false, diameter: CGFloat = 28,
                                      action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: systemName)
                .font(.system(size: min(13 * uiScale, diameter * 0.55), weight: .semibold))
                .frame(width: diameter, height: diameter)
                .background(.ultraThinMaterial, in: Circle())
                .frame(maxWidth: .infinity, minHeight: max(36, 36 * uiScale))
                .contentShape(Rectangle())
        }
        .buttonStyle(WatchPressStyle())
        .disabled(disabled)
        .accessibilityLabel(label)
    }

    /// A transport control with identical dimensions, so state changes never
    /// alter the top-bar layout or move adjacent controls.
    private func transportButton(_ systemName: String, label: String,
                                 disabled: Bool = false, hint: String? = nil, diameter: CGFloat = 34,
                                 action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: systemName)
                .font(.system(size: min(15 * uiScale, diameter * 0.55), weight: .semibold))
                .frame(width: diameter, height: diameter)
                .background(.ultraThinMaterial, in: Circle())
                .frame(maxWidth: .infinity, minHeight: max(40, 40 * uiScale))
                .contentShape(Rectangle())
        }
        .buttonStyle(WatchPressStyle())
        .disabled(disabled)
        .accessibilityLabel(label)
        .accessibilityHint(hint ?? "")
    }

    /// Secondary reader destinations share the same large, predictable hit area.
    private func barButton(_ systemName: String, label: String,
                           disabled: Bool = false,
                           action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: systemName)
                .font(.system(size: 15 * uiScale, weight: .semibold))
                .frame(width: 34 * uiScale, height: 34 * uiScale)
                .background(.ultraThinMaterial, in: Circle())
                .frame(maxWidth: .infinity, minHeight: max(40, 40 * uiScale))
                .contentShape(Rectangle())
        }
        .buttonStyle(WatchPressStyle())
        .disabled(disabled)
        .accessibilityLabel(label)
    }

    /// Owner 2026-12-04: the bookmark opens the verse actions for the verse
    /// being read, or for the first verse when nothing is playing.
    private func verseActions() {
        let number = (speech.active ? speech.current : nil) ?? verses.first?.n
        guard let number = number, let verse = verses.first(where: { $0.n == number }) else { return }
        picked = verse
    }

    private func verseText(_ verse: Verse) -> Text {
        // Format each verse once per chapter/font/search configuration instead
        // of rebuilding the attributed text for every speech/scroll update.
        let identity = "\(chapterIdentity)|\(size)|\(face.rawValue)|\(place.verse ?? 0)|\(searchTarget?.query ?? "")"
        if textCache.identity != identity {
            textCache.identity = identity
            textCache.values.removeAll(keepingCapacity: true)
        }
        if let cached = textCache.values[verse.n] { return cached }
        var number = AttributedString("\(verse.n) ")
        number.font = face.font(size * 0.6, bold: true)
        number.foregroundColor = .red
        let words = AttributedString.verse(verse.t, size: size, face: face)
        let result = Text(number + searchMarked(words, kind: .verse, verse: verse.n))
        textCache.values[verse.n] = result
        return result
    }

    private func searchMarked(_ text: AttributedString, kind: SearchHit.Kind, verse: Int? = nil) -> AttributedString {
        // Leaving the result chapter drops the search landing, even when a
        // later chapter has a verse with the same number.
        guard place.verse != nil,
              let term = searchTarget?.term(for: kind, in: place, verse: verse) else { return text }
        return text.marking(term)
    }

    /// The first chapters have a Previous destination: their testament title page.
    private var canMovePrevious: Bool {
        (place.abbr == "GEN" && place.chapter == 1)
            || (place.abbr == "MAT" && place.chapter == 1)
            || store.neighbour(of: place, step: -1) != nil
    }

    /// Owner 2026-12-04: true when the voice belongs to the chapter on screen.
    private var isPlayingHere: Bool { speech.active && playingPlace == place }

    /// Play reads this chapter; Pause only pauses this chapter. A voice left
    /// over from another chapter is stopped first, so Play never plays elsewhere.
    private func toggleListen() {
        if let key = testamentPage { readTestament(key); return }
        if isPlayingHere {
            // A pause/resume does not emit a new current-verse event. Explicitly
            // request a scroll to the voice's saved word-highlight position
            // before resuming, so Play works after the reader has been scrolled
            // elsewhere on the watch.
            if speech.paused {
                // The More panel pauses narration before changing preferences.
                // A changed speed takes effect at the current verse, never by
                // restarting the chapter; ordinary resume retains its word position.
                if narrationSpeed != speed, let verse = speech.current {
                    speech.stop()
                    listen(from: verse, announce: false)
                    followRequest &+= 1
                    return
                }
                // Defer resume until followRequest has scrolled to the saved
                // spoken verse and the lazy row has completed layout.
                resumeAfterFollow = true
                followRequest &+= 1
                return
            }
            speech.toggle()
            return
        }
        narrationGeneration &+= 1
        speech.stop()
        playingPlace = nil
        // On a fresh start, first position the page at verse 1 or its stanza
        // heading. The matching request task waits for layout, with a timeout,
        // before starting the chapter announcement and narration.
        freshStartRequest &+= 1
        startAfterFollow = true
        followRequest &+= 1
    }

    /// Clear all viewport-derived Psalm 119 stanza state when the reader
    /// changes chapter or leaves the reader. Pause/resume deliberately does
    /// not call this, so the current stanza remains stable while paused.
    private func resetStanzaTracking() {
        clearPsalmTopJump()
        promotingStanza = nil
        topVerse = nil
        currentStanzaHeadingVisible = true
        geometry.rowTops.removeAll()
        geometry.rowHeights.removeAll()
        geometry.stanzaBottoms.removeAll()
        geometry.spokenTextFrames.removeAll()
        spokenLineObserver.reset()
        followed = 0
        resumeAfterFollow = false
        startAfterFollow = false
    }

    private func load() {
        if !lastTitlePage.isEmpty { lastTitlePage = "" }
        verses = store.verses(place.abbr, chapter: place.chapter)
        let chapter = Place(abbr: place.abbr, chapter: place.chapter)
        // Resuming an already saved chapter must not republish the very
        // destination the home stack is currently opening.
        if store.last != chapter { store.last = chapter }
    }

    private func showTestamentPage(_ key: String) {
        // Keep the outgoing reader layout intact under the shared page turn.
        withAnimation(.easeInOut(duration: 0.30)) {
            testamentPage = key
        }
    }

    private func move(_ step: Int) {
        narrationGeneration &+= 1
        // Manual chapter navigation always stops the Watch player. A chapter
        // change is not a request to continue narration; only the Play control
        // or the explicit Continue hand-off from a title page may start speech.
        speech.stop()
        automaticPageHandoff = false
        resetStanzaTracking()
        pageCarry = false
        // Manual Previous from Genesis 1 opens the Old Testament title page.
        // Keep this separate from chapter lookup because Genesis has no earlier
        // chapter in the Bible. The title page opens silently; Listen is explicit.
        if step < 0, place.abbr == "GEN", place.chapter == 1 {
            showTestamentPage("old")
            return
        }
        // Previous from Matthew 1 returns directly to Malachi 4.
        // The New Testament title page is reached by moving forward from
        // Malachi 4, not by pressing Previous in Matthew 1.
        if step < 0, place.abbr == "MAT", place.chapter == 1 {
            guard let previous = store.neighbour(of: place, step: -1) else { return }
            let previousVerses = store.verses(previous.abbr, chapter: previous.chapter)
            withTransaction(Transaction(animation: nil)) {
                verses = previousVerses
                place = previous
                jump = nil
                testamentPage = nil
                resetStanzaTracking()
            }
            store.last = previous
            return
        }
        // Owner 2026-12-04: the end of the Old Testament shows the New Testament
        // title page, as the phone does, and Matthew 1 follows it.
        if step > 0, place.abbr == "MAL", place.chapter == 4 {
            speech.stop()
            showTestamentPage("new")
            // Manual navigation opens the title page silently. Its own Listen
            // control starts narration when explicitly requested.
            pageCarry = false
            return
        }
        guard let next = store.neighbour(of: place, step: step) else { return }

        // Prepare the destination chapter before changing the visible place.
        // Publishing the new reference and its verses in one non-animated
        // transaction prevents the old Psalm 119 page from flashing between
        // rapid Previous/Next presses, including at chapter 118 and 120.
        let nextVerses = store.verses(next.abbr, chapter: next.chapter)
        withTransaction(Transaction(animation: nil)) {
            verses = nextVerses
            place = next
            jump = nil
            resetStanzaTracking()
        }
        store.last = next
    }

    /// Keep each printed colophon line as its own reading and highlight unit.
    private func colophonLines(_ text: String) -> [String] {
        text.components(separatedBy: .newlines)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
    }

    /// Start reading aloud, or pause and resume what is already playing.
    private func listen(from verse: Int?, announceBook: Bool = true, announce: Bool = true) {
        if verse == nil && speech.active { speech.toggle(); return }
        // Owner 2026-12-04: the PCE title at the start of a book, and only the
        // chapter when the reading carries on inside it. A book has no title
        // page of its own, so only the testament's page is read.
        let name = store.book(place.abbr)?.fullName ?? place.abbr
        let announcement = !announce ? ""
            : (announceBook ? "\(name), chapter \(place.chapter)"
                            : "Chapter \(place.chapter)")
        let before = [store.front.subscriptText(place.abbr, place.chapter)].compactMap { $0 }
        let colophon = store.front.colophonText(place.abbr, place.chapter)
        let lines = colophon.map { colophonLines($0) } ?? []
        let marker = [store.front.endMarker(place.abbr, place.chapter)].compactMap { $0 }
        let after = lines + marker
        playingPlace = place
        narrationSpeed = speed
        narrationGeneration &+= 1
        let request = narrationGeneration
        let spokenPlace = place
        speech.start(title: announcement, verses: verses, from: verse, speed: speed,
                     before: before, after: after, colophonLineCount: lines.count) {
            // Ignore completion callbacks from narration cancelled by manual navigation.
            guard narrationGeneration == request, place == spokenPlace else { return }
            // The chapter is finished: carry on into the next one, unless the
            // owner has switched Continue off in Settings, in which case the
            // reading stops at the end of the chapter.
            guard continueOn else { return }
            // Owner 2026-12-04: Malachi 4 is followed by the New Testament title
            // page, read aloud, and then by Matthew 1.
            if place.abbr == "MAL", place.chapter == 4 {
                // Let the New Testament page turn fully onto the display before
                // starting its narration. Force prevents stale synthesizer state
                // from Malachi being treated as a Pause action.
                automaticPageHandoff = true
                showTestamentPage("new")
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                    guard testamentPage == "new" else { return }
                    readTestament("new", force: true)
                }
                return
            }
            guard let next = store.neighbour(of: place, step: 1) else { return }
            let sameBook = next.abbr == place.abbr
            place = next
            load()
            listen(from: nil, announceBook: !sameBook)
        }
    }
}

/// A saved verse is its colour highlight; choosing a colour saves it.
struct VerseActions: View {
    @EnvironmentObject var store: BibleStore
    let place: Place
    let verse: Verse
    let done: (Bool) -> Void

    var body: some View {
        let saved = store.isSaved(place.abbr, place.chapter, verse.n)
        let current = store.mark(place.abbr, place.chapter, verse.n)
        List {
            Text(store.reference(place.abbr, place.chapter, verse.n))
                .font(.system(size: 12, weight: .semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            Button { done(true) } label: { Label("Listen from here", systemImage: "play.fill") }
            Section("Save with colour") {
                HStack(spacing: 8) {
                    ForEach(Mark.allCases) { mark in
                        Button {
                            store.setMark(mark, place.abbr, place.chapter, verse.n)
                            done(false)
                        } label: {
                            Circle().fill(mark.color)
                                .frame(width: 22, height: 22)
                                .overlay(Circle().stroke(Color.white, lineWidth: current == mark ? 2 : 0))
                                .overlay(Circle().stroke(Color.primary.opacity(current == mark ? 0 : 0.35), lineWidth: 1))
                        }
                        .buttonStyle(WatchPressStyle())
                        .accessibilityLabel("Save with \(mark.rawValue) highlight")
                        .accessibilityAddTraits(current == mark ? .isSelected : [])
                    }
                }
                if saved {
                    Button(role: .destructive) {
                        store.setMark(nil, place.abbr, place.chapter, verse.n)
                        done(false)
                    } label: {
                        Label("Remove saved verse", systemImage: "bookmark.slash")
                    }
                }
            }
        }
    }
}