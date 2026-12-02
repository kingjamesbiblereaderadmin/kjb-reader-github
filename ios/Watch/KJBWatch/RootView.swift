import SwiftUI

struct RootView: View {
    @EnvironmentObject var store: BibleStore
    @State private var path: [Place] = []
    @State private var started = false

    var body: some View {
        NavigationStack(path: $path) {
            List {
                if let last = store.last, let info = store.book(last.abbr) {
                    NavigationLink(value: last) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Continue reading").font(.footnote).foregroundStyle(.secondary)
                            Text("\(info.name) \(last.chapter)").font(.headline)
                        }
                    }
                }
                if let votd = store.verseOfTheDay() {
                    NavigationLink(value: votd.place) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text("Verse of the day").font(.footnote).foregroundStyle(.secondary)
                            Text(votd.text).font(.footnote).lineLimit(4)
                            Text(votd.reference).font(.caption2).foregroundColor(.accentColor)
                        }
                    }
                }
                Section("Old Testament") {
                    ForEach(store.books.filter { $0.ot }) { book in
                        NavigationLink(book.name, value: book)
                    }
                }
                Section("New Testament") {
                    ForEach(store.books.filter { !$0.ot }) { book in
                        NavigationLink(book.name, value: book)
                    }
                }
            }
            .navigationTitle("KJB")
            .navigationDestination(for: BookInfo.self) { book in
                ChapterGrid(book: book)
            }
            .navigationDestination(for: Place.self) { place in
                ReaderView(place: place)
            }
        }
        .onAppear {
            // Reopen on the chapter that was being read, as the phone app does.
            guard !started else { return }
            started = true
            if let last = store.last { path = [last] }
        }
    }
}

struct ChapterGrid: View {
    let book: BookInfo
    private let columns = [GridItem(.adaptive(minimum: 38), spacing: 6)]

    var body: some View {
        ScrollView {
            LazyVGrid(columns: columns, spacing: 6) {
                ForEach(1...max(book.chapters, 1), id: \.self) { chapter in
                    NavigationLink(value: Place(abbr: book.abbr, chapter: chapter)) {
                        Text("\(chapter)")
                            .font(.footnote.weight(.semibold))
                            .frame(maxWidth: .infinity, minHeight: 34)
                    }
                    .buttonStyle(.bordered)
                }
            }
            .padding(.horizontal, 4)
        }
        .navigationTitle(book.name)
    }
}
