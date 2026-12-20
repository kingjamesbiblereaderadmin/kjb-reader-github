import SwiftUI

/// Owner 2026-12-04: search on the watch. It runs the same engine as the
/// television and the headset, so a Psalm's superscription, a book's colophon
/// and a word carrying a ligature are found on every platform alike.
struct SearchView: View {
    @EnvironmentObject var speech: SpeechController
    @EnvironmentObject var store: BibleStore
    @StateObject private var model = BibleSearch()
    /// Owner 2026-12-04: the page holds the spinner itself for a moment on every
    /// search. After the first search the books are already in memory, so the
    /// search finished in a few milliseconds and the spinner had nothing to show.
    @State private var busy = false
    @State private var busyRun = 0
    @State private var keyboardSearch = false
    @State private var viewportHeight: CGFloat = 0
    @State private var viewportTop: CGFloat = 0
    @State private var query = ""
    // Owner 2026-12-04: the term is kept, so the reader marks it too.
    @AppStorage(Pref.search) private var lastSearch = ""
    /// Owner 2026-12-04: the search asks only for whole words when wanted, and
    /// only in the testament chosen.
    @State private var wholeWords = false
    @State private var scope: TestamentScope = .all

    @State private var pinnedSpacer: CGFloat?
    @State private var stripHeight: CGFloat = 20

    private var showCount: Bool { model.searched && !busy && !model.searching }

    private var showStatus: Bool { busy || model.searching || showCount }
    private var loadingFromKeyboard: Bool { keyboardSearch && (busy || model.searching) }

    private var resultCount: some View {
        Text(model.hits.count == 1 ? "1 result" : "\(model.hits.count) results")
            .kjbFont(10, bold: true)
            .multilineTextAlignment(.center)
            .accessibilityAddTraits(.isHeader)
    }

    private var searchStatus: some View {
        VStack(spacing: 4) {
            if busy || model.searching {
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

    var body: some View {
        ScrollViewReader { proxy in
            let pinned = showCount && pinnedSpacer != nil
            // Keep the trigger independent of the measured strip height to avoid flicker.
            let pinThreshold = viewportTop + 20
            let headerHeight = stripHeight
            let stripBottom = viewportTop + headerHeight
            VStack(spacing: 0) {
                if pinned {
                    resultCount
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 3)
                        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height in
                            stripHeight = height
                        }
                }

                List {
                    TextField("Search the Bible", text: $query)
                        .id("pageTop")
                        .submitLabel(.search)
                        .onSubmit {
                            withTransaction(Transaction(animation: nil)) {
                                run(fromKeyboard: true)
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

                    if showStatus {
                        searchStatus
                            // A transparent List row still reserves its full height.
                            // Collapse it in place so its top remains the unpin trigger.
                            .frame(height: pinned ? pinnedSpacer : nil, alignment: .top)
                            .clipped()
                            .environment(\.defaultMinListRowHeight, 0)
                            .opacity(pinned || loadingFromKeyboard ? 0 : 1)
                            .accessibilityHidden(pinned || loadingFromKeyboard)
                            // Keep the scroll target stable while the loading panel is visible.
                            .frame(minHeight: loadingFromKeyboard ? viewportHeight : nil, alignment: .top)
                            .onGeometryChange(for: CGFloat?.self) { row in
                                let top = row.frame(in: .named("searchViewport")).minY
                                guard top <= pinThreshold else { return nil }
                                return min(headerHeight, max(0, stripBottom - top))
                            } action: { remaining in
                                // Only reserve the part covered by the strip on entry.
                                // Freezing it lets subsequent scrolling move the results.
                                if remaining == nil || pinnedSpacer == nil {
                                    pinnedSpacer = remaining
                                }
                            }
                            .listRowInsets(EdgeInsets())
                            .id("resultsStart")
                            .listRowBackground(Color.clear)
                    }

                    if showCount && model.hits.isEmpty {
                        Text("Nothing found").foregroundStyle(.secondary)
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
                                Text(AttributedString.marked(hit.text, query))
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
                // Keep the scroll origin stable when the header takes its own
                // space. Clip the list at the header's bottom edge.
                .padding(.top, pinned ? -stripHeight : 0)
                .clipped()
            }
            .coordinateSpace(name: "searchViewport")
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height in
                viewportHeight = height
            }
            .onGeometryChange(for: CGFloat.self) { $0.safeAreaInsets.top } action: { inset in
                viewportTop = inset
            }
            // Hide the form immediately, then position the native list behind the panel.
            .opacity(loadingFromKeyboard ? 0 : 1)
            .accessibilityHidden(loadingFromKeyboard)
            .allowsHitTesting(!loadingFromKeyboard)
            .overlay {
                if loadingFromKeyboard {
                    searchStatus
                        .padding(.horizontal, 8)
                        .transition(.identity)
                }
            }
            .transaction { transaction in
                if loadingFromKeyboard {
                    transaction.animation = nil
                    transaction.disablesAnimations = true
                }
            }
            .onChange(of: busyRun) { _, _ in
                if keyboardSearch {
                    withTransaction(Transaction(animation: nil)) {
                        proxy.scrollTo("resultsStart", anchor: .top)
                    }
                }
            }
            .onChange(of: showStatus) { _, visible in
                if !visible { pinnedSpacer = nil }
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        withAnimation(.easeInOut(duration: 0.3)) {
                            proxy.scrollTo("pageTop", anchor: .top)
                        }
                    } label: {
                        Label("Top", systemImage: "arrow.up")
                    }
                    .accessibilityLabel("Jump to top of search")
                    .disabled(speech.playing)
                }
            }
        }
        .routeTitle(.search)
        // Owner 2026-12-04: the term stays while a result is open in the
        // reader, so the verse marks the word that was searched for. A chapter
        // opened on its own carries no verse, so it never lights up.
    }

    private func run(fromKeyboard: Bool = false) {
        keyboardSearch = fromKeyboard
        lastSearch = query
        busyRun += 1
        let thisRun = busyRun
        busy = true
        // Give SwiftUI a frame to draw the spinner before starting the
        // search task. This is important on later searches, which can finish
        // quickly because the Bible text is already cached in memory.
        Task { @MainActor in
            await Task.yield()
            guard thisRun == busyRun else { return }
            model.run(query, books: store.books, front: store.front,
                      wholeWords: wholeWords, scope: scope)
            // Keep the indicator visible briefly even when cached results
            // return almost immediately.
            try? await Task.sleep(nanoseconds: 700_000_000)
            if thisRun == busyRun { busy = false }
        }
    }

    /// A change of option searches again, so the list matches the options
    /// without the reader having to type the words a second time.
    private func rerun() {
        guard !query.isEmpty else { return }
        run()
    }
}
