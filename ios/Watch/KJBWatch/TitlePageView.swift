import SwiftUI

// Match the testament section breaks used by the TV title page.
// Padding is outside the highlight, so narration never paints the gaps.
func watchTestamentGapBefore(_ index: Int, key: String) -> CGFloat {
    let starts = key == "old" ? [2, 4, 7, 8] : [2, 5, 8]
    // Scale the TV's 58/16-point gaps by the Watch-to-TV title type ratio.
    let scale: CGFloat = 14.0 / 72.0
    return (starts.contains(index) ? 58 : (index == 0 ? 0 : 16)) * scale
}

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
    @AppStorage(Pref.speed) private var speed = 4
    @AppStorage(Pref.continueOn) private var continueOn = true
    @AppStorage("watch.lastTitlePage") private var lastTitlePage = ""
    /// The lines this page prints, in the words of the front matter.
    private var lines: [String] {
        switch target {
        case .testament(let key): return store.front.testamentLines(key)
        case .book(let abbr): return store.titlePageLines(abbr)
        }
    }

    // Keep the displayed line indexes identical to the lines passed to speech.
    // Blank front-matter rows are not spoken, so they must not shift line one
    // (or any following line) out of alignment with the spoken highlight.
    private var visibleLines: [String] {
        lines.filter { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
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
        speech.read(lines: visibleLines, speed: speed, numbered: true) {
            // Continue is the owner's preference for every title-page
            // handover, including the Old and New Testament opening pages.
            guard continueOn, let first = firstChapter else { return }
            nav.carryOn = true
            nav.handover = true
            nav.path.append(first)
        }
    }


    var body: some View {
        VStack(spacing: 4) {
        ScrollViewReader { proxy in
        ScrollView {
            VStack(spacing: 0) {
                switch target {
                case .testament(let key):
                    ForEach(Array(visibleLines.enumerated()), id: \.offset) { index, line in
                        Text(line)
                            .font(.system(size: line.count > 14 ? 11 : 14, design: .serif))
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                            .background(
                                RoundedRectangle(cornerRadius: 3)
                                    .fill(speech.spoken == .frontLine(index)
                                          ? Color.gray.opacity(0.30) : Color.clear)
                            )
                            .padding(.horizontal, 2)
                            .padding(.top, watchTestamentGapBefore(index, key: key))
                            .id(index)
                    }
                case .book(let abbr):
                    if let book = store.book(abbr) {
                        Text(book.ot ? "Old Testament" : "New Testament")
                            .font(.system(size: 9))
                            .tracking(2)
                            .textCase(.uppercase)
                            .foregroundStyle(.secondary)
                            .background(speech.spoken == .frontLine(0) ? Color.accentColor.opacity(0.30) : Color.clear)
                            .id(0)
                        Text(book.fullName)
                            .kjbFont(20, bold: true)
                            .foregroundColor(book.ot ? .orange : .pink)
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                            .background(speech.spoken == .frontLine(1) ? Color.accentColor.opacity(0.30) : Color.clear)
                            .id(1)
                        Text("\(book.chapters) \(book.chapters == 1 ? "Chapter" : "Chapters")")
                            .font(.system(size: 11))
                            .foregroundStyle(.secondary)
                            .background(speech.spoken == .frontLine(2) ? Color.accentColor.opacity(0.30) : Color.clear)
                            .id(2)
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
        .clipped()
        .padding(.top, 8)
        .scrollIndicators(.visible)
        .defaultScrollAnchor(.top)
        // Owner 2026-12-05: the page keeps the line being read on screen, so a
        // title taller than the watch is followed to its end instead of being
        // read while the screen sits still at the top.
        .onChange(of: speech.spoken) { spoken in
            guard case .frontLine(let index) = spoken else { return }
            withTransaction(Transaction(animation: nil)) { proxy.scrollTo(index, anchor: .center) }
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
                    // Continue should only carry narration into the
                    // chapter when the title page was already being read.
                    // Merely opening a title page and pressing Continue must
                    // never start audio by itself.
                    let carryNarration = speech.active && continueOn
                    speech.stop()
                    nav.carryOn = carryNarration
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
        .navigationTitle("")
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
