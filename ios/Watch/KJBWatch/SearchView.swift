import SwiftUI

struct Hit: Identifiable {
    let id = UUID()
    let place: Place
    let reference: String
    let text: String
}

@MainActor
final class SearchModel: ObservableObject {
    @Published var hits: [Hit] = []
    @Published var searching = false
    @Published var capped = false
    @Published var searched = false
    private var task: Task<Void, Never>?

    func run(_ query: String, books: [BookInfo]) {
        task?.cancel()
        let words = query.lowercased()
            .split(whereSeparator: { !$0.isLetter && !$0.isNumber && $0 != "'" })
            .map(String.init)
        guard !words.isEmpty else { hits = []; searched = false; return }
        searching = true
        searched = true
        hits = []
        task = Task.detached(priority: .userInitiated) { [weak self] in
            var found: [Hit] = []
            // Owner 2026-12-04: every match is returned, not the first 150.
            for book in books {
                if Task.isCancelled { return }
                guard let chapters = BibleStore.load(book.abbr, as: [[Verse]].self) else { continue }
                for (index, chapter) in chapters.enumerated() {
                    for verse in chapter {
                        let lower = verse.t.plainVerse.lowercased()
                        if words.allSatisfy({ lower.contains($0) }) {
                            found.append(Hit(place: Place(abbr: book.abbr, chapter: index + 1, verse: verse.n),
                                             reference: "\(book.name) \(index + 1):\(verse.n)", text: verse.t.plainVerse))
                        }
                    }
                }
            }
            let result = found
            await MainActor.run {
                guard let self else { return }
                self.hits = result
                self.capped = false
                self.searching = false
            }
        }
    }
}

struct SearchView: View {
    @EnvironmentObject var store: BibleStore
    @StateObject private var model = SearchModel()
    @State private var query = ""
    // Owner 2026-12-04: the term is kept, so the reader marks it too.
    @AppStorage(Pref.search) private var lastSearch = ""

    var body: some View {
        List {
            TextField("Search the Bible", text: $query)
                .submitLabel(.search)
                .onSubmit {
                    lastSearch = query
                    model.run(query, books: store.books)
                }
            if model.searching {
                HStack { ProgressView(); Text("Searching…").foregroundStyle(.secondary) }
            } else if model.searched && model.hits.isEmpty {
                Text("No verses found").foregroundStyle(.secondary)
            }
            ForEach(model.hits) { hit in
                NavigationLink(value: hit.place) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(hit.reference)
                            .kjbFont(11, bold: true)
                            .foregroundColor(.red)
                        // Owner 2026-12-04: the searched words stand out in the
                        // result itself, not only in the verse once opened.
                        Text(AttributedString.marked(hit.text, query))
                            .kjbFont(11)
                            .lineLimit(4)
                    }
                }
            }
            if model.searched && !model.hits.isEmpty {
                Text("\(model.hits.count) verses")
                    .kjbFont(10)
                    .foregroundStyle(.secondary)
            }
        }
        .navigationTitle("Search")
        // Owner 2026-12-04: the term goes with the results.
        .onDisappear { lastSearch = "" }
    }
}
