import SwiftUI

/// Which title page is on screen: one of the two testament pages, or a book's own.
enum TitleTarget: Hashable {
    case testament(String)   // "old" | "new"
    case book(String)        // abbr
}

/// The title pages the phone shows before a book: the testament's front matter
/// and the book's own page (testament label, full book name, chapter count and
/// the hairline rule). Text comes from frontmatter.json, so it stays word for
/// word with the phone.
struct TitlePageView: View {
    let target: TitleTarget
    @EnvironmentObject var store: BibleStore
    // Owner 2026-12-04: the title pages are read aloud, as on the phone, and
    // Continue carries on into the first chapter.
    @EnvironmentObject var speech: SpeechController
    // Owner 2026-12-05: Continue carries the page on into the first chapter of
    // the book it stands in front of, the way the reader carries on.
    @EnvironmentObject private var nav: Nav
    @AppStorage(Pref.speed) private var speed = 5
    @AppStorage(Pref.continueOn) private var continueOn = true
    @AppStorage("watch.lastTitlePage") private var lastTitlePage = ""
    @State private var jumpToTopRequest = 0

    /// The lines this page prints, in the words of the front matter.
    private var lines: [String] {
        switch target {
        case .testament(let key): return store.front.testamentLines(key)
        case .book(let abbr): return store.titlePageLines(abbr)
        }
    }

    /// The chapter the page stands in front of.
    private var firstChapter: Place? {
        switch target {
        case .testament(let key): return Place(abbr: key == "old" ? "GEN" : "MAT", chapter: 1)
        case .book(let abbr): return Place(abbr: abbr, chapter: 1)
        }
    }

    private func readPage() {
        if speech.active { speech.toggle(); return }
        speech.stop()
        speech.read(lines: lines, speed: speed, numbered: true) {
            // Continue is the owner's preference for every title-page
            // handover, including the Old and New Testament opening pages.
            guard continueOn, let first = firstChapter else { return }
            nav.carryOn = true
            nav.handover = true
            nav.path.append(first)
        }
    }

    private var testamentTimeStrip: some View {
        Rectangle()
            .fill(.ultraThinMaterial)
            .frame(height: 42)
            .overlay(alignment: .bottom) {
                Rectangle().fill(Color.white.opacity(0.08)).frame(height: 1)
            }
            .overlay(alignment: .topLeading) {
                if case .testament = target {
                    Button {
                        speech.stop()
                        nav.contentsSelector()
                    } label: {
                        Image(systemName: "chevron.left")
                            .font(.system(size: 12, weight: .semibold))
                            .frame(width: 28, height: 28)
                            .background(.ultraThinMaterial, in: Circle())
                            .contentShape(Circle())
                    }
                    .buttonStyle(.plain)
                    .padding(.leading, 5)
                    .padding(.top, 6)
                    .accessibilityLabel("Back to book selector")
                }
            }
            .overlay(alignment: .topTrailing) {
                Button {
                    jumpToTopRequest &+= 1
                } label: {
                    Image(systemName: "arrow.up")
                        .font(.system(size: 11, weight: .semibold))
                        .frame(width: 28, height: 28)
                        .background(.ultraThinMaterial, in: Circle())
                }
                .buttonStyle(.plain)
                .padding(.trailing, 5)
                .padding(.top, 6)
                .accessibilityLabel("Jump to top of title page")
            }
            .frame(maxWidth: .infinity)
    }

