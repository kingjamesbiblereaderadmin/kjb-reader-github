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
    @State private var startingSearch = false
    @State private var keyboardSubmittedAt: ContinuousClock.Instant?
    @FocusState private var editingQuery: Bool
    @State private var submittedQuery = ""
    @State private var editorOpen = false
    @State private var editorFocusedOnce = false
    @State private var editorSession = 0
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
    private var loading: Bool { startingSearch || model.searching }
    private var readyKeyboardRun: Int? {
        keyboardSearch && !loading && !editingQuery ? searchRun : nil
    }
    private var showCount: Bool { model.searched && !loading }

    private var resultCount: some View {
        Text(model.hits.count == 1 ? "1 result" : "\(model.hits.count) results")
            .kjbFont(10, bold: true)
            .multilineTextAlignment(.center)
            .accessibilityAddTraits(.isHeader)
    }

    private var searchStatus: some View {
        VStack(spacing: 4) {
            if loading || keyboardSearch {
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
                // Remove the original form from the visible hierarchy before
                // asking watchOS to present its full-screen keyboard.
                resultsList
                    .opacity(coverForm ? 0 : 1)
                    .accessibilityHidden(coverForm)
                    .allowsHitTesting(!coverForm)

                if editorOpen || keyboardSearch {
                    Color.black.ignoresSafeArea()
                }

                // The native editor is independent of the List. It stays
                // mounted until keyboard dismissal and result positioning end.
                if editorOpen || keyboardSearch {
                    nativeEditor
                        .opacity(keyboardSearch ? 0 : 1)
                        .accessibilityHidden(keyboardSearch)
                        .allowsHitTesting(!keyboardSearch)
                }

                if keyboardSearch {
                    searchStatus
                        .padding(.horizontal, 8)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(Color.black.ignoresSafeArea())
                        .transition(.identity)
                }
            }
            .transaction { transaction in
                if coverForm {
                    transaction.animation = nil
                    transaction.disablesAnimations = true
                }
            }
            .task(id: editorSession) {
                guard editorOpen, !keyboardSearch else { return }
                let session = editorSession
                // Commit the isolated editor's first frame before opening
                // native input. This avoids presenting it over the old form.
                do { try await Task.sleep(for: .milliseconds(80)) }
                catch { return }
                guard !Task.isCancelled, editorOpen, !keyboardSearch,
                      editorSession == session else { return }
                editingQuery = true
            }
            .onChange(of: editingQuery) { _, focused in
                guard editorOpen, !keyboardSearch else { return }
                if focused { editorFocusedOnce = true }
            }
            .task(id: editorOpen && editorFocusedOnce && !editingQuery && !keyboardSearch) {
                // Focus loss can precede native Search submission. Cancel
                // only after allowing that callback to claim the session.
                guard editorOpen, editorFocusedOnce, !editingQuery, !keyboardSearch else { return }
                let session = editorSession
                do { try await Task.sleep(for: .milliseconds(350)) }
                catch { return }
                guard !Task.isCancelled, editorOpen, editorFocusedOnce,
                      !editingQuery, !keyboardSearch, editorSession == session else { return }
                cancelEditor()
            }
            .task(id: searchRun) {
                guard keyboardSearch, startingSearch else { return }
                let run = searchRun
                // Let the loading cover render before starting the search or
                // publishing any model changes.
                do { try await Task.sleep(for: .milliseconds(16)) }
                catch { return }
                guard !Task.isCancelled, run == searchRun, keyboardSearch else { return }
                withoutMotion {
                    launchSearch()
                    startingSearch = false
                }
            }
            .task(id: readyKeyboardRun) {
                guard let run = readyKeyboardRun else { return }
                // A cached result can arrive while the system keyboard is
                // still animating out. Hold only the remainder of that brief
                // transition, not an extra delay after a slow search.
                if let submitted = keyboardSubmittedAt {
                    let clock = ContinuousClock()
                    do { try await clock.sleep(until: submitted.advanced(by: .milliseconds(350)), tolerance: nil) }
                    catch { return }
                }
                guard !Task.isCancelled, readyKeyboardRun == run else { return }
                // The list is already laid out behind the cover.
                withoutMotion {
                    if let first = model.hits.first {
                        proxy.scrollTo(first.id, anchor: .top)
                    } else if model.searched {
                        proxy.scrollTo("noHits", anchor: .top)
                    }
                }
                await Task.yield()
                guard !Task.isCancelled, readyKeyboardRun == run else { return }
                withoutMotion {
                    editorOpen = false
                    editorFocusedOnce = false
                    keyboardSearch = false
                    keyboardSubmittedAt = nil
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
                    .disabled(speech.playing || coverForm)
                }
            }
        }
        .routeTitle(.search)
        // Owner 2026-12-04: the term stays while a result is open in the
        // reader, so the verse marks the word that was searched for. A chapter
        // opened on its own carries no verse, so it never lights up.
    }

    private func openEditor() {
        guard !coverForm else { return }
        withoutMotion {
            query = submittedQuery
            editorFocusedOnce = false
            editorOpen = true
            editorSession += 1
        }
    }

    private func cancelEditor() {
        guard !keyboardSearch else { return }
        withoutMotion {
            query = submittedQuery
            editingQuery = false
            editorFocusedOnce = false
            editorOpen = false
        }
    }

    private func submitEditor() {
        guard editorOpen, !keyboardSearch else { return }
        let term = trimmedQuery
        guard !term.isEmpty else { cancelEditor(); return }
        withoutMotion {
            keyboardSearch = true
            startingSearch = true
            keyboardSubmittedAt = ContinuousClock().now
            submittedQuery = term
            query = term
            run(fromKeyboard: true)
            // Loading is set before the native editor is asked to dismiss.
            editingQuery = false
        }
    }

    private var nativeEditor: some View {
        VStack(spacing: 10) {
            // Remain focusable even while the native keyboard is showing.
            // If automatic focus is unavailable, this is a tappable fallback.
            TextField("Search the Bible", text: $query)
                .focused($editingQuery)
                .submitLabel(.search)
                .onSubmit { submitEditor() }
                .opacity(editorFocusedOnce ? 0.02 : 1)
            Button("Cancel", action: cancelEditor)
                .buttonStyle(.plain)
                .foregroundStyle(.secondary)
        }
        .padding(.horizontal, 8)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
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
                Button(action: openEditor) {
                    HStack {
                        Text(submittedQuery.isEmpty ? "Search the Bible" : submittedQuery)
                            .foregroundStyle(submittedQuery.isEmpty ? Color.secondary : Color.primary)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Image(systemName: "magnifyingglass")
                            .foregroundStyle(.secondary)
                    }
                }
                .buttonStyle(.plain)
                .id("pageTop")
                .accessibilityLabel("Search the Bible")
                .accessibilityValue(submittedQuery)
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
        // Keyboard submissions launch from the view task after the cover
        // has had an opportunity to render. Filter changes run immediately.
        if !fromKeyboard { launchSearch() }
    }

    private func launchSearch() {
        model.run(submittedQuery, books: store.books, front: store.front,
                  wholeWords: wholeWords, scope: scope)
    }

    /// A change of option searches again, so the list matches the options
    /// without the reader having to type the words a second time.
    private func rerun() {
        guard !submittedQuery.isEmpty, !coverForm else { return }
        run()
    }
}
