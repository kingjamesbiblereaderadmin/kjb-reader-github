import SwiftUI

/// tvOS reader. Same Bible data, models, store and speech as the phone and the
/// watch app, laid out for a television: books on the left, the chapter on the
/// right, with the superscription, colophon, end marker and headings centred the
/// same way the phone centres them.
struct TVRoot: View {
    @EnvironmentObject var store: BibleStore
    @State private var book: BookInfo?

    var body: some View {
        NavigationStack {
            HStack(spacing: 40) {
                TVBookList(pick: { book = $0 })
                if let book {
                    TVChapterPicker(book: book) { place in
                        // Replacing the whole stack keeps the reader the top view.
                        open = place
                    }
                    .id(book.abbr)
                } else {
                    VStack {
                        Text("Choose a book")
                            .font(.system(size: 34, weight: .semibold, design: .serif))
                            .foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .navigationDestination(item: $open) { place in
                TVReader(place: place)
            }
        }
    }

    @State private var open: Place?
}

private struct TVBookList: View {
    @EnvironmentObject var store: BibleStore
    let pick: (BookInfo) -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                Text("KJB Reader")
                    .font(.system(size: 44, weight: .bold, design: .serif))
                section("Old Testament", store.books.filter { $0.ot })
                section("New Testament", store.books.filter { !$0.ot })
            }
            .padding(40)
        }
        .frame(width: 620)
    }

    private func section(_ title: String, _ books: [BookInfo]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title.uppercased())
                .font(.system(size: 22, weight: .semibold))
                .foregroundStyle(.secondary)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 190), spacing: 12)], spacing: 12) {
                ForEach(books) { b in
                    Button(b.name) { pick(b) }
                        .font(.system(size: 22, design: .serif))
                }
            }
        }
    }
}

private struct TVChapterPicker: View {
    let book: BookInfo
    let open: (Place) -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text(book.name)
                    .font(.system(size: 40, weight: .semibold, design: .serif))
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 110), spacing: 14)], spacing: 14) {
                    ForEach(1...max(book.chapters, 1), id: \.self) { chapter in
                        Button("\(chapter)") {
                            open(Place(abbr: book.abbr, chapter: chapter))
                        }
                        .font(.system(size: 26))
                    }
                }
            }
            .padding(40)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct TVReader: View {
    @EnvironmentObject var store: BibleStore
    @EnvironmentObject var speech: SpeechController
    @State var place: Place

    private var verses: [Verse] { store.verses(place.abbr, chapter: place.chapter) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text(store.reference(place.abbr, place.chapter))
                    .font(.system(size: 40, weight: .semibold, design: .serif))

                if let sub = store.front.subscriptText(place.abbr, place.chapter) {
                    Text(sub)
                        .font(.system(size: 24, design: .serif).italic())
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity)
                }

                ForEach(verses) { verse in
                    VStack(alignment: .leading, spacing: 6) {
                        if let heading = verse.h {
                            Text(heading.capitalized)
                                .font(.system(size: 22, design: .serif).italic())
                                .foregroundStyle(.secondary)
                                .multilineTextAlignment(.center)
                                .frame(maxWidth: .infinity)
                        }
                        verseText(verse)
                    }
                }

                if let colophon = store.front.colophonText(place.abbr, place.chapter) {
                    Text(colophon)
                        .font(.system(size: 22, design: .serif).italic())
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity)
                }
                if let end = store.front.endMarker(place.abbr, place.chapter) {
                    Text(end)
                        .font(.system(size: 22, weight: .semibold, design: .serif))
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity)
                }

                HStack(spacing: 30) {
                    Button {
                        speech.active ? speech.stop() : listen()
                    } label: {
                        Label(speech.active && speech.playing ? "Stop" : "Listen",
                              systemImage: speech.active && speech.playing ? "stop.fill" : "play.fill")
                    }
                    if let next = store.neighbour(of: place, step: 1) {
                        Button("\(store.reference(next.abbr, next.chapter))") {
                            speech.stop()
                            place = next
                        }
                    }
                }
                .padding(.top, 10)
            }
            .padding(50)
        }
        .navigationTitle(store.reference(place.abbr, place.chapter))
    }

    private func verseText(_ verse: Verse) -> Text {
        let words = Text(verse.t).font(.system(size: 30, design: .serif))
        return Text("\(verse.n) ").font(.system(size: 20, weight: .bold)).foregroundColor(.red) + words
    }

    private func listen() {
        speech.start(title: store.reference(place.abbr, place.chapter),
                     verses: verses, from: nil, speed: 5) { }
    }
}
