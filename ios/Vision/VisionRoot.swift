import SwiftUI

/// visionOS reader. It shares the phone's Bible data, models and store with the
/// watch app (Models.swift, BibleStore.swift, SpeechController.swift) and adds a
/// window-sized reading layout: a book list on the left, the chapter on the
/// right, with the superscription, colophon, end marker and title pages drawn
/// the same way the phone draws them.
struct VisionRoot: View {
    @EnvironmentObject var store: BibleStore
    @State private var place = Place(abbr: "GEN", chapter: 1)
    @State private var book: BookInfo?

    var body: some View {
        NavigationSplitView {
            List {
                Section("Old Testament") {
                    ForEach(store.books.filter { $0.ot }) { b in
                        Button(b.name) { book = b }
                    }
                }
                Section("New Testament") {
                    ForEach(store.books.filter { !$0.ot }) { b in
                        Button(b.name) { book = b }
                    }
                }
            }
            .navigationTitle("KJB Reader")
        } detail: {
            if let book {
                VisionChapterPicker(book: book) { place = $0 }
            } else {
                VisionReader(place: place)
            }
        }
    }
}

struct VisionChapterPicker: View {
    let book: BookInfo
    let open: (Place) -> Void

    var body: some View {
        ScrollView {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 64), spacing: 10)], spacing: 10) {
                ForEach(1...max(book.chapters, 1), id: \.self) { chapter in
                    Button("\(chapter)") { open(Place(abbr: book.abbr, chapter: chapter)) }
                        .buttonStyle(.bordered)
                        .frame(minHeight: 44)
                }
            }
            .padding()
        }
        .navigationTitle(book.name)
    }
}

struct VisionReader: View {
    @EnvironmentObject var store: BibleStore
    @EnvironmentObject var speech: SpeechController
    @State var place: Place

    private var verses: [Verse] { store.verses(place.abbr, chapter: place.chapter) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(store.reference(place.abbr, place.chapter))
                    .font(.system(size: 28, weight: .semibold, design: .serif))

                if let sub = store.front.subscriptText(place.abbr, place.chapter) {
                    Text(sub)
                        .font(.system(size: 16, design: .serif).italic())
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity)
                }

                ForEach(verses) { verse in
                    VStack(alignment: .leading, spacing: 4) {
                        if let heading = verse.h {
                            Text(heading.capitalized)
                                .font(.system(size: 14).italic())
                                .foregroundStyle(.secondary)
                                .multilineTextAlignment(.center)
                                .frame(maxWidth: .infinity)
                        }
                        Text("\(verse.n) ").font(.system(size: 13, weight: .bold)).foregroundColor(.red)
                            + Text(verse.t).font(.system(size: 20, design: .serif))
                    }
                    .fixedSize(horizontal: false, vertical: true)
                }

                if let colophon = store.front.colophonText(place.abbr, place.chapter) {
                    Text(colophon)
                        .font(.system(size: 16, design: .serif).italic())
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 10)
                }
                if let end = store.front.endMarker(place.abbr, place.chapter) {
                    Text(end)
                        .font(.system(size: 14, weight: .semibold, design: .serif))
                        .tracking(3)
                        .textCase(.uppercase)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                }
            }
            .padding(24)
        }
    }
}