    var body: some View {
        VStack(spacing: 4) {
        ScrollViewReader { proxy in
        ScrollView {
            VStack(spacing: 8) {
                switch target {
                case .testament(let key):
                    ForEach(Array(store.front.testamentLines(key).enumerated()), id: \.offset) { index, line in
                        Text(line)
                            .font(.system(size: line.count > 14 ? 11 : 14, design: .serif))
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                            .padding(.horizontal, 2)
                            .id(index)
                            // Owner 2026-12-05: the line being read lights, so the
                            // eye knows where the voice is on the page.
                            .background(
                                RoundedRectangle(cornerRadius: 3)
                                    .fill(speech.spoken == .frontLine(index)
                                          ? Color.accentColor.opacity(0.30) : Color.clear)
                            )
                    }
                case .book(let abbr):
                    if let book = store.book(abbr) {
                        Text(book.ot ? "Old Testament" : "New Testament")
                            .font(.system(size: 9))
                            .tracking(2)
                            .textCase(.uppercase)
                            .foregroundStyle(.secondary)
                        Text(book.name)
                            .kjbFont(20, bold: true)
                            .foregroundColor(book.ot ? .orange : .pink)
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                        Text("\(book.chapters) \(book.chapters == 1 ? "Chapter" : "Chapters")")
                            .font(.system(size: 11))
                            .foregroundStyle(.secondary)
                        Rectangle()
                            .fill(Color.accentColor)
                            .frame(width: 40, height: 1)
                            .padding(.top, 6)
                    }
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.horizontal, 6)
            .padding(.bottom, 12)
        }
        // Owner 2026-12-04: a page taller than the screen scrolls, so the whole
        // title can always be read.
        .scrollIndicators(.visible)
        .defaultScrollAnchor(.top)
        // Owner 2026-12-05: the page keeps the line being read on screen, so a
        // title taller than the watch is followed to its end instead of being
        // read while the screen sits still at the top.
        .onChange(of: speech.spoken) { spoken in
            guard case .frontLine(let index) = spoken else { return }
            withAnimation(.easeInOut(duration: 0.25)) { proxy.scrollTo(index, anchor: .center) }
        }
        .onChange(of: jumpToTopRequest) { _ in
            withAnimation(.easeInOut(duration: 0.3)) { proxy.scrollTo(0, anchor: .top) }
        }
        }
        HStack(spacing: 8) {
            if target == .testament("new") {
                NavigationLink(value: Place(abbr: "MAL", chapter: 4)) {
                    Image(systemName: "chevron.left")
                        .font(.system(size: 12))
                }
                .accessibilityLabel("Previous: Malachi 4")
            }
            Button { readPage() } label: {
                Label(speech.playing ? "Pause" : "Listen",
                      systemImage: speech.playing ? "pause.fill" : "play.fill")
                    .font(.system(size: 12))
            }
            if let first = firstChapter {
                Button {
                    // Keep every Watch destination in Nav.path. The reader's
                    // Back button pops that exact chapter entry; a
                    // destination-style link is invisible to the shared path
                    // and made Back remove the page underneath instead.
                    speech.stop()
                    nav.carryOn = continueOn
                    nav.path.append(first)
                } label: {
                    if case .testament = target {
                        Image(systemName: "chevron.right")
                            .font(.system(size: 12))
                    } else {
                        Text("Continue").font(.system(size: 12))
                    }
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Continue to chapter 1")
            }
        }
        .padding(.bottom, 2)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        // Reserve the clock/header area instead of drawing over the scrolling
        // title-page text. This keeps the testament heading from sitting under
        // the pinned Old/New Testament strip.
        .safeAreaInset(edge: .top, spacing: 0) {
            testamentTimeStrip
        }
        .tint(target == .testament("new") ? .pink : .orange)
        .navigationTitle(Text("Title Page").foregroundColor(target == .testament("new") ? .pink : .orange))
        .toolbar(.hidden, for: .navigationBar)
        .onAppear {
            switch target {
            case .testament(let key): lastTitlePage = key
            case .book(let abbr): lastTitlePage = "book:\(abbr)"
            }
        }
        // The page's own voice belongs to the page.
        // Owner 2026-12-05: a page that handed the reading to a chapter must not
        // stop it on the way out, however late its disappearance arrives.
        .onDisappear {
            if nav.handover { nav.handover = false } else { speech.stop() }
        }
    }
}
