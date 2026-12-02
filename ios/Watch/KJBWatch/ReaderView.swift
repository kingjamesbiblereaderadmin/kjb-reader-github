import SwiftUI

struct ReaderView: View {
    @EnvironmentObject var store: BibleStore
    @EnvironmentObject var speech: SpeechController
    @AppStorage(Pref.fontStep) private var fontStep = 0
    @AppStorage(Pref.serif) private var serif = true
    @AppStorage(Pref.numbers) private var numbers = true
    @AppStorage(Pref.speed) private var speed = 5

    @State var place: Place
    @State private var verses: [Verse] = []
    @State private var picked: Verse?
    @State private var jump: Int?

    init(place: Place) {
        _place = State(initialValue: place)
        _jump = State(initialValue: place.verse)
    }

    private var size: CGFloat { 15 + CGFloat(fontStep) * 2 }
    private var title: String { store.reference(place.abbr, place.chapter) }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    // The Psalm's superscription sits above verse 1, italic and
                    // centred, exactly where the phone puts it.
                    if let sub = store.front.subscriptText(place.abbr, place.chapter) {
                        Text(sub)
                            .font(.system(size: size * 0.8, design: .serif).italic())
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                            .frame(maxWidth: .infinity)
                            .padding(.bottom, 2)
                    }
                    ForEach(verses) { verse in
                        verseRow(verse)
                            .id(verse.n)
                            .onTapGesture { picked = verse }
                    }
                    // The book's colophon closes the last chapter, and the two
                    // end markers close Malachi and Revelation.
                    if let colophon = store.front.colophonText(place.abbr, place.chapter) {
                        Text(colophon)
                            .font(.system(size: size * 0.8, design: .serif).italic())
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                            .frame(maxWidth: .infinity)
                            .padding(.top, 8)
                    }
                    if let end = store.front.endMarker(place.abbr, place.chapter) {
                        Text(end)
                            .font(.system(size: size * 0.75, weight: .semibold, design: .serif))
                            .tracking(2)
                            .textCase(.uppercase)
                            .foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity)
                            .padding(.top, 10)
                    }
                    if let next = store.neighbour(of: place, step: 1) {
                        Button("\(store.reference(next.abbr, next.chapter)) ›") { move(1) }
                            .padding(.top, 6)
                    }
                }
                .padding(.horizontal, 2)
            }
            // A new chapter is a new scroll view, so it always opens at its top.
            .id("\(place.abbr)-\(place.chapter)")
            .onAppear { load(proxy) }
        }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .bottomBar) {
                Button { move(-1) } label: { Image(systemName: "chevron.left") }
                    .disabled(store.neighbour(of: place, step: -1) == nil)
                Button { listen(from: nil) } label: {
                    Image(systemName: speech.active && speech.playing ? "pause.fill" : "play.fill")
                }
                Button { move(1) } label: { Image(systemName: "chevron.right") }
                    .disabled(store.neighbour(of: place, step: 1) == nil)
            }
        }
        .sheet(item: $picked) { verse in
            VerseActions(place: place, verse: verse) { start in
                picked = nil
                if start { listen(from: verse.n) }
            }
        }
    }

    private func verseRow(_ verse: Verse) -> some View {
        let mark = store.mark(place.abbr, place.chapter, verse.n)
        let speaking = speech.active && speech.current == verse.n
        return VStack(alignment: .leading, spacing: 2) {
            if let heading = verse.h {
                // Owner 2026-12-02: subscripts, notes and postscripts are all
                // centred, so a section heading sits centred above its verse.
                Text(heading.capitalized)
                    .font(.caption.italic())
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
            }
            verseText(verse)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 3)
                .padding(.vertical, 2)
                .background(
                    RoundedRectangle(cornerRadius: 5)
                        .fill(speaking ? Color.accentColor.opacity(0.28) : (mark?.color.opacity(0.32) ?? Color.clear))
                )
        }
    }

    private func verseText(_ verse: Verse) -> Text {
        let words = Text(verse.t).font(.system(size: size, design: serif ? .serif : .default))
        guard numbers else { return words }
        return Text("\(verse.n) ").font(.system(size: size * 0.6, weight: .bold)).foregroundColor(.red) + words
    }

    private func load(_ proxy: ScrollViewProxy?) {
        verses = store.verses(place.abbr, chapter: place.chapter)
        store.last = Place(abbr: place.abbr, chapter: place.chapter)
        if let target = jump {
            jump = nil
            DispatchQueue.main.async { proxy?.scrollTo(target, anchor: .top) }
        }
    }

    private func move(_ step: Int) {
        guard let next = store.neighbour(of: place, step: step) else { return }
        let wasListening = speech.active
        speech.stop()
        place = next
        load(nil)
        if wasListening { listen(from: nil) }
    }

    /// Start reading aloud, or pause and resume what is already playing.
    private func listen(from verse: Int?) {
        if verse == nil && speech.active { speech.toggle(); return }
        speech.start(title: title, verses: verses, from: verse, speed: speed) {
            // The chapter is finished: carry on into the next one.
            guard let next = store.neighbour(of: place, step: 1) else { return }
            place = next
            load(nil)
            listen(from: nil)
        }
    }
}

/// What a tap on a verse offers: listen from it, save it, or highlight it.
struct VerseActions: View {
    @EnvironmentObject var store: BibleStore
    let place: Place
    let verse: Verse
    let done: (Bool) -> Void

    var body: some View {
        let saved = store.isSaved(place.abbr, place.chapter, verse.n)
        let current = store.mark(place.abbr, place.chapter, verse.n)
        List {
            Text(store.reference(place.abbr, place.chapter, verse.n)).font(.headline)
            Button { done(true) } label: { Label("Listen from here", systemImage: "play.fill") }
            Button {
                store.toggleSaved(place.abbr, place.chapter, verse.n)
                done(false)
            } label: {
                Label(saved ? "Remove from saved" : "Save verse", systemImage: saved ? "bookmark.slash" : "bookmark")
            }
            Section("Highlight") {
                HStack(spacing: 8) {
                    ForEach(Mark.allCases) { mark in
                        Button {
                            store.setMark(mark, place.abbr, place.chapter, verse.n)
                            done(false)
                        } label: {
                            Circle().fill(mark.color)
                                .frame(width: 22, height: 22)
                                .overlay(Circle().stroke(Color.white, lineWidth: current == mark ? 2 : 0))
                        }
                        .buttonStyle(.plain)
                    }
                }
                if current != nil {
                    Button("Clear highlight") {
                        store.setMark(nil, place.abbr, place.chapter, verse.n)
                        done(false)
                    }
                }
            }
        }
    }
}
