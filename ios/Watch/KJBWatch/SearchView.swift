import SwiftUI

/// Owner 2026-12-04: search on the watch. It runs the same engine as the
/// television and the headset, so a Psalm's superscription, a book's colophon
/// and a word carrying a ligature are found on every platform alike.
struct SearchView: View {
    @EnvironmentObject var store: BibleStore
    @StateObject private var model = BibleSearch()
    @State private var query = ""
    // Owner 2026-12-04: the term is kept, so the reader marks it too.
    @AppStorage(Pref.search) private var lastSearch = ""

    var body: some View {
        List {
            TextField("Search the Bible", text: $query)
                .submitLabel(.search)
                .onSubmit {
                    lastSearch = query
                    model.run(query, books: store.books, front: store.front)
                }
            if model.searching {
                HStack { ProgressView(); Text("Searching…").foregroundStyle(.secondary) }
            } else if model.searched && model.hits.isEmpty {
                Text("Nothing found").foregroundStyle(.secondary)
            }
            ForEach(model.hits) { hit in
                NavigationLink(value: hit.place) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(hit.reference)
                            .kjbFont(11, bold: true)
                            .foregroundColor(.red)
                        // Owner 2026-12-04: a superscription or a colophon is
                        // named as such, so a result carrying no verse number
                        // is not read as a verse.
                        if let note = hit.note {
                            Text(note)
                                .kjbFont(9)
                                .foregroundStyle(.secondary)
                        }
                        // Owner 2026-12-04: the searched words stand out in the
                        // result itself, not only in the verse once opened.
                        Text(AttributedString.marked(hit.text, query))
                            .kjbFont(11)
                            .lineLimit(4)
                    }
                }
            }
            if model.searched && !model.hits.isEmpty {
                Text(model.hits.count == 1 ? "1 result" : "\(model.hits.count) results")
                    .kjbFont(10)
                    .foregroundStyle(.secondary)
            }
        }
        .navigationTitle("Search")
        // Owner 2026-12-04: the term goes with the results.
        .onDisappear { lastSearch = "" }
    }
}
