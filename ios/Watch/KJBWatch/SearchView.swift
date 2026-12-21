import SwiftUI

/// Owner 2026-12-04: search on the watch. It runs the same engine as the
/// television and the headset, so a Psalm's superscription, a book's colophon
/// and a word carrying a ligature are found on every platform alike.
struct SearchView: View {
    @EnvironmentObject var speech: SpeechController
    @EnvironmentObject var store: BibleStore
    @StateObject private var model = BibleSearch()
    @State private var searchRun = 0
    @State private var keyboardSearch = false
    @FocusState private var editingQuery: Bool
    @State private var submittedQuery = ""
    @State private var editorOpen = false
    @State private var pinned = false
    @State private var query = ""
    // Owner 2026-12-04: the term is kept, so the reader marks it too.
    @AppStorage(Pref.search) private var lastSearch = ""
    /// Owner 2026-12-04: the search asks only for whole words when wanted, and
    /// only in the testament chosen.
    @State private var wholeWords = false
    @State private var scope: TestamentScope = .all

    private var trimmedQuery: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var coverForm: Bool { editorOpen || keyboardSearch }
    private var loading: Bool { model.searching }
    private var showCount: Bool { model.searched && !loading }

    private var resultCount: some View {
        Text(model.hits.count == 1 ? "1 result" : "\(model.hits.count) results")
            .kjbFont(10, bold: true)
            .multilineTextAlignment(.center)
            .accessibilityAddTraits(.isHeader)
    }

    private var searchStatus: some View {
        VStack(spacing: 4) {
            if loading || keyboardSearch || editorOpen {
                ProgressView().controlSize(.small).tint(Color.orange)
                Text("Searching…").multilineTextAlignment(.center)
            } else {
                resultCount
            }
        }
        .foregroundStyle(.secondary)
        .frame(maxWidth: .infinity, minHeight: 30)
        .padding(.vertical, 3)
        .background(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .fill(Color.primary.opacity(0.10))
                .overlay {
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(Color.primary.opacity(0.30), lineWidth: 1)
                }
        )
    }

    private func withoutMotion(_ action: () -> Void) {
        var transaction = Transaction(animation: nil)
        transaction.disablesAnimations = true
        withTransaction(transaction, action)
    }

