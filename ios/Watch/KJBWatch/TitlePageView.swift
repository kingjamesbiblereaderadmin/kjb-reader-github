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
    @AppStorage(Pref.speed) private var speed = 5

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
        if speech.playing { speech.toggle(); return }
        speech.stop()
        speech.read(lines: lines, speed: speed)
    }

    var body: some View {
        VStack(spacing: 4) {
        ScrollView {
            VStack(spacing: 8) {
                switch target {
                case .testament(let key):
                    ForEach(Array(store.front.testamentLines(key).enumerated()), id: \.offset) { _, line in
                        Text(line)
                            .font(.system(size: line.count > 14 ? 11 : 14, design: .serif))
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                case .book(let abbr):
                    if let book = store.book(abbr) {
                        Text(book.ot ? "Old Testament" : "New Testament")
                            .font(.system(size: 9))
                            .tracking(2)
                            .textCase(.uppercase)
                            .foregroundStyle(.secondary)
                        Text(book.name)
                            .font(.system(size: 20, weight: .semibold, design: .serif))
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
            .padding(.vertical, 12)
        }
        // Owner 2026-12-04: a page taller than the screen scrolls, so the whole
        // title can always be read.
        .scrollIndicators(.visible)
        .defaultScrollAnchor(.top)
        HStack(spacing: 8) {
            Button { readPage() } label: {
                Label(speech.playing ? "Pause" : "Listen",
                      systemImage: speech.playing ? "pause.fill" : "play.fill")
                    .font(.system(size: 12))
            }
            if let first = firstChapter {
                NavigationLink { ReaderView(place: first) } label: {
                    Text("Continue").font(.system(size: 12))
                }
            }
        }
        .padding(.bottom, 2)
        }
        .navigationTitle("Title Page")
        // The page's own voice belongs to the page.
        .onDisappear { speech.stop() }
    }
}
