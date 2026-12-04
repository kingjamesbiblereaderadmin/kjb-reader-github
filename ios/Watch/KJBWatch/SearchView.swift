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
    /// Owner 2026-12-04: the search asks only for whole words when wanted, and
    /// only in the testament chosen.
    @State private var wholeWords = false
    @State private var scope: TestamentScope = .all

    var body: some View {
        List {
            TextField("Search the Bible", text: $query)
                .submitLabel(.search)
                .onSubmit { run() }
            // Owner 2026-12-04: All, the Old Testament or the New, and whole
            // words on their own rather than inside longer ones.
            Picker("Testament", selection: $scope) {
                ForEach(TestamentScope.allCases) { option in
                    Text(option.title).tag(option)
                }
            }
            .onChange(of: scope) { _ in rerun() }
            Toggle("Whole words", isOn: $wholeWords)
                .onChange(of: wholeWords) { _ in rerun() }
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
                        // Owner 2026-12-04: a long verse is shown from around
                        // the word searched for, with an ellipsis either side,
                        // so the word itself is never cut off.
                        Text(AttributedString.marked(SearchText.snippet(hit.text, query), query))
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
        // Owner 2026-12-04: the term stays while a result is open in the
        // reader, so the verse marks the word that was searched for. A chapter
        // opened on its own carries no verse, so it never lights up.
    }

    private func run() {
        lastSearch = query
        model.run(query, books: store.books, front: store.front,
                  wholeWords: wholeWords, scope: scope)
    }

    /// A change of option searches again, so the list matches the options
    /// without the reader having to type the words a second time.
    private func rerun() {
        guard !query.isEmpty else { return }
        run()
    }
}