    var body: some View {
        ScrollViewReader { proxy in
            ZStack {
                if !keyboardSearch || !loading {
                    resultsList
                        .opacity(coverForm ? 0 : 1)
                        .accessibilityHidden(keyboardSearch)
                        .allowsHitTesting(!keyboardSearch)
                        .transition(.identity)
                        .task(id: keyboardSearch) {
                            guard keyboardSearch else { return }
                            let run = searchRun
                            await Task.yield()
                            guard !Task.isCancelled, run == searchRun else { return }
                            withoutMotion {
                                if let first = model.hits.first {
                                    proxy.scrollTo(first.id, anchor: .top)
                                } else if model.searched {
                                    proxy.scrollTo("noHits", anchor: .top)
                                }
                            }
                            await Task.yield()
                            guard !Task.isCancelled, run == searchRun else { return }
                            withoutMotion { keyboardSearch = false }
                        }
                }
                // Keep the panel mounted so submission only changes visibility.
                // A cancelled editor never sets keyboardSearch or starts a search.
                ZStack {
                    Color.black.ignoresSafeArea()
                    if coverForm {
                        searchStatus
                            .padding(.horizontal, 8)
                            .opacity(keyboardSearch || (!trimmedQuery.isEmpty && trimmedQuery != submittedQuery) ? 1 : 0)
                            .transition(.identity)
                    }
                }
                .opacity(coverForm ? 1 : 0)
                .allowsHitTesting(false)
                .accessibilityHidden(!keyboardSearch)
                .transaction { transaction in
                    transaction.animation = nil
                    transaction.disablesAnimations = true
                }
            }
            .onChange(of: editingQuery) { _, focused in
                if focused { withoutMotion { editorOpen = true } }
            }
            .task(id: editorOpen && !editingQuery && !keyboardSearch) {
                // watchOS can report focus loss before it delivers Search.
                // Only cancellation waits here. A submit cancels this task.
                guard editorOpen, !editingQuery, !keyboardSearch else { return }
                do { try await Task.sleep(for: .milliseconds(350)) }
                catch { return }
                guard !Task.isCancelled, editorOpen, !editingQuery, !keyboardSearch else { return }
                withoutMotion {
                    query = submittedQuery
                    editorOpen = false
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        pinned = false
                        withAnimation(.easeInOut(duration: 0.3)) {
                            proxy.scrollTo("pageTop", anchor: .top)
                        }
                    } label: {
                        Label("Top", systemImage: "arrow.up")
                    }
                    .accessibilityLabel("Jump to top of search")
                    .disabled(speech.playing || keyboardSearch)
                }
            }
        }
        .routeTitle(.search)
        // Owner 2026-12-04: the term stays while a result is open in the
        // reader, so the verse marks the word that was searched for. A chapter
        // opened on its own carries no verse, so it never lights up.
    }

    private var resultsList: some View {
        VStack(spacing: 0) {
            if showCount && pinned {
                resultCount
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 2)
            }
            List {
                // Some keyboard paths commit the binding before the focus callback.
                TextField("Search the Bible", text: Binding(
                    get: { query },
                    set: { draft in
                        withoutMotion {
                            editorOpen = true
                            query = draft
                        }
                    }
                ))
                    .id("pageTop")
                    .focused($editingQuery)
                    .submitLabel(.search)
                    .onSubmit {
                        withoutMotion {
                            let term = trimmedQuery
                            guard !term.isEmpty else {
                                query = submittedQuery
                                editorOpen = false
                                return
                            }
                            submittedQuery = term
                            query = term
                            run(fromKeyboard: true)
                            editorOpen = false
                        }
                    }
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
                    // Track the filter above the count. The count itself leaves
                    // the list completely when the strip takes over.
                    .onGeometryChange(for: Bool.self) { row in
                        row.frame(in: .named("searchList")).maxY <= 4
                    } action: { above in
                        guard !keyboardSearch, showCount else { return }
                        if pinned != above { withoutMotion { pinned = above } }
                    }

                if !keyboardSearch && (loading || (showCount && !pinned)) {
                    searchStatus
                        .listRowInsets(EdgeInsets())
                        .listRowBackground(Color.clear)
                }

                if showCount && model.hits.isEmpty {
                    Text("Nothing found").foregroundStyle(.secondary)
                        .id("noHits")
                }
                ForEach(model.hits) { hit in
                    NavigationLink(value: hit.place) {
                        VStack(alignment: .leading, spacing: 5) {
                            Text(hit.reference)
                                .kjbFont(11, bold: true)
                                .foregroundStyle(.primary)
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
                            // Owner 2026-12-04: the result wraps to its whole
                            // length, so no part of the verse is clipped.
                            Text(AttributedString.marked(hit.text, submittedQuery))
                                .kjbFont(11)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.vertical, 6)
                    }
                    .listRowBackground(
                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                            .fill(Color.primary.opacity(0.10))
                            .overlay {
                                RoundedRectangle(cornerRadius: 14, style: .continuous)
                                    .strokeBorder(Color.primary.opacity(0.30), lineWidth: 1)
                            }
                    )
                }
            }
            .contentMargins(.top, 0, for: .scrollContent)
            .coordinateSpace(name: "searchList")
        }
    }

    private func run(fromKeyboard: Bool = false) {
        keyboardSearch = fromKeyboard
        let term = submittedQuery
        lastSearch = term
        pinned = fromKeyboard
        searchRun += 1
        // BibleSearch publishes its loading state synchronously and scans off-main.
        model.run(term, books: store.books, front: store.front,
                  wholeWords: wholeWords, scope: scope)
    }

    /// A change of option searches again, so the list matches the options
    /// without the reader having to type the words a second time.
    private func rerun() {
        guard !submittedQuery.isEmpty else { return }
        run()
    }
}
