import SwiftUI
import WatchKit
import CoreText

/// Use SwiftUI's native search interface (and Apple's own watch keyboard)
/// rather than presenting a TextField editor from a row inside the List.
struct SearchView: View {
    @Environment(\.readerScale) private var readerScale
    @ScaledMetric(relativeTo: .body) private var promptBaseSize: CGFloat = 16
    @State private var query = ""
    @State private var submittedQuery = ""
    @State private var requestID = 0

    // Measure the native system font rather than truncating the prompt by
    // character count. Reserve room for the system search icon, input
    // affordances, list margins and a small safety inset.
    private var searchPrompt: String {
        let available = max(0, WKInterfaceDevice.current().screenBounds.width
                            - 64 * max(1, readerScale) - 6)
        let pointSize = max(13, promptBaseSize * readerScale)
        let font = CTFontCreateUIFontForLanguage(.system, pointSize, nil)
            ?? CTFontCreateWithName("Helvetica" as CFString, pointSize, nil)
        let fontKey = NSAttributedString.Key(rawValue: kCTFontAttributeName as String)
        for candidate in ["Search the Bible", "Search Bible", "Search"] {
            let text = NSAttributedString(string: candidate, attributes: [fontKey: font])
            let line = CTLineCreateWithAttributedString(text as CFAttributedString)
            let width = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
            if ceil(width) <= available { return candidate }
        }
        return "Search"
    }

    var body: some View {
        WatchSearchResults(query: $query, submittedQuery: submittedQuery, requestID: requestID)
            .searchable(text: $query, placement: .automatic, prompt: searchPrompt)
            .onSubmit(of: .search) {
                let term = query.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !term.isEmpty else { return }
                var transaction = Transaction(animation: nil)
                transaction.disablesAnimations = true
                withTransaction(transaction) {
                    submittedQuery = term
                    requestID &+= 1
                }
            }
            .routeTitle(.search)
    }
}

/// These environment values belong inside the searchable hierarchy. They
/// describe the system's actual search interaction, not a guessed focus delay.
private struct WatchSearchResults: View {
    @Environment(\.isSearching) private var isSearching
    @Environment(\.dismissSearch) private var dismissSearch
    @EnvironmentObject var speech: SpeechController
    @EnvironmentObject var store: BibleStore
    @StateObject private var model = BibleSearch()
    @Binding var query: String
    let submittedQuery: String
    let requestID: Int
    @State private var launchedRequest = 0
    @State private var completedRequest = 0
    @State private var pinned = false
    @State private var nativeInteraction = false
    @AppStorage(Pref.search) private var lastSearch = ""
    @State private var wholeWords = false
    @State private var scope: TestamentScope = .all

    private var keyboardSearch: Bool { requestID != completedRequest }
    private var loading: Bool { requestID != launchedRequest || model.searching }
    private var coverForm: Bool { isSearching || nativeInteraction || keyboardSearch }
    private var readyRun: Int? { keyboardSearch && !loading && !isSearching ? requestID : nil }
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
                resultsList
                    .accessibilityHidden(keyboardSearch)
                    .allowsHitTesting(!keyboardSearch)
                // Cover the content for the entire native search interaction.
                // Only a confirmed, nonempty submission shows the spinner.
                if coverForm {
                    Color.black.ignoresSafeArea()
                        .allowsHitTesting(keyboardSearch)
                    if keyboardSearch {
                        searchStatus
                            .padding(.horizontal, 8)
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
                }
            }
            .transaction { transaction in
                transaction.animation = nil
                transaction.disablesAnimations = true
            }
            .task(id: requestID) {
                guard requestID != launchedRequest else { return }
                let run = requestID
                withoutMotion {
                    pinned = true
                    lastSearch = submittedQuery
                    model.run(submittedQuery, books: store.books, front: store.front,
                              wholeWords: wholeWords, scope: scope)
                    launchedRequest = run
                }
                // The loading state is already visible before the app asks
                // Apple's native search interface to dismiss.
                await Task.yield()
                guard !Task.isCancelled, requestID == run else { return }
                dismissSearch()
            }
            .task(id: readyRun) {
                guard let run = readyRun else { return }
                await Task.yield()
                guard !Task.isCancelled, readyRun == run else { return }
                withoutMotion {
                    if let first = model.hits.first {
                        proxy.scrollTo(first.id, anchor: .top)
                    } else {
                        proxy.scrollTo("noHits", anchor: .top)
                    }
                    nativeInteraction = false
                    completedRequest = run
                }
                query = submittedQuery
            }
            .onChange(of: isSearching) { _, active in
                if active { withoutMotion { nativeInteraction = true } }
            }
            .task(id: nativeInteraction && !isSearching && !keyboardSearch) {
                guard nativeInteraction, !isSearching, !keyboardSearch else { return }
                // Allow a Search callback delivered with native dismissal
                // to claim the interaction before treating it as Cancel.
                do { try await Task.sleep(for: .milliseconds(150)) }
                catch { return }
                guard !Task.isCancelled, !isSearching, !keyboardSearch else { return }
                withoutMotion {
                    nativeInteraction = false
                    query = submittedQuery
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        pinned = false
                        withAnimation(.easeInOut(duration: 0.3)) {
                            proxy.scrollTo("pageTop", anchor: .bottom)
                        }
                    } label: {
                        Label("Top", systemImage: "arrow.up")
                    }
                    .accessibilityLabel("Jump to top of search")
                    .disabled(speech.playing || coverForm)
                }
            }
        }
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
                Picker("Testament", selection: $scope) {
                    ForEach(TestamentScope.allCases) { option in
                        Text(option.title).tag(option)
                    }
                }
                .id("pageTop")
                .onChange(of: scope) { _, _ in rerun() }
                Toggle("Whole words", isOn: $wholeWords)
                    .onChange(of: wholeWords) { _, _ in rerun() }
                    .onGeometryChange(for: Bool.self) { row in
                        row.frame(in: .named("searchList")).maxY <= 4
                    } action: { above in
                        guard !coverForm, showCount else { return }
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

    private func rerun() {
        guard !submittedQuery.isEmpty, !coverForm else { return }
        model.run(submittedQuery, books: store.books, front: store.front,
                  wholeWords: wholeWords, scope: scope)
    }
}
