import SwiftUI
import UIKit
import CoreImage.CIFilterBuiltins

/// Atomic geometry avoids mixing old verse positions with new heading frames.
private struct TVReaderRows: PreferenceKey {
    static var defaultValue: [Int: CGRect] = [:]
    static func reduce(value: inout [Int: CGRect], nextValue: () -> [Int: CGRect]) {
        value.merge(nextValue(), uniquingKeysWith: { _, latest in latest })
    }
}

private extension Notification.Name {
    static let tvSearchJumpToTop = Notification.Name("tvSearchJumpToTop")
    static let tvReaderJumpToTop = Notification.Name("tvReaderJumpToTop")
}

/// The extra pages the television offers beside the Bible itself.
enum TVPage: Hashable {
    case gospel, search, text, resources, about
    /// A testament's title page: the one printed before Genesis and before
    /// Matthew, keyed "old" or "new".
    case testament(String)

    var title: String {
        switch self {
        case .gospel: return "Gospel"
        case .search: return "Search"
        case .text: return "Settings"
        case .resources: return "Resources"
        case .about: return "About"
        case .testament: return "Title Page"
        }
    }

    var icon: String {
        switch self {
        case .gospel: return "heart.fill"
        case .search: return "magnifyingglass"
        case .text: return "gearshape"
        case .resources: return "books.vertical.fill"
        case .about: return "info.circle"
        case .testament: return "book.closed"
        }
    }
}

/// Scale player and header symbols with the adjoining text.
private struct TVSymbolFont: ViewModifier {
    @Environment(\.readerScale) private var scale
    let size: CGFloat

    func body(content: Content) -> some View {
        content.font(.system(size: size * scale, weight: .semibold))
    }
}

private extension View {
    func tvSymbolFont(_ size: CGFloat) -> some View {
        modifier(TVSymbolFont(size: size))
    }
}

/// Consistent fixed header shared by the Apple TV information pages.
private struct TVSidePageHeader: View {
    let title: String
    let icon: String
    let close: () -> Void
    var mark: String? = nil

    var body: some View {
        HStack(spacing: 12) {
            Button(action: close) {
                Label("Main Menu", systemImage: "chevron.left").kjbFont(16)
            }
            Spacer(minLength: 16)
            HStack(spacing: 10) {
                if let mark {
                    Text(mark).kjbFont(25, bold: true).accessibilityHidden(true)
                } else if !icon.isEmpty {
                    Image(systemName: icon).tvSymbolFont(21)
                }
                Text(title).kjbFont(20, bold: true)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .foregroundStyle(.primary)
        }
        .padding(.vertical, 8)
        .overlay(alignment: .bottom) {
            Rectangle().fill(Color.white.opacity(0.18)).frame(height: 1)
        }
    }
}

/// tvOS reader. Same Bible data, models, store and speech as the phone and the
/// watch app, laid out for a television: the title centred at the top, the books
/// in one column down the left in Bible order, the chapters to the right of them,
/// and the chapter itself with its book name centred above the words.
struct TVRoot: View {
    @EnvironmentObject var store: BibleStore
    @Environment(\.readerScale) private var readerScale
    @State private var book: BookInfo?
    @State private var selectedChapter = 1
    @State private var open: Place?
    @State private var page: TVPage?
    @State private var sidePage: TVPage?
    @State private var searchDestination: SearchReaderTarget?
    // Changing the session identity discards the query, results and selected row.
    @State private var searchSession = 0
    /// Owner 2026-12-04: which page was opened last, so coming back lands the
    /// remote on the row that opened it.
    @State private var lastPage: TVPage?
    @State private var lastHomeFocus: TVFocus = .page(.gospel)
    @State private var contentsReturnAnchor: TVContentsReturnAnchor?
    @State private var contentsReturnRequest = 0
    /// Owner 2026-12-04: true when a title page is reading on into a chapter.
    @State private var autoPlayChapter = false
    /// Owner 2026-12-04: true when a title page is read on arrival, as after
    /// Malachi 4.
    @State private var autoPlayPage = false
    /// Owner 2026-12-04: set when a title page has just been read, so the
    /// chapter it opens does not repeat it.
    @State private var skipTestamentPage = false
    @FocusState private var focus: TVFocus?
    @AppStorage(Pref.welcome) private var welcomed = false

    /// Restore focus to the requested home item; a fresh home defaults to Gospel.
    private func land(_ target: TVFocus?) {
        // Restore focus once, immediately. Re-applying it after a delay made
        // the first directional press feel unresponsive on the home screen.
        let destination = target ?? .page(.gospel)
        lastHomeFocus = destination
        focus = destination
        switch destination {
        case .book, .page: contentsReturnRequest &+= 1
        case .chapter, .menu: break
        }
    }

    private func selectSidePage(_ item: TVPage?) {
        if (sidePage == .search) != (item == .search) {
            searchSession &+= 1
            // Remove the old persistent keyword from earlier TV builds.
            UserDefaults.standard.removeObject(forKey: Pref.search)
        }
        sidePage = item
    }

    private func closeSidePageToMenu() {
        selectSidePage(nil)
        land(lastPage.map { .page($0) })
    }

    private func showChapterMenu() {
        // Return to the book that opened this picker, not to Gospel at the
        // top of the contents. The mounted list keeps its scroll position.
        if let book { land(.book(book.abbr)) }
        else { land(lastPage.map { .page($0) }) }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 14) {
                // The home opens with Gospel already highlighted, so the
                // remote's next up/down press moves naturally through the menu.
                // Owner 2026-12-04: the home carries the title alone, centred;
                // the icon with the features lives in the television's own icon.
                Text("KJB Reader")
                    .kjbFont(58, bold: true)
                    .foregroundStyle(
                        LinearGradient(colors: [.yellow, .orange, .pink, .purple, .blue],
                                       startPoint: .leading, endPoint: .trailing)
                    )
                    .shadow(color: .black.opacity(0.55), radius: 6, y: 3)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)

                HStack(alignment: .top, spacing: 36) {
                    // Owner 2026-12-04: each column is its own focus section,
                    // so left and right always step between them.
                    TVBookList(selected: book?.abbr, selectedPage: lastPage, activePage: sidePage,
                                focus: $focus, returnAnchor: $contentsReturnAnchor,
                                returnRequest: contentsReturnRequest, open: { item in
                        lastPage = item
                        lastHomeFocus = .page(item)
                        if case .testament = item {
                            if sidePage == .search { selectSidePage(nil) }
                            page = item
                        } else {
                            // Release the home-menu focus before presenting a
                            // side page. The destination page establishes its
                            // own focus target when it appears.
                            focus = nil
                            selectSidePage(item)
                        }
                    }) { picked in
                        // Selecting a book from the contents must dismiss any
                        // open side page (Gospel, Resources, Font, etc.) so the
                        // chapter picker replaces it in the right-hand column.
                        if book?.abbr != picked.abbr { selectedChapter = 1 }
                        book = picked
                        selectSidePage(nil)
                        // Transfer focus after the selected book's picker exists.
                        // A stale request must not steal focus from a new page.
                        DispatchQueue.main.async {
                            guard book?.abbr == picked.abbr, sidePage == nil,
                                  open == nil, page == nil else { return }
                            land(.chapter(selectedChapter))
                        }
                    }
                    .frame(width: 540 * max(1, min(readerScale, 1.18)))
                    .focusSection()

                    if let sidePage {
                        Group {
                            switch sidePage {
                            case .gospel: TVGospelView(close: closeSidePageToMenu)
                            case .search:
                                TVSearchView(goHome: closeSidePageToMenu) { hit, term in
                                    searchDestination = SearchReaderTarget(hit, query: term)
                                }
                                .id(searchSession)
                            case .text: TVTextSettingsView(close: closeSidePageToMenu)
                            case .resources: TVResourcesView(close: closeSidePageToMenu)
                            case .about: TVAboutView(close: closeSidePageToMenu)
                            case .testament: EmptyView()
                            }
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .focusSection()
                    } else if let book {
                        TVChapterPicker(book: book, focus: $focus,
                                        showMenu: showChapterMenu) { place in
                            selectedChapter = place.chapter
                            lastHomeFocus = .chapter(place.chapter)
                            open = place
                        }
                        .id(book.abbr)
                        .focusSection()
                    } else {
                        VStack {
                            Text("Choose a book to begin")
                                .kjbFont(30)
                                .foregroundStyle(.primary)
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
                }
            }
            // Keep the home title and its breathing room in a stable,
            // full-height layout. A side panel's intrinsic content height must
            // not make the title/header area jump upward when the panel opens.
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .padding(.horizontal, 40)
            .padding(.top, 20)
            // Gospel is the initial home focus; directional presses now move
            // through the visible menu rows and book list normally.
            .defaultFocus($focus, lastHomeFocus)
            .navigationDestination(item: $searchDestination) { result in
                TVReader(place: result.place, searchTarget: result,
                         onMainMenu: {
                             searchDestination = nil
                             selectSidePage(nil)
                             book = nil
                             lastPage = .search
                             land(.page(.search))
                         }, onSearchResults: {
                             // Return to the existing session and result row,
                             // rather than treating Back to Search as a fresh visit.
                             searchDestination = nil
                         })
            }
            .navigationDestination(item: $open) { place in
                TVReader(place: place, autoPlay: autoPlayChapter,
                         onAutoPlayDone: { autoPlayChapter = false },
                         skipTestamentPage: skipTestamentPage)
            }
            .navigationDestination(item: $page) { item in
                if case .testament(let key) = item {
                    TVTestamentPageView(key: key, autoPlay: autoPlayPage,
                                        open: { place, play in
                        autoPlayChapter = play
                        skipTestamentPage = play
                        open = place
                    })
                }
            }
        }
        .onChange(of: welcomed) { isWelcomed in
            // Re-establish the initial focus after the first-run welcome
            // screen closes, when the home screen is actually interactive.
            if isWelcomed { focus = .page(.gospel) }
        }
        // Owner 2026-12-04: the first launch opens on a welcome screen, so the
        // app introduces itself once and the home is entered from there.
        .fullScreenCover(isPresented: Binding(get: { !welcomed },
                                              set: { done in if !done { welcomed = true } })) {
            TVWelcome { welcomed = true }
        }
        .onChange(of: page) { value in
            // Owner 2026-12-04: back from the Gospel, Resources, About, Text or
            // a title page returns focus to that row, and the book selector is
            // left deselected.
            guard value == nil else { return }
            autoPlayPage = false
            book = nil
            // Owner 2026-12-04: coming back from Search left the home with
            // nothing focused, so up and down did nothing. The focus is cleared
            // and set again a beat later, which gives the remote somewhere to
            // land, and with no page to return to the resting target takes it.
            land(lastPage.map { .page($0) })
        }
        .onChange(of: focus) { previous, target in
            guard page == nil, open == nil, searchDestination == nil else { return }
            // Default focus is an entry destination, not a binding to every
            // remote movement. Updating it here makes tvOS re-evaluate and
            // scroll the contents when the adjacent panel changes focus.
            guard sidePage == nil, let book else { return }
            switch previous {
            case .chapter?, .menu?: break
            default: return
            }
            // Native directional movement between chapter buttons is unchanged.
            // If Left crosses into the contents column, land on the chosen
            // book rather than whichever row is at the chapter button's height.
            switch target {
            case .book?, .page?:
                land(.book(book.abbr))
            default:
                break
            }
        }
        .onChange(of: open) { previous, value in
            guard value == nil else { return }
            // Returning from an ordinary reader restores its chapter button.
            // The left contents column still displays the selected book.
            if let previous, let book, previous.abbr == book.abbr, sidePage == nil {
                selectedChapter = previous.chapter
                land(.chapter(selectedChapter))
                contentsReturnRequest &+= 1
            }
            skipTestamentPage = false
        }
    }
}

/// Which control holds the remote's focus.
enum TVFocus: Hashable {
    case book(String)
    case chapter(Int)
    case page(TVPage)
    /// Owner 2026-12-04: the way out of the chapter column, so the menu rows
    /// at the head of the book column can always be reached.
    case menu
}

/// One column of books, in Bible order, so pressing down walks the canon rather
/// than jumping across rows.
/// Menu rows draw their own focus (a flat white row). A bare ButtonStyle has no
/// tvOS platter, lift or shadow, so nothing is drawn over the row or its neighbours.
private struct TVMenuRowStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
    }
}

/// Measure the three real section headers without altering remote focus or
/// making the rows lazy again.
private struct TVMenuHeaderTops: PreferenceKey {
    static var defaultValue: [TVMenuSection: CGFloat] = [:]
    static func reduce(value: inout [TVMenuSection: CGFloat], nextValue: () -> [TVMenuSection: CGFloat]) {
        value.merge(nextValue(), uniquingKeysWith: { _, latest in latest })
    }
}

/// Store the clicked row's relative vertical location rather than its ID
/// as a continuously bound scroll position. Restore only on explicit return.
private struct TVContentsReturnAnchor {
    let target: TVFocus
    let fraction: CGFloat
    let wasAtTop: Bool
}

private struct TVContentsRowFrames: PreferenceKey {
    static var defaultValue: [TVFocus: CGRect] = [:]
    static func reduce(value: inout [TVFocus: CGRect], nextValue: () -> [TVFocus: CGRect]) {
        value.merge(nextValue(), uniquingKeysWith: { _, latest in latest })
    }
}

// Geometry samples are not observable: scrolling must not invalidate every row.
private final class TVContentsLayout {
    var frames: [TVFocus: CGRect] = [:]
    var viewportHeight: CGFloat = 0
    var menuTop: CGFloat = 0
}

private struct TVBookList: View {
    @EnvironmentObject var store: BibleStore
    @Environment(\.readerScale) private var readerScale
    let selected: String?
    let selectedPage: TVPage?
    let activePage: TVPage?
    var focus: FocusState<TVFocus?>.Binding
    @Binding var returnAnchor: TVContentsReturnAnchor?
    let returnRequest: Int
    let open: (TVPage) -> Void
    let pick: (BookInfo) -> Void
    @State private var dockedHeader: TVMenuHeaderViewport.Docked?
    @State private var layout = TVContentsLayout()

    var body: some View {
        // Keep the eager rows and native directional focus. The sticky
        // header is a separate, noninteractive visual layer.
        GeometryReader { geometry in
            // Keep individual rows compact with modest breathing room. The larger
            // separation belongs between the Menu, Old Testament and New Testament sections.
            let rowHeight = min(46, max(34, geometry.size.height * 0.046)) * readerScale
            let rowGap = min(7, max(5, geometry.size.height * 0.0055))
            let rowVerticalInset = min(2, max(1, geometry.size.height * 0.0018))
            let headerHeight = min(42, max(32, geometry.size.height * 0.041)) * readerScale
            let sectionGap = min(84, max(64, geometry.size.height * 0.065))

            // Native focus still owns ordinary scrolling. The proxy is only
            // used for an explicit return to the row that opened a page.
            ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: rowGap) {
                    measuredSectionHeader(.menu, height: headerHeight)
                    ForEach([TVPage.gospel, .search, .text, .about, .resources], id: \.self) { item in
                        let isFocused = focus.wrappedValue == .page(item)
                        let isActive = isFocused || activePage == item
                        Button {
                            remember(.page(item))
                            open(item)
                        } label: {
                            HStack(spacing: 8) {
                                Label(item.title, systemImage: item.icon)
                                    .kjbFont(18)
                                Spacer(minLength: 0)
                                Image(systemName: "chevron.right")
                                    .kjbFont(12, bold: true)
                                    .foregroundStyle(Color.black)
                                    .opacity(isActive ? 1 : 0)
                                    .accessibilityHidden(true)
                            }
                            .foregroundStyle(isActive ? Color.black : Color.primary)
                            .padding(.horizontal, 8)
                            .padding(.vertical, rowVerticalInset)
                            .frame(maxWidth: .infinity, minHeight: rowHeight, alignment: .leading)
                            .background {
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .fill(isActive ? Color.white : (selectedPage == item ? Color.white.opacity(0.18) : Color.white.opacity(0.08)))
                                    .overlay {
                                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                                            .stroke(Color.white.opacity(isActive ? 0 : 0.16), lineWidth: 1)
                                    }
                            }
                            .contentShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                        .focused(focus, equals: .page(item))
                        .id(TVFocus.page(item))
                        .background(measureRow(.page(item)))
                        .buttonStyle(TVMenuRowStyle())
                        .focusEffectDisabled()
                    }
                    Color.clear.frame(height: sectionGap)

                    measuredSectionHeader(.old, height: headerHeight)
                    titleRow("old", "Title Page", rowHeight: rowHeight, verticalInset: rowVerticalInset)
                    ForEach(store.books.filter { $0.ot }) { b in
                        row(b, rowHeight: rowHeight, verticalInset: rowVerticalInset)
                    }
                    Color.clear.frame(height: sectionGap)

                    measuredSectionHeader(.new, height: headerHeight)
                    titleRow("new", "Title Page", rowHeight: rowHeight, verticalInset: rowVerticalInset)
                    ForEach(store.books.filter { !$0.ot }) { b in
                        row(b, rowHeight: rowHeight, verticalInset: rowVerticalInset)
                    }
                }
                // Horizontal and bottom insets belong to the list; top breathing room
                // is part of each section header so it remains present while pinned.
                .padding(.horizontal, 8)
                .padding(.top, 18)
                .padding(.bottom, 40)
                .id("tvContentsTop")
            }
            .coordinateSpace(name: "tvContentsScroll")
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height in
                layout.viewportHeight = height
            }
            .onPreferenceChange(TVContentsRowFrames.self) { frames in
                layout.frames = frames
            }
            .task(id: returnRequest) {
                guard returnRequest > 0, let saved = returnAnchor,
                      canRestore(saved) else { return }
                // Wait for the returning panel and focus layout, then correct
                // the offset once, without another focus assignment.
                await Task.yield()
                guard !Task.isCancelled, canRestore(saved) else { return }
                var transaction = Transaction(animation: nil)
                transaction.disablesAnimations = true
                withTransaction(transaction) {
                    if saved.wasAtTop {
                        proxy.scrollTo("tvContentsTop", anchor: .top)
                    } else {
                        proxy.scrollTo(saved.target, anchor: UnitPoint(x: 0.5, y: saved.fraction))
                    }
                }
            }
            .task(id: readerScale) {
                // Resizing Settings also resizes the left column. Keep its
                // last selected row in the same relative place while the
                // remote remains on the fixed size controls.
                guard activePage == .text, let saved = returnAnchor,
                      saved.target == .page(.text) else { return }
                await Task.yield()
                guard !Task.isCancelled, activePage == .text else { return }
                var transaction = Transaction(animation: nil)
                transaction.disablesAnimations = true
                withTransaction(transaction) {
                    if saved.wasAtTop {
                        proxy.scrollTo("tvContentsTop", anchor: .top)
                    } else {
                        proxy.scrollTo(saved.target, anchor: UnitPoint(x: 0.5, y: saved.fraction))
                    }
                }
            }
            .onPreferenceChange(TVMenuHeaderTops.self) { tops in
                if let top = tops[.menu] { layout.menuTop = top }
                let next = TVMenuHeaderViewport.docked(
                    tops: tops.mapValues { Double($0) },
                    height: Double(headerHeight + 30)
                )
                if next != dockedHeader { dockedHeader = next }
            }
            .overlay(alignment: .topLeading) {
                if let dockedHeader {
                    contentsSectionHeader(dockedHeader.section.title, height: headerHeight)
                        .padding(.horizontal, 8)
                        .offset(y: CGFloat(dockedHeader.offset))
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            }
            .clipped()
            .padding(.top, 12)
            .frame(maxHeight: .infinity)
            .scrollIndicators(.visible)
            }
        }
        .frame(maxHeight: .infinity)
    }

    private func measureRow(_ target: TVFocus) -> some View {
        GeometryReader { geometry in
            Color.clear.preference(key: TVContentsRowFrames.self,
                value: [target: geometry.frame(in: .named("tvContentsScroll"))])
        }
    }

    private func canRestore(_ saved: TVContentsReturnAnchor) -> Bool {
        if focus.wrappedValue == saved.target { return true }
        // Returning from a reader focuses its chapter on the right, while
        // the left column must still remember the selected book's position.
        if case .chapter? = focus.wrappedValue, let selected {
            return saved.target == .book(selected) && activePage == nil
        }
        return false
    }

    private func remember(_ target: TVFocus) {
        guard let frame = layout.frames[target], layout.viewportHeight > frame.height else { return }
        let fraction = min(1, max(0, frame.minY / (layout.viewportHeight - frame.height)))
        returnAnchor = TVContentsReturnAnchor(target: target, fraction: fraction,
                                            wasAtTop: layout.menuTop >= -1)
    }

    private func measuredSectionHeader(_ section: TVMenuSection, height: CGFloat) -> some View {
        contentsSectionHeader(section.title, height: height)
            .background {
                GeometryReader { geometry in
                    Color.clear.preference(key: TVMenuHeaderTops.self,
                        value: [section: geometry.frame(in: .named("tvContentsScroll")).minY])
                }
            }
    }

    private func contentsSectionHeader(_ title: String, height: CGFloat) -> some View {
        Text(title)
            .kjbFont(15, bold: true)
            .foregroundStyle(Color.white)
            .tracking(1.1)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 12)
            .frame(height: height, alignment: .center)
            // Keep the section headings white against the black menu background.
            .padding(.top, 14)
            .padding(.bottom, 16)
            .background(Color.black)
    }

    private func titleRow(_ key: String, _ label: String, rowHeight: CGFloat, verticalInset: CGFloat) -> some View {
        let isFocused = focus.wrappedValue == .page(.testament(key))
        return Button {
            remember(.page(.testament(key)))
            open(.testament(key))
        } label: {
            Label(label, systemImage: "book.closed")
                .kjbFont(18)
                .foregroundStyle(isFocused ? Color.black : Color.primary)
                .padding(.horizontal, 8)
                .padding(.vertical, verticalInset)
                .frame(maxWidth: .infinity, minHeight: rowHeight, alignment: .leading)
                .background {
                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                        .fill(isFocused ? Color.white : (selectedPage == .testament(key) ? Color.white.opacity(0.18) : Color.white.opacity(0.08)))
                        .overlay {
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .stroke(Color.white.opacity(isFocused ? 0 : 0.16), lineWidth: 1)
                        }
                }
                .contentShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
        .focused(focus, equals: .page(.testament(key)))
        .id(TVFocus.page(.testament(key)))
        .background(measureRow(.page(.testament(key))))
        .buttonStyle(TVMenuRowStyle())
        .focusEffectDisabled()
    }

    private func colour(_ b: BookInfo) -> Color {
        let palette: [Color] = [.orange, .pink, .purple, .blue, .teal, .green, .yellow, .red]
        let i = store.books.firstIndex(of: b) ?? 0
        return palette[i % palette.count]
    }

    private func row(_ b: BookInfo, rowHeight: CGFloat, verticalInset: CGFloat) -> some View {
        let isFocused = focus.wrappedValue == .book(b.abbr)
        return Button {
            remember(.book(b.abbr))
            pick(b)
        } label: {
            HStack(spacing: 8) {
                Text(String(b.name.prefix(1)))
                    .kjbFont(14, bold: true)
                    .foregroundStyle(.black.opacity(0.75))
                    .frame(width: 20 * readerScale, height: 20 * readerScale)
                    .background(Circle().fill(colour(b)))
                Text(b.name)
                    .kjbFont(18)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right")
                    .kjbFont(14, bold: true)
                    .opacity(selected == b.abbr ? 1 : 0)
                    .accessibilityHidden(true)
            }
            .foregroundStyle(isFocused ? Color.black : Color.primary)
            .padding(.horizontal, 8)
            .padding(.vertical, verticalInset)
            .frame(maxWidth: .infinity, minHeight: rowHeight, alignment: .leading)
            .background {
                RoundedRectangle(cornerRadius: 8, style: .continuous)
                    .fill(isFocused ? Color.white : (selected == b.abbr ? Color.white.opacity(0.18) : Color.white.opacity(0.08)))
                    .overlay {
                        RoundedRectangle(cornerRadius: 8, style: .continuous)
                            .stroke(Color.white.opacity(isFocused ? 0 : 0.16), lineWidth: 1)
                    }
            }
            .contentShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
        .focused(focus, equals: .book(b.abbr))
        .id(TVFocus.book(b.abbr))
        .background(measureRow(.book(b.abbr)))
        .buttonStyle(TVMenuRowStyle())
        .focusEffectDisabled()
    }
}

private struct TVChapterPicker: View {
    @Environment(\.readerScale) private var readerScale
    let book: BookInfo
    var focus: FocusState<TVFocus?>.Binding
    let showMenu: () -> Void
    let open: (Place) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            // Navigation stays at the left while the selected book is centred
            // across the chapter column, giving the picker a balanced title bar.
            ZStack {
                Text(book.fullName)
                    .kjbFont(22, bold: true)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.horizontal, 150 * max(1, readerScale))

                HStack {
                    Button {
                        showMenu()
                    } label: {
                        Label("Main Menu", systemImage: "chevron.left")
                            .kjbFont(18)
                    }
                    .focused(focus, equals: .menu)
                    Spacer(minLength: 0)
                }
            }
            .frame(minHeight: 42 * max(1, readerScale))

            Text("CHOOSE A CHAPTER")
                .kjbFont(16, bold: true)
                .tracking(2)
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, alignment: .center)

            ScrollView {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 88 * max(1, readerScale)), spacing: 10)], spacing: 10) {
                    ForEach(1...max(book.chapters, 1), id: \.self) { chapter in
                        Button {
                            open(Place(abbr: book.abbr, chapter: chapter))
                        } label: {
                            Text("\(chapter)")
                                .kjbFont(18)
                                .frame(width: 44 * max(1, readerScale), height: 44 * max(1, readerScale))
                                .contentShape(Circle())
                                .padding(6)
                        }
                        .buttonStyle(.bordered)
                        .buttonBorderShape(.circle)
                        .focused(focus, equals: .chapter(chapter))
                    }
                }
                // Keep the focus-effect circle wholly inside the scroll viewport.
                // The larger top inset protects the first row from the clipped
                // edge of the chapter picker when it receives initial focus.
                .padding(.horizontal, 20)
                .padding(.top, 24)
                .padding(.bottom, 56)
            }
            .frame(maxHeight: .infinity, alignment: .top)
            .scrollIndicators(.visible)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .padding(.horizontal, 4)
        // Owner 2026-12-05: the scroll bar stays on screen in every list and page,
        // so the room can always see how much is left to scroll.
        .scrollIndicators(.visible)
        .frame(maxWidth: .infinity, alignment: .leading)
        .scrollIndicators(.visible)
        // Leave horizontal navigation to tvOS so Left first moves between
        // chapter buttons. The book list is reached only when focus naturally
        // crosses the chapter column boundary.
        // The remote's Menu button returns to the selected book in the
        // contents rather than jumping to the start of the menu.
        .onExitCommand(perform: showMenu)
    }
}

/// One titled box in the player column, shared by the reader and the title
/// page so both carry the same player.
private func playerPanel<Content: View>(_ title: String,
                                        @ViewBuilder content: () -> Content) -> some View {
    VStack(alignment: .leading, spacing: 10) {
        Text(title.uppercased())
            .kjbFont(14, bold: true)
            .tracking(1.4)
            .foregroundStyle(.primary)
        content()
    }
    .fixedSize(horizontal: false, vertical: true)
    .padding(.vertical, 12)
    .padding(.horizontal, 14)
    .frame(maxWidth: .infinity, alignment: .leading)
    .foregroundStyle(.primary)
    .background(
        RoundedRectangle(cornerRadius: 14, style: .continuous)
            .fill(Color.white.opacity(0.06))
    )
}

/// Owner 2026-12-04: one circle button cycles the typefaces, showing the face
/// in use, in the reader and on the title page alike.
private struct TVFaceCycle: View {
    @AppStorage(Pref.face) private var faceRaw = ""

    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }

    var body: some View {
        Button {
            let all = ReaderFont.allCases
            let index = all.firstIndex(of: face) ?? 0
            faceRaw = all[(index + 1) % all.count].rawValue
        } label: {
            Label("Font: \(face.label)", systemImage: "arrow.triangle.2.circlepath")
                .kjbFont(17)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityLabel("Typeface \(face.label). \(face.note)")
    }
}

/// Follows the synthesizer's character progress and lights the printed
/// line currently being spoken, rather than washing the entire verse.
@available(tvOS 18.0, *)
private struct TVLineWash: TextRenderer {
    let progress: Double
    let skip: Int

    func draw(layout: Text.Layout, in context: inout GraphicsContext) {
        let lines = Array(layout)
        let counts = lines.map { line in line.reduce(0) { $0 + $1.count } }
        let total = counts.reduce(0, +)
        let position = Double(skip) + progress * Double(max(0, total - skip))
        var before = 0
        var lit = false
        for (index, line) in lines.enumerated() {
            before += counts[index]
            if !lit, position < Double(before) || index == lines.count - 1 {
                lit = true
                context.fill(
                    Path(roundedRect: line.typographicBounds.rect.insetBy(dx: -5, dy: -2), cornerRadius: 5),
                    with: .color(Color.accentColor.opacity(0.35))
                )
            }
            context.draw(line)
        }
    }
}

private struct TVSpokenVerse: View {
    let text: Text
    let skip: Int
    @ObservedObject var meter: SpeechMeter

    var body: some View {
        if #available(tvOS 18.0, *) {
            text.textRenderer(TVLineWash(progress: meter.value, skip: skip))
        } else {
            text.background(Color.accentColor.opacity(0.30))
        }
    }
}

private struct TVReader: View {
    @Environment(\.readerScale) private var readerScale
    @EnvironmentObject private var store: BibleStore
    @EnvironmentObject private var speech: SpeechController
    @Environment(\.dismiss) private var dismiss
    @State var place: Place
    /// Owner 2026-12-04: set when a title page reads on into this chapter.
    var autoPlay = false
    /// Owner 2026-12-04: called once the hand-over has played, so the chapter
    /// opened after it stays silent.
    var onAutoPlayDone: () -> Void = {}
    /// Owner 2026-12-04: the hand-over plays once per chapter, never again when
    /// the reader reappears after a pause or a stop.
    @State private var autoPlayUsed = false
    /// Manual navigation cancels a delayed first-arrival auto-play.
    @State private var autoPlayCancelled = false
    /// Owner 2026-12-04: true when a title page has just been read aloud, so
    /// the chapter does not read it a second time.
    var skipTestamentPage = false
    /// Only the selected result owns the search mark. The query, chapter,
    /// verse and result kind arrive together as one navigation value.
    var searchTarget: SearchReaderTarget? = nil
    private var highlightVerse: Int? { searchTarget?.place.verse }
    /// Owner 2026-12-04: how Main Menu leaves, when the reader was opened on top
    /// of the search results rather than straight from the home.
    var onMainMenu: (() -> Void)? = nil
    var onSearchResults: (() -> Void)? = nil
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var enteredAnotherChapter = false
    /// Owner 2026-12-04: the New Testament title page, shown over the chapter
    /// after Malachi 4 so the hand-over never passes through the main menu.
    @State private var testamentPage = false
    @State private var testamentPageKey = "new"
    @State private var testamentPageAutoPlay = false
    /// Direction of the next page movement: forward enters from the right,
    /// backward enters from the left, like turning through a book.
    @State private var transitionEdge: Edge = .trailing

    private var pageTransition: AnyTransition {
        reduceMotion ? .identity : .opacity
    }
    /// Owner 2026-12-04: true while the reader is landing on a chapter that will
    /// start speaking by itself, so verse 1 never flashes as selected.
    @State private var arrivingWash = false
    /// Owner 2026-12-04: the title page asked for the chapter to be read, so it
    /// starts speaking once the page has gone.
    @State private var resumeAfterPage = false
    @AppStorage("tvSpeechSpeed") private var speed = 2
    /// Owner 2026-12-04: reading can carry on into the next chapter or stop at
    /// the end of this one.
    @AppStorage(Pref.continueOn) private var continueReading = true
    @AppStorage(Pref.fontStep) private var fontStep = 0
    // Owner 2026-12-04: the chosen typeface, the accessibility faces included.
    @AppStorage(Pref.face) private var faceRaw = ""
    @FocusState private var focusedVerse: Int?
    @FocusState private var psalmReadingFocused: Bool
    @State private var psalmSelectedVerse: Int?
    // The Listen controls get a stable default focus whenever a chapter opens.
    @FocusState private var focusedControl: String?
    @Namespace private var playerFocusScope
    @State private var playerLandingRequest = 0
    @Environment(\.resetFocus) private var resetPlayerFocus
    @State private var automaticFocusLanding: Place?
    private var readingCanFocus: Bool {
        automaticFocusLanding == nil && !speech.playing && (!speech.active || speech.paused)
    }
    /// Owner 2026-12-04: the page is laid out before it is shown, so opening a
    /// chapter never rearranges in front of the reader.
    @State private var laidOut = false
    @State private var readerVisit = 0
    @State private var readyChapter: String?
    @State private var pendingChapterAnnouncement: Bool?
    @State private var chapterTransitioning = false

    private func turnChapter(to next: Place, announceBook: Bool? = nil) {
        guard !chapterTransitioning else { return }
        chapterTransitioning = true
        pendingChapterAnnouncement = announceBook
        let outgoing = place
        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.22)) {
            readyChapter = nil
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + (reduceMotion ? 0 : 0.22)) {
            guard place == outgoing, chapterTransitioning else { return }
            var transaction = Transaction(animation: nil)
            transaction.disablesAnimations = true
            withTransaction(transaction) { place = next }
        }
    }
    private var chapterIdentity: String { "\(place.abbr)-\(place.chapter)-\(readerVisit)" }
    /// Owner 2026-12-04: the superscription, the colophon and the closing
    /// marker take focus as well, and light up like a verse when they do.
    @FocusState private var focusedBlock: String?

    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }

    private var verses: [Verse] { store.verses(place.abbr, chapter: place.chapter) }
    private var isPsalm119: Bool { place.abbr == "PSA" && place.chapter == 119 }
    private var stanzaStarts: [Int] { verses.filter { $0.h != nil }.map(\.n) }
    // ALEPH belongs to the strip from the first frame; it is never a
    // printed row that must scroll away. Later names remain inline previews.
    private var permanentlyDockedStart: Int? { isPsalm119 ? stanzaStarts.first : nil }
    private var speakingDockedHeading: Bool {
        guard namingNow, let first = permanentlyDockedStart else { return false }
        return speech.spoken == .heading(first)
    }
    private var chapterTopID: String {
        if let first = permanentlyDockedStart { return "verse-body-\(first)" }
        return "top"
    }
    private var manualPsalmGroup: Range<Int>? {
        guard isPsalm119, !speech.playing, let start = manualStanzaStart else { return nil }
        return TVStanzaViewport.groupRange(starts: stanzaStarts, verse: start,
                                            lastVerse: verses.last?.n ?? 176)
    }

    private enum ChapterRow: Identifiable {
        case heading(Verse)
        case verse(Verse)

        var id: AnyHashable {
            switch self {
            case .heading(let verse): return AnyHashable("stanza-heading-\(verse.n)")
            case .verse(let verse): return AnyHashable("verse-row-\(verse.n)")
            }
        }
    }

    private var chapterRows: [ChapterRow] {
        if let group = manualPsalmGroup {
            // Start at the pinned stanza, but keep later stanzas and their
            // printed names visible below it when they fit. Moving backwards
            // rebuilds the suffix from the newly selected earlier stanza.
            return verses.filter {
                TVStanzaViewport.manualRowVisible(start: group.lowerBound, verse: $0.n, heading: false)
            }.flatMap { verse -> [ChapterRow] in
                if verse.h != nil, TVStanzaViewport.manualRowVisible(
                    start: group.lowerBound, verse: verse.n, heading: true
                ) {
                    return [.heading(verse), .verse(verse)]
                }
                return [.verse(verse)]
            }
        }
        return verses.flatMap { verse -> [ChapterRow] in
            if verse.h != nil, TVStanzaViewport.inlineHeadingVisible(verse: verse.n,
                                                permanentlyDocked: permanentlyDockedStart) {
                return [.heading(verse), .verse(verse)]
            }
            return [.verse(verse)]
        }
    }

    /// While manually reading, the selected verse owns the strip. The
    /// viewport can lag behind focus during the native scroll transition.
    private var currentStanza: String? {
        if jumpingPsalmTop { return frozenJumpStanza }
        guard let start = TVStanzaViewport.displayStart(
            playing: speech.playing, naming: namingNow,
            manual: manualStanzaStart, viewport: pinnedStanzaStart,
            initial: initialPsalmViewport ? permanentlyDockedStart : nil,
            spokenDocked: speakingDockedHeading ? permanentlyDockedStart : nil
        ) else { return nil }
        return verses.first { $0.n == start }?.h
    }

    /// One stanza line's height, so the head does not change as stanzas change.
    private var stanzaLine: CGFloat { (textSize * 0.85) * 1.4 }

    /// Let the final stanza reach the same top anchor as earlier stanzas,
    /// even when a small font fits all of its verses within one viewport.
    private var stanzaEndPadding: CGFloat {
        if manualPsalmGroup != nil { return max(30, pageHeight) }
        guard let finalStanza = verses.last(where: { $0.h != nil }),
              let first = rows[finalStanza.n],
              let last = verses.last.flatMap({ rows[$0.n] }),
              pageHeight > 0 else { return 30 }
        return max(30, pageHeight - (last.maxY - first.minY))
    }

    @State private var rows: [Int: CGRect] = [:]
    @State private var pageHeight: CGFloat = 0
    @State private var pinnedStanzaStart: Int?
    @State private var initialPsalmViewport = true
    @State private var manualStanzaStart: Int?
    @State private var manualNavigationGeneration = 0
    @State private var jumpingPsalmTop = false
    @State private var frozenJumpStanza: String?
    @State private var jumpScrollSettled = false

    private var namingNow: Bool {
        speech.playing && speech.onHeading
    }

    /// One preference snapshot contains both verse and printed heading frames.
    /// Negative keys represent headings; ordinary verses use positive keys.
    private func updateReadingPosition(from frames: [Int: CGRect]) {
        rows = frames.filter { $0.key > 0 }
        if jumpingPsalmTop {
            finishPsalmTopIfAnchored()
            return
        }
        let coordinates = frames.mapValues { rect in
            TVStanzaViewport.Frame(top: Double(rect.minY), bottom: Double(rect.maxY))
        }
        let next = TVStanzaViewport.pinnedStart(
            starts: verses.filter { $0.h != nil }.map(\.n),
            frames: coordinates, pageHeight: Double(pageHeight), previous: pinnedStanzaStart,
            permanentlyDocked: permanentlyDockedStart
        )
        if pinnedStanzaStart != next { pinnedStanzaStart = next }
        if isPsalm119, !rows.isEmpty { initialPsalmViewport = false }
    }

    /// Ignore intermediate stanza frames while Jump to Top is in flight.
    /// Reveal ALEPH only after the scroll has settled at verse 1.
    private func finishPsalmTopIfAnchored() {
        guard jumpingPsalmTop, jumpScrollSettled,
              let first = permanentlyDockedStart,
              let frame = rows[first], frame.minY >= -2, frame.minY < max(2, pageHeight),
              frame.maxY > 0 else { return }
        var transaction = Transaction(animation: nil)
        transaction.disablesAnimations = true
        withTransaction(transaction) {
            pinnedStanzaStart = first
            initialPsalmViewport = true
            jumpingPsalmTop = false
            frozenJumpStanza = nil
            jumpScrollSettled = false
        }
    }

    var body: some View {
        // Owner 2026-12-04: the controls sit in a column beside the chapter, so
        // the remote presses left to reach them and right to return to the words,
        // instead of scrolling a whole chapter back to the top.
        // Owner 2026-12-04: the words run closer to both edges of the screen,
        // with the control column narrowed and the gap between them tightened.
        // Owner 2026-12-04: after Malachi 4 the New Testament title page takes
        // the whole screen in place of the chapter, so the verses never show
        // through it, and the chapter it hands over to is read once the page is
        // off the screen.
        ZStack {
            if testamentPage {
                TVTestamentPageView(key: testamentPageKey, autoPlay: testamentPageAutoPlay) { next, play in
                    transitionEdge = .trailing
                    readyChapter = nil
                    withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.6)) {
                        place = next
                        resumeAfterPage = play
                        testamentPageAutoPlay = false
                        testamentPage = false
                    }
                }
                .transition(pageTransition)
            } else {
                HStack(alignment: .top, spacing: 18) {
                    controlColumn
                        // Keep the player/navigation column in front of the
                        // moving chapter. Preserve the player's existing
                        // appearance and colours.
                        .zIndex(2)
                        .focusScope(playerFocusScope)
                        .focusSection()
                        .transaction { transaction in
                            if automaticFocusLanding != nil {
                                transaction.animation = nil
                                transaction.disablesAnimations = true
                            }
                        }
                    ZStack {
                        chapter
                            .id(chapterIdentity)
                            .opacity(readyChapter == chapterIdentity ? 1 : 0)
                            .allowsHitTesting(readyChapter == chapterIdentity)
                            .animation(reduceMotion ? nil : .easeInOut(duration: 0.32), value: readyChapter)
                        if readyChapter != chapterIdentity && !chapterTransitioning {
                            Text("Loading").kjbFont(30)
                                .frame(maxWidth: .infinity, maxHeight: .infinity)
                        }
                    }
                    .clipped()
                    .zIndex(1)
                    .focusSection()
                }
                // Clip the moving reader to the television reader's bounds.
                .clipped()
                .transition(pageTransition)
            }
        }
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.6), value: testamentPage)
        .navigationTitle("")
        // Owner 2026-12-04: left and right are left to the focus engine, which
        // moves between the controls and the words by position. Catching them
        // here pulled the page back to verse 1 whenever a button held the
        // focus, because no verse was lit while the controls had it.
        // Owner 2026-12-04: the page's own stop runs as it leaves, so the
        // chapter waits for it to go before it starts speaking; otherwise the
        // stop cut Matthew off a moment after it began.
        .onChange(of: speech.playing) { playing in
            guard playing, !testamentPage else { return }
            // Starting narration from the reading area returns to Play, but
            // changing speed or navigating the controls must not steal focus.
            if focusedControl == nil || focusedControl == "listen-play" {
                requestPlayerLanding()
            }
        }
        .onChange(of: testamentPage) { showing in
            guard !showing else { return }
            requestPlayerLanding()
            guard resumeAfterPage else { return }
            resumeAfterPage = false
            // Owner 2026-12-05: only if nothing is already speaking. A chapter
            // opened from a title page can be started by both hand-overs, and a
            // second start stops the first and says the chapter again.
            let landing = place
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) {
                guard place == landing, !testamentPage else { return }
                if !speech.active { listen(from: nil) }
            }
        }
        .onAppear {
            // The Listen Play control is the default landing point. Do not
            // also focus verse 1: competing focus assignments caused long
            // chapters such as Psalm 119 to steal the remote from Play.
            if !testamentPage { requestPlayerLanding() }
            // Owner 2026-12-04: coming from a title page with Continue on, the
            // chapter speaks by itself rather than waiting for Play. Only once:
            // the hand-over is used up, so a paused chapter, or one opened after
            // it, stays silent until Play is pressed.
            if autoPlay, !autoPlayUsed {
                autoPlayUsed = true
                autoPlayCancelled = false
                arrivingWash = true
                onAutoPlayDone()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
                    // Owner 2026-12-05: never start a second time over a chapter
                    // that is already being read.
                    if !autoPlayCancelled && !speech.active { listen(from: nil) }
                    arrivingWash = false
                }
            }
        }
        .onChange(of: place) { _ in
            // The first Psalm 119 heading is docked before geometry arrives.
            jumpingPsalmTop = false
            frozenJumpStanza = nil
            jumpScrollSettled = false
            enteredAnotherChapter = true
            focusedVerse = nil
            focusedBlock = nil
            pinnedStanzaStart = nil
            initialPsalmViewport = true
            manualStanzaStart = nil
            psalmSelectedVerse = nil
            psalmReadingFocused = false
            manualNavigationGeneration &+= 1
            rows.removeAll()
            if !testamentPage { requestPlayerLanding() }
            if automaticFocusLanding != place { automaticFocusLanding = nil }
        }
        .onAppear {
            laidOut = false
            DispatchQueue.main.async { laidOut = true }
            // Owner 2026-12-04: focus is taken again once the page is shown, so
            // the first press is never swallowed while the page is being laid out.
            // Search scrolling is independent of remote focus.
        }
        .opacity(laidOut ? 1 : 0)
        .onChange(of: laidOut) { ready in
            guard ready, !testamentPage else { return }
            requestPlayerLanding()
        }
        .onChange(of: readyChapter) { _, ready in
            guard !testamentPage, ready == chapterIdentity else { return }
            // The actual incoming reading surface is mounted now, including
            // automatic chapter advance. Do not let it restore verse focus.
            if automaticFocusLanding != nil || focusedControl == nil || focusedControl == "listen-play" {
                requestPlayerLanding()
            }
            automaticFocusLanding = nil
        }
        // Owner 2026-12-04: leaving the chapter, by Main Menu or otherwise,
        // stops the voice that belonged to it.
         .onDisappear {
             automaticFocusLanding = nil
             readyChapter = nil
             chapterTransitioning = false
             pendingChapterAnnouncement = nil
             readerVisit &+= 1
             speech.stop()
         }
    }

    /// Every new reader destination (manual or automatic) owns one player
    /// landing. The column reveals Play before the focus engine selects it.
    private func requestPlayerLanding() {
        focusedVerse = nil
        focusedBlock = nil
        psalmReadingFocused = false
        focusedControl = "listen-play"
        playerLandingRequest &+= 1
    }

    private var chapter: some View {
        // Owner 2026-12-04: the book, the chapter and the superscription are
        // docked at the head of the column, so they stay in view while the
        // verses scroll underneath them.
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 6) {
                header
                // Owner 2026-12-04: the Hebrew name that opens the section being
                // read is docked with the book, the chapter and the subscript, so
                // the stanza is named without taking a line from the verses.
                // Owner 2026-12-04: the stanza line is one line of one fixed
                // height, so Psalm 119's twenty-two stanzas never rearrange the
                // head as they change, and a chapter without a heading keeps no
                // empty gap where the line would be.
                // ALEPH is docked immediately, including while its name is spoken.
                if verses.contains(where: { $0.h != nil }) {
                    ZStack {
                        if let stanza = currentStanza {
                            Text(AttributedString.verse(stanza.uppercased(), size: textSize * 0.85, face: face))
                                .lineLimit(1)
                                .minimumScaleFactor(0.7)
                                .multilineTextAlignment(.center)
                                .frame(maxWidth: .infinity)
                                .padding(.horizontal, 8)
                                .modifier(SpeakingGlow(on: speakingDockedHeading))
                        }
                    }
                    // The strip never changes height during stanza speech.
                    .frame(height: stanzaLine + 12)
                }
                if let sub = store.front.subscriptText(place.abbr, place.chapter) {
                    Text(searchMarked(AttributedString.frontMatter(sub, size: textSize * 0.85, face: face),
                                      kind: .superscription))
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity)
                        .padding(.horizontal, 8)
                        .modifier(SpeakingGlow(on: speech.spoken == .front))
                }
            }
            .padding(.bottom, 4)
            Rectangle()
                .fill(Color.white.opacity(0.14))
                .frame(height: 1)

        ScrollViewReader { proxy in
            psalmRemoteNavigation(proxy) {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if manualPsalmGroup == nil, permanentlyDockedStart == nil {
                        Color.clear.frame(height: 1).id("top")
                    }

                    // Each printed stanza heading is its own scroll item.
                    // Nested heading/verse rows can make ScrollViewReader
                    // anchor their combined frame instead of the verse body.
                    ForEach(chapterRows) { row in
                        switch row {
                        case .heading(let verse):
                            stanzaHeadingRow(verse)
                                .id("stanza-heading-\(verse.n)")
                        case .verse(let verse):
                            verseRow(verse)
                        }
                    }

                    if let colophon = store.front.colophonText(place.abbr, place.chapter) {
                        Text(searchMarked(AttributedString.frontMatter(colophon, size: textSize, face: face),
                                          kind: .colophon))
                            .multilineTextAlignment(.center)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 6)
                            .padding(.horizontal, 8)
                            .background(
                                RoundedRectangle(cornerRadius: 8)
                                    .fill(focusedBlock == "end" ? Color.white.opacity(0.12) : Color.clear)
                            )
                            .focusable(readingCanFocus)
                            .focused($focusedBlock, equals: "end")
                            .modifier(SpeakingGlow(on: speech.spoken == .endLine(0)))
                            // Owner 2026-12-05: the page can find the closing
                            // words by this name and follow them down.
                            .id("colophon")
                    }
                    if let end = store.front.endMarker(place.abbr, place.chapter) {
                        Text(end)
                            .kjbFont(22, bold: true)
                            .multilineTextAlignment(.center)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 6)
                            .padding(.horizontal, 8)
                            .background(
                                RoundedRectangle(cornerRadius: 8)
                                    .fill(focusedBlock == "marker" ? Color.white.opacity(0.12) : Color.clear)
                            )
                            .focusable(readingCanFocus)
                            .focused($focusedBlock, equals: "marker")
                            .modifier(SpeakingGlow(on: speech.spoken == .end))
                            // Owner 2026-12-05: the page can find the closing
                            // words by this name and follow them down.
                            .id("marker")
                    }
                }
                .padding(.top, manualPsalmGroup != nil || permanentlyDockedStart != nil ? 0 : (store.front.subscriptText(place.abbr, place.chapter) == nil ? 8 : 30))
                .padding(.bottom, stanzaEndPadding)
                .padding(.trailing, 40)
            }
            // Owner 2026-12-05: the scroll bar stays on screen in every list and page,
            // so the room can always see how much is left to scroll.
            // Reset the scroll surface at every manual stanza boundary.
            .id(manualPsalmGroup?.lowerBound ?? 0)
            .scrollDisabled(isPsalm119 && readingCanFocus)
            .scrollIndicators(.visible)
            // Owner 2026-12-04: a verse opened from search is brought into
            // view at once, so the reader lands on it rather than the top.
            .onReceive(NotificationCenter.default.publisher(for: .tvReaderJumpToTop)) { _ in
                focusedVerse = nil
                focusedBlock = nil
                manualNavigationGeneration &+= 1
                if permanentlyDockedStart != nil {
                    let generation = manualNavigationGeneration
                    let landing = place
                    let previous = currentStanza
                    var transaction = Transaction(animation: nil)
                    transaction.disablesAnimations = true
                    withTransaction(transaction) {
                        frozenJumpStanza = previous
                        jumpingPsalmTop = true
                        jumpScrollSettled = false
                        psalmSelectedVerse = nil
                        psalmReadingFocused = false
                        // Mount the full chapter before targeting its first row.
                        if manualStanzaStart != nil { rows.removeAll() }
                        manualStanzaStart = nil
                    }
                    DispatchQueue.main.async {
                        guard place == landing, jumpingPsalmTop,
                              manualNavigationGeneration == generation else { return }
                        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.25),
                                      completionCriteria: .removed) {
                            proxy.scrollTo(chapterTopID, anchor: .top)
                        } completion: {
                            guard place == landing, jumpingPsalmTop,
                                  manualNavigationGeneration == generation else { return }
                            jumpScrollSettled = true
                            finishPsalmTopIfAnchored()
                        }
                    }
                } else {
                    pinnedStanzaStart = nil
                    initialPsalmViewport = true
                    manualStanzaStart = nil
                    psalmSelectedVerse = nil
                    psalmReadingFocused = false
                    withAnimation(.easeInOut(duration: 0.25)) {
                        proxy.scrollTo(chapterTopID, anchor: .top)
                    }
                }
            }
            // A book/chapter change resets only the reading viewport. The
            // player and navigation column remain mounted and keep their focus.
            .onChange(of: place) { _ in
                focusedVerse = nil
                focusedBlock = nil
                var transaction = Transaction()
                transaction.disablesAnimations = true
                withTransaction(transaction) {
                    proxy.scrollTo(chapterTopID, anchor: .top)
                }
            }
            .onAppear {
                let identity = chapterIdentity
                DispatchQueue.main.async {
                    guard chapterIdentity == identity else { return }
                    var transaction = Transaction(animation: nil)
                    transaction.disablesAnimations = true
                    withTransaction(transaction) {
                        if !enteredAnotherChapter, searchTarget?.kind == .colophon {
                            proxy.scrollTo("colophon", anchor: .center)
                        } else if !enteredAnotherChapter, let chosen = highlightVerse {
                            proxy.scrollTo("verse-body-\(chosen)", anchor: .center)
                        } else {
                            proxy.scrollTo(chapterTopID, anchor: .top)
                        }
                    }
                    DispatchQueue.main.async {
                        guard chapterIdentity == identity else { return }
                        readyChapter = identity
                        chapterTransitioning = false
                        if let announce = pendingChapterAnnouncement {
                            pendingChapterAnnouncement = nil
                            DispatchQueue.main.async {
                                guard readyChapter == identity, chapterIdentity == identity, !testamentPage, !speech.active else { return }
                                listen(from: nil, announceBook: announce)
                            }
                        }
                    }
                }
            }
            .onChange(of: speech.playing) { playing in
                guard playing else { return }
                jumpingPsalmTop = false
                frozenJumpStanza = nil
                jumpScrollSettled = false
                manualStanzaStart = nil
                psalmSelectedVerse = nil
                psalmReadingFocused = false
                manualNavigationGeneration &+= 1
                guard let verse = speech.current else { return }
                switch speech.spoken {
                case .heading, .verse: break
                default: return
                }
                let landing = place
                DispatchQueue.main.async {
                    guard place == landing, speech.playing, speech.current == verse else { return }
                    if case .heading(let number) = speech.spoken {
                        scrollSpokenStanzaHeading(number, proxy)
                    } else if verses.first(where: { $0.n == verse })?.h != nil {
                        scrollStanzaVerse(verse, proxy)
                    } else {
                        var transaction = Transaction()
                        transaction.disablesAnimations = true
                        withTransaction(transaction) { proxy.scrollTo("verse-body-\(verse)", anchor: .top) }
                    }
                }
            }
            // The speech controller uses the same verse number for a
            // stanza's spoken name and its opening verse. The current-verse
            // observer therefore does not fire a second time when the words
            // begin. Follow the spoken-part transition explicitly so the
            // opening verse, not the previous stanza, lands at the top.
            .onChange(of: speech.spoken) { spoken in
                guard speech.active, !speech.paused else { return }
                let verse: Int
                switch spoken {
                case .heading(let number), .verse(let number): verse = number
                default: return
                }
                guard verses.first(where: { $0.n == verse })?.h != nil else { return }
                // ALEPH stays docked; later spoken headings retain their inline transition.
                if case .heading(let number) = spoken {
                    scrollSpokenStanzaHeading(number, proxy)
                } else {
                    scrollStanzaVerse(verse, proxy)
                }
            }
            .onChange(of: speech.current) { verse in
                guard speech.active, !speech.paused, let verse = verse else { return }
                // The spoken-part observer owns all stanza transitions.
                if verses.first(where: { $0.n == verse })?.h != nil { return }
                // Leave room for one more line so the next cue never starts
                // clipped at the bottom. Let the scroll view clamp at chapter end.
                if let frame = rows[verse], pageHeight > 0,
                   frame.minY >= -1, frame.maxY <= pageHeight - textSize * 1.25 { return }
                var transaction = Transaction()
                transaction.disablesAnimations = true
                withTransaction(transaction) { proxy.scrollTo("verse-body-\(verse)", anchor: .top) }
            }
            // Owner 2026-12-05: verses are not scrolled through at all. A verse
            // is read as a whole where it sits; the page moves only to bring a
            // verse into view, and lands on its first line when the verse is
            // taller than the screen so its beginning is never lost above it.
            // Owner 2026-12-05: the colophon and the closing marker are followed
            // too, so a colophon taller than the screen is read to its end with
            // the words still in view.
            .onReceive(speech.meter.$value) { value in
                guard speech.active, !speech.paused, speech.spoken == .endLine(0) else { return }
                withAnimation(.linear(duration: 0.3)) {
                    proxy.scrollTo("colophon", anchor: UnitPoint(x: 0.5, y: min(0.9, max(0.1, value))))
                }
            }
            // Owner 2026-12-05: the page measures itself and keeps where each
            // verse sits, which is what lets it leave a verse already in view.
            .coordinateSpace(name: "page")
            .onPreferenceChange(TVReaderRows.self) { frames in
                updateReadingPosition(from: frames)
            }
            .background(
                GeometryReader { g in
                    Color.clear
                        .onAppear { pageHeight = g.size.height }
                        .onChange(of: g.size.height) { pageHeight = $0 }
                }
            )
            // Owner 2026-12-04: a new chapter starts at the top, whether it was
            // chosen by hand or reached by reading on.
            // The superscription and the closing markers are lit while spoken.
            .onChange(of: speech.spoken) { spoken in
                guard speech.active, !speech.paused else { return }
                switch spoken {
                case .endLine: proxy.scrollTo("colophon", anchor: .center)
                case .end: proxy.scrollTo("marker", anchor: .center)
                case .announcement: withAnimation(.easeInOut(duration: 0.2)) { proxy.scrollTo(chapterTopID, anchor: .top) }
                default: break
                }
            }
            }
        }
        }
    }

    /// Owner 2026-12-04: the remote's left column is three separate panels, so
    /// going back to the menu is never mixed in with the player's controls.
    private var controlColumn: some View {
        ScrollViewReader { proxy in
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                playerPanel("Navigate") {
                    Button {
                        speech.stop()
                        // Owner 2026-12-04: Main Menu always goes to the main
                        // menu itself, even when the reader sits on top of the
                        // search results. Back to Search is the way to those.
                        if let onMainMenu { onMainMenu() } else { dismiss() }
                    } label: {
                        Label("Main Menu", systemImage: "chevron.left")
                            .kjbFont(19)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .focused($focusedControl, equals: "navigate-main")
                    if let onSearchResults {
                        Button {
                            speech.stop()
                            onSearchResults()
                        } label: {
                            Label("Back to Search", systemImage: "magnifyingglass")
                                .kjbFont(19)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .focused($focusedControl, equals: "navigate-search")
                    }
                    Button {
                        NotificationCenter.default.post(name: .tvReaderJumpToTop, object: nil)
                    } label: {
                        Label("Jump to Top", systemImage: "arrow.up.to.line")
                            .kjbFont(19)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .disabled(speech.active)
                    .opacity(speech.active ? 0.35 : 1)
                    .focused($focusedControl, equals: "navigate-top")
                    if (place.abbr == "GEN" || place.abbr == "MAT"), place.chapter == 1 {
                        Button {
                            autoPlayCancelled = true
                            autoPlayUsed = true
                            speech.stop()
                            testamentPageKey = place.abbr == "GEN" ? "old" : "new"
                            testamentPageAutoPlay = false
                            resumeAfterPage = false
                            transitionEdge = .leading
                            withAnimation(.easeInOut(duration: 0.6)) {
                                testamentPage = true
                            }
                        } label: {
                            Label("Title Page", systemImage: "book.closed")
                                .kjbFont(19)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .focused($focusedControl, equals: "navigate-title")
                    }
                    if let previous = store.neighbour(of: place, step: -1) {
                        Button {
                            autoPlayCancelled = true
                            autoPlayUsed = true
                            speech.stop()
                            // Owner 2026-12-05: back from Matthew 1 returns to the
                            // New Testament title page, the page Malachi 4 leads to,
                            // so going forward and going back pass the same page.
                            if place.abbr == "MAT", place.chapter == 1 {
                                testamentPageKey = "new"
                                testamentPageAutoPlay = false
                                resumeAfterPage = false
                                transitionEdge = .leading
                                withAnimation(.easeInOut(duration: 0.35)) {
                                    testamentPage = true
                                }
                                return
                            }
                            transitionEdge = .leading
                            turnChapter(to: previous)
                        } label: {
                            Label(store.reference(previous.abbr, previous.chapter),
                                  systemImage: "chevron.left")
                                .kjbFont(19)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .focused($focusedControl, equals: "navigate-previous")
                    }
                    if let next = store.neighbour(of: place, step: 1) {
                        Button {
                            autoPlayCancelled = true
                            autoPlayUsed = true
                            speech.stop()
                            transitionEdge = .trailing
                            turnChapter(to: next)
                        } label: {
                            Label(store.reference(next.abbr, next.chapter),
                                  systemImage: "chevron.right")
                                .kjbFont(19)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .focused($focusedControl, equals: "navigate-next")
                    }
                }

                playerPanel("Listen") {
                    Button {
                        let startVerse = isPsalm119 ? psalmSelectedVerse : focusedVerse
                        psalmReadingFocused = false
                        focusedVerse = nil
                        focusedBlock = nil
                        focusedControl = "listen-play"
                        if speech.active { speech.toggle() } else { listen(from: startVerse) }
                    } label: {
                        Label(speech.playing ? "Pause" : "Play",
                              systemImage: speech.playing ? "pause.fill" : "play.fill")
                            .kjbFont(19)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                     .focused($focusedControl, equals: "listen-play")
                     .id("reader-play-control")
                    Button {
                        // Stop leaves the reading viewport unchanged.
                        speech.stop()
                    } label: {
                        Label("Stop", systemImage: "stop.fill")
                            .kjbFont(19)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .focused($focusedControl, equals: "listen-stop")
                    .disabled(!speech.active)
                    .foregroundStyle(speech.active ? Color.primary : Color.gray)
                    .opacity(speech.active ? 1 : 0.45)
                    Button {
                        continueReading.toggle()
                    } label: {
                        Label(continueReading ? "Continue: On" : "Continue: Off",
                              systemImage: continueReading ? "infinity" : "arrow.turn.down.right")
                            .kjbFont(17)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .focused($focusedControl, equals: "listen-continue")
                    HStack(spacing: 12) {
                        Button { changeSpeed(-1) } label: {
                            Image(systemName: "minus").tvSymbolFont(17)
                            .frame(maxWidth: .infinity)
                        }
                        .focused($focusedControl, equals: "listen-slower")
                        .disabled(speed <= 1)
                        Text(["Slow", "Normal", "Fast", "Faster"][min(4, max(1, speed)) - 1])
                            .kjbFont(17)
                        Button { changeSpeed(1) } label: {
                            Image(systemName: "plus").tvSymbolFont(17)
                            .frame(maxWidth: .infinity)
                        }
                        .focused($focusedControl, equals: "listen-faster")
                        .disabled(speed >= 4)
                        .saturation(speed >= 4 ? 0 : 1)
                        .opacity(speed >= 4 ? 0.45 : 1)
                    }
                }

                playerPanel("Text") {
                    HStack(spacing: 14) {
                        Button { changeFont(-1) } label: {
                            Image(systemName: "textformat.size.smaller")
                                .tvSymbolFont(17)
                            .frame(maxWidth: .infinity)
                        }
                        .focused($focusedControl, equals: "text-smaller")
                        .disabled(fontStep <= -2)
                        Text("App size \(min(9, max(1, fontStep + 3))) of 9")
                            .kjbFont(15, bold: true)
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                            .monospacedDigit()
                            .foregroundStyle(.primary)
                        Button { changeFont(1) } label: {
                            Image(systemName: "textformat.size.larger")
                                .tvSymbolFont(17)
                            .frame(maxWidth: .infinity)
                        }
                        .focused($focusedControl, equals: "text-larger")
                        .disabled(fontStep >= 6)
                        .saturation(fontStep >= 6 ? 0 : 1)
                        .opacity(fontStep >= 6 ? 0.45 : 1)
                    }
                    .frame(maxWidth: .infinity, alignment: .center)
                    // Owner 2026-12-04: the typeface, cycled with the remote, so
                    // the two accessibility faces are reachable while reading.
                    TVFaceCycle()
                    .focused($focusedControl, equals: "text-type")
                    .accessibilityLabel("Typeface \(face.label). \(face.note)")
                }

                Spacer(minLength: 0)
            }
            .padding(.bottom, 40)
        }
        // Owner 2026-12-05: the scroll bar stays on screen in every list and page,
        // so the room can always see how much is left to scroll.
        .scrollIndicators(.visible)
        // Owner 2026-12-04: the column sits closer to the edge and is wider, so
        // its labels are not cramped and the chapter keeps the room.
        // Owner 2026-12-04: a narrower column leaves the words more of the
        // width of the screen.
        .frame(width: 300 * ReaderType.controlScale(readerScale), alignment: .leading)
        .padding(.leading, 10)
        .padding(.top, 20)
        // Set the initial target on the whole controls focus section, not just
        // the button nested inside its scroll view. This keeps Psalm 119's first
        // verse from winning initial focus over Play.
         .defaultFocus($focusedControl, "listen-play")
         .task(id: playerLandingRequest) {
             let request = playerLandingRequest
             await Task.yield()
             guard !Task.isCancelled, !testamentPage, request == playerLandingRequest,
                   focusedControl == nil || focusedControl == "listen-play" else { return }
             var transaction = Transaction(animation: nil)
             transaction.disablesAnimations = true
             withTransaction(transaction) {
                 proxy.scrollTo("reader-play-control", anchor: .center)
                 resetPlayerFocus(in: playerFocusScope)
                 focusedControl = "listen-play"
             }
         }
        }
    }

    /// Owner 2026-12-04: the book name centred, the chapter under it, and no
    /// duplicated left-aligned reference above the words.
    private var header: some View {
        VStack(spacing: 4) {
            Text(store.book(place.abbr)?.fullName ?? place.abbr)
                .kjbFont(34, bold: true)
                .multilineTextAlignment(.center)
                .lineLimit(3)
                .minimumScaleFactor(0.45)
                .fixedSize(horizontal: false, vertical: true)
            Text("Chapter \(place.chapter)")
                .kjbFont(26)
                .foregroundStyle(.primary)
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 8)
        .padding(.bottom, 8)
        .id("top")
        .modifier(SpeakingGlow(on: speech.spoken == .announcement))
    }

    /// One focus surface owns the remote for Psalm 119. Verse rows do not
    /// initiate competing native focus scrolls; other chapters are unchanged.
    @ViewBuilder
    private func psalmRemoteNavigation<Content: View>(
        _ proxy: ScrollViewProxy, @ViewBuilder content: () -> Content
    ) -> some View {
        if isPsalm119 {
            // Keep the remote focus node alive even when the inner scroll
            // surface is replaced by the next stanza.
            ZStack { content() }
                .contentShape(Rectangle())
                .focusable(readingCanFocus)
                .focused($psalmReadingFocused)
                .focusEffectDisabled()
                .onChange(of: psalmReadingFocused) { _, focused in
                    guard focused, readingCanFocus, !jumpingPsalmTop else { return }
                    if psalmSelectedVerse == nil {
                        let visible = rows.filter { $0.value.maxY > 0 && $0.value.minY < pageHeight }
                        let firstVisible = visible.min(by: { $0.value.minY < $1.value.minY })?.key
                        let initial = speech.active ? (speech.current ?? firstVisible ?? 1)
                            : ((!enteredAnotherChapter ? highlightVerse : nil) ?? firstVisible ?? 1)
                        selectPsalmVerse(initial, proxy)
                    }
                }
                .onMoveCommand { direction in
                    guard psalmReadingFocused, readingCanFocus, !jumpingPsalmTop else { return }
                    switch direction {
                    case .left:
                        psalmReadingFocused = false
                        focusedControl = "listen-play"
                    case .up, .down:
                        let old = psalmSelectedVerse ?? 1
                        let next = TVStanzaViewport.manualStep(verse: old,
                            delta: direction == .down ? 1 : -1, lastVerse: verses.last?.n ?? 176)
                        if next != old { selectPsalmVerse(next, proxy) }
                    default: break
                    }
                }
        } else {
            content()
        }
    }

    private func selectPsalmVerse(_ verse: Int, _ proxy: ScrollViewProxy) {
        guard let group = TVStanzaViewport.groupRange(starts: stanzaStarts, verse: verse,
                                                      lastVerse: verses.last?.n ?? 176) else { return }
        let transition = TVStanzaViewport.manualTransition(previousStart: manualStanzaStart,
                                                           groupStart: group.lowerBound, verse: verse)
        manualNavigationGeneration &+= 1
        if transition != .withinGroup {
            // Replace the viewport and strip without inheriting focus's
            // animation. A backward boundary must not glide from the
            // earlier stanza's opener down to its selected last verse.
            var transaction = Transaction(animation: nil)
            transaction.disablesAnimations = true
            withTransaction(transaction) {
                psalmSelectedVerse = verse
                manualStanzaStart = group.lowerBound
                rows.removeAll()
            }
            guard case .replaceAndLand(let target) = transition else { return }
            let generation = manualNavigationGeneration
            let landing = place
            DispatchQueue.main.async {
                guard place == landing, readingCanFocus, psalmReadingFocused,
                      manualNavigationGeneration == generation, psalmSelectedVerse == target else { return }
                // The replacement scroll surface is mounted now. Position
                // it directly, without a second animated scroll.
                var landingTransaction = Transaction(animation: nil)
                landingTransaction.disablesAnimations = true
                withTransaction(landingTransaction) {
                    proxy.scrollTo("verse-body-\(target)", anchor: .top)
                }
            }
            return
        }
        psalmSelectedVerse = verse
        if let frame = rows[verse] {
            if frame.minY >= -1, frame.maxY <= pageHeight + 1 { return }
            scrollStanzaVerse(verse, proxy)
        } else {
            let generation = manualNavigationGeneration
            let landing = place
            DispatchQueue.main.async {
                guard place == landing, readingCanFocus, psalmReadingFocused,
                      manualNavigationGeneration == generation, psalmSelectedVerse == verse else { return }
                scrollStanzaVerse(verse, proxy)
            }
        }
    }

    /// All twenty-two stanza openers use the same transition. Anchor the
    /// verse body, not the ForEach row or its paragraph padding.
    private func scrollStanzaVerse(_ verse: Int, _ proxy: ScrollViewProxy) {
        if verse == permanentlyDockedStart {
            var transaction = Transaction(animation: nil)
            transaction.disablesAnimations = true
            withTransaction(transaction) { proxy.scrollTo("verse-body-\(verse)", anchor: .top) }
        } else {
            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.24)) {
                proxy.scrollTo("verse-body-\(verse)", anchor: .top)
            }
        }
    }

    private func scrollSpokenStanzaHeading(_ verse: Int, _ proxy: ScrollViewProxy) {
        if verse == permanentlyDockedStart {
            scrollStanzaVerse(verse, proxy)
        } else {
            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.24)) {
                proxy.scrollTo("stanza-heading-\(verse)", anchor: .top)
            }
        }
    }

    private func stanzaHeadingRow(_ verse: Verse) -> some View {
        Text(AttributedString.verse((verse.h ?? "").uppercased(), size: textSize * 0.85, face: face))
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity)
            .modifier(SpeakingGlow(on: namingNow && speech.spoken == .heading(verse.n)))
            // Keep the heading's measured row in place but avoid a second
            // printed copy while the manually selected stanza is in the strip.
            .opacity(!speech.playing && manualStanzaStart == verse.n ? 0 : 1)
            .accessibilityHidden(!speech.playing && manualStanzaStart == verse.n)
            .background(
                GeometryReader { g in
                    Color.clear.preference(key: TVReaderRows.self,
                                           value: [-verse.n: g.frame(in: .named("page"))])
                }
            )
    }

    private func verseRow(_ verse: Verse) -> some View {
        let speaking = speech.active && speech.current == verse.n && !speech.onHeading
        let searchSelected = !enteredAnotherChapter &&
            searchTarget?.selectsVerse(in: place, verse: verse.n) == true
        return VStack(alignment: .leading, spacing: 0) {
            // Only the verse body is focusable and owns the scroll target.
            VStack(alignment: .leading, spacing: 0) {
                if speaking {
                    let words = AttributedString.numberedVerseText(verse, size: textSize,
                                                                   numberSize: textSize * 0.66, face: face)
                    let skip = max(0, String(words.characters).count - verse.t.plainVerse.count)
                    TVSpokenVerse(text: verseText(verse), skip: skip, meter: speech.meter)
                } else {
                    verseText(verse)
                }
            }
            .padding(.vertical, 4)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                RoundedRectangle(cornerRadius: 8)
                    .fill(searchSelected ? Color.gray.opacity(0.28)
                          : ((speech.playing || arrivingWash) ? Color.clear
                             : ((isPsalm119 ? psalmReadingFocused && psalmSelectedVerse == verse.n : focusedVerse == verse.n)
                                 ? Color.white.opacity(0.12) : Color.clear)))
            )
            .focusable(readingCanFocus && !isPsalm119)
            .focused($focusedVerse, equals: verse.n)
            .id("verse-body-\(verse.n)")
            .background(
                GeometryReader { g in
                    Color.clear.preference(key: TVReaderRows.self,
                                           value: [verse.n: g.frame(in: .named("page"))])
                }
            )
        }
        // The paragraph gap is outside the focus and measured verse bounds.
        .padding(.top, verse.startsParagraph && manualPsalmGroup?.lowerBound != verse.n && permanentlyDockedStart != verse.n ? 20 : 0)
    }

    /// Owner 2026-12-04: the size the reader last chose is honoured here too,
    /// through the same multiplier the rest of the app uses.
    private var textSize: CGFloat { 30 * readerScale }

    private func verseText(_ verse: Verse) -> Text {
        var number = AttributedString("\(verse.n) ")
        number.font = face.font(textSize * 0.66, bold: true)
        number.foregroundColor = .primary
        let words = AttributedString.verse(verse.t, size: textSize, face: face)
        // Keep the reference number in its normal colour; only matching Bible
        // words in the exact selected result get a yellow background.
        return Text(number + searchMarked(words, kind: .verse, verse: verse.n))
    }

    private func searchMarked(_ text: AttributedString, kind: SearchHit.Kind, verse: Int? = nil) -> AttributedString {
        guard !enteredAnotherChapter,
              let term = searchTarget?.term(for: kind, in: place, verse: verse) else { return text }
        return text.marking(term)
    }

    private func changeSpeed(_ step: Int) {
        let next = min(4, max(1, speed + step))
        guard next != speed else { return }
        // Changing the stored speed after Stop must never restart narration.
        // Only rebuild the utterance when it was genuinely playing; when
        // paused or stopped, the new speed applies on the next manual Play.
        let wasPlaying = speech.playing
        let from = speech.current
        speed = next
        guard wasPlaying, speech.active else { return }
        speech.stop()
        listen(from: from)
    }

    private func changeFont(_ step: Int) {
        fontStep = min(6, max(-2, fontStep + step))
    }

    private func cycleFace() {
        let all = ReaderFont.allCases
        let index = all.firstIndex(of: face) ?? 0
        faceRaw = all[(index + 1) % all.count].rawValue
    }

    private func listen(from verse: Int?, announceBook: Bool = true) {
        // Owner 2026-12-04: the voice reads the book's own PCE title, and says
        // only the chapter when the reading carries on inside the same book.
        let name = store.book(place.abbr)?.fullName ?? place.abbr
        let announcement = announceBook ? "\(name). Chapter \(place.chapter)"
                                        : "Chapter \(place.chapter)"
        // Owner 2026-12-04: a title page is read from its own page, not again
        // at the head of Genesis 1 or Matthew 1. Only the superscript is read
        // before the verses here.
        let before = [store.front.subscriptText(place.abbr, place.chapter)].compactMap { $0 }
        let closing = store.front.colophonText(place.abbr, place.chapter)
        let after = [closing,
                     store.front.endMarker(place.abbr, place.chapter)].compactMap { $0 }
        speech.start(title: announcement,
                     verses: verses, from: verse, speed: speed,
                     before: before, after: after, colophonLineCount: closing == nil ? 0 : 1) {
            // Owner 2026-12-04: keep reading when a chapter ends, through the
            // book and on into the next one, instead of stopping.
            guard (UserDefaults.standard.object(forKey: Pref.continueOn) as? Bool ?? true) else { return }
            // Owner 2026-12-04: the end of Malachi goes to the New Testament
            // title page, which reads itself and then carries on into Matthew.
            if place.abbr == "MAL", place.chapter == 4 {
                // Owner 2026-12-04: the New Testament title page opens over the
                // chapter itself, so the main menu never flashes past.
                speech.stop()
                testamentPageKey = "new"
                testamentPageAutoPlay = true
                transitionEdge = .trailing
                withAnimation(.easeInOut(duration: 0.6)) {
                    testamentPage = true
                }
                return
            }
            guard let next = store.neighbour(of: place, step: 1) else { return }
            let sameBook = next.abbr == place.abbr
            automaticFocusLanding = next
            focusedVerse = nil
            focusedBlock = nil
            focusedControl = "listen-play"
            transitionEdge = .trailing
            turnChapter(to: next, announceBook: !sameBook)
        }
    }
}

/// Owner 2026-12-04: the About page, in Shawn's words, with the credits.
/// Lights a block of text while the voice is on it.
private struct TVMenuFocusStyle: ViewModifier {
    let isFocused: Bool

    func body(content: Content) -> some View {
        content
            .background(
                RoundedRectangle(cornerRadius: 12)
                    .fill(isFocused ? Color.white : Color.white.opacity(0.06))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 12)
                    .stroke(isFocused ? Color.white : Color.white.opacity(0.09), lineWidth: 1)
            )
            .foregroundStyle(isFocused ? Color.black : Color.primary)
    }
}

private struct SpeakingGlow: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View {
        content.background(
            RoundedRectangle(cornerRadius: 12)
                .fill(Color.accentColor.opacity(on ? 0.28 : 0.001))
                .padding(.vertical, -6)
                .padding(.horizontal, -12)
        )
    }
}

private struct TVAboutView: View {
    let close: () -> Void
    /// Owner 2026-12-04: the page holds focus on its first entry as it opens, so
    /// the first down press scrolls instead of being swallowed.
    @FocusState private var focused: String?

    /// Owner 2026-12-04: the version is the version, with no build number in
    /// brackets after it.
    private var version: String {
        Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0"
    }

    private let credits: [(String, String)] = [
        ("Bible text", "This app uses the King James Bible (Pure Cambridge Edition), the standard text of the preserved King James Bible. The text is taken directly from our authoritative PCE source document: all 66 books, 1,189 chapters and 31,102 verses, with italics and paragraph marks preserved exactly as printed."),
        ("Verification", "Verified word-for-word, verse-by-verse, against an independent Pure Cambridge Edition reference text."),
        ("Printing", "Italics shown as they appear in print, paragraph marks (pilcrows) preserved, and small-caps LORD and GOD kept intact."),
        ("Everywhere", "The same verified text is used in the reader, search, daily verses, exports, the browser extension and the Apple apps."),
        ("Website", "kingjamesbiblereader.com"),
        ("Licensing", "The King James Bible is in the public domain, and so is the Pure Cambridge Edition text used here. It is reproduced unaltered and may be quoted freely. The name Pure Cambridge Edition is used descriptively, to identify the text edition this app reproduces, and no claim is made to it. The app itself, its design and its code belong to King James Bible Reader."),
        ("UK licensing", "In the United Kingdom the King James Bible is Crown copyright, printed under Letters Patent with Cambridge University Press as the King's Printer. This app reproduces the Pure Cambridge Edition text, which is freely available, and copies no Cambridge printed edition."),
        ("Permissions", "This app asks for none. No microphone, camera, location, contacts or photo library access, no tracking, no advertising identifier, no analytics and no account. Nothing you read leaves the device."),
        ("Voice", "Reading aloud is powered by the built-in Apple TV system voice. No audio is recorded, stored or sent anywhere."),
        ("Offline", "The Bible text and these pages are built in, so reading and listening work with no connection at all."),
        ("Typefaces", "Serif, Sans, OpenDyslexic and Atkinson Hyperlegible. The two accessibility faces are built in and work offline, used under the SIL Open Font License."),
        ("Reading aloud", "Reading aloud uses the device's own voice, Apple's speech synthesis built into the device, not a recording. It is generally clear, but it is not always exact: some words, and especially the older names, may be said differently from how you would say them."),
        ("App User Policy", "The KJB Reader app for Apple TV is a separate native app, and this section applies to it. It does not collect, share or sell any personal information. No account is needed, and there is no advertising or tracking. The Bible text and fonts are included in the app, so you can read offline. Your preferences, such as font, text size, listening speed, last search and reading position, are stored on your Apple TV. Deleting the app removes them. Listen uses the speech voices provided by Apple TV. Web addresses shown in the app lead to websites with their own privacy practices. Apple handles download and App Store account information under its own privacy policy."),
        ("Trademarks", "Apple TV and tvOS are trademarks of Apple Inc. Apple, the Apple logo, App Store, iOS and macOS are trademarks of Apple Inc., registered in the U.S. and other countries. Used only to say what this app runs on; King James Bible Reader is not affiliated with or endorsed by Apple."),
    ]

    var body: some View {
        // Owner 2026-12-05: Main Menu sits above the page in its own space, so
        // pressing up always finds it and pressing down enters the page and
        // scrolls it, with no text passing under the button.
        VStack(alignment: .leading, spacing: 0) {
TVSidePageHeader(title: "About", icon: TVPage.about.icon, close: close)
ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                ForEach(credits, id: \.0) { item in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(item.0.uppercased())
                            .kjbFont(14, bold: true)
                        Text(item.1)
                            .kjbFont(16)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(12)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .modifier(TVMenuFocusStyle(isFocused: focused == "credit-\(item.0)"))
                    .focusable(true)
                    .focused($focused, equals: "credit-\(item.0)")
                    .focusEffectDisabled()
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text("MORE")
                        .kjbFont(14, bold: true)
                        .foregroundStyle(focused == "about-more" ? Color.black : Color.primary)
                    Text("The full app, with every feature, is at kingjamesbiblereader.com/download")
                        .kjbFont(16)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.vertical, 6)
                .padding(.horizontal, 12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .modifier(TVMenuFocusStyle(isFocused: focused == "about-more"))
                .focusable(true)
                .focused($focused, equals: "about-more")
                .focusEffectDisabled()

                // Owner 2026-12-04: where to send feedback and report an issue.
                VStack(alignment: .leading, spacing: 4) {
                    Text("CONTACT")
                        .kjbFont(14, bold: true)
                        .foregroundStyle(focused == "about-contact" ? Color.black : Color.primary)
                    Text("Feedback, corrections and issues: kingjamesbiblereader@outlook.sg")
                        .kjbFont(16)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.vertical, 6)
                .padding(.horizontal, 12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .modifier(TVMenuFocusStyle(isFocused: focused == "about-contact"))
                .focusable(true)
                .focused($focused, equals: "about-contact")
                .focusEffectDisabled()

                Text("Version \(version)")
                    .kjbFont(16)
                    .foregroundStyle(.primary)
                    .frame(maxWidth: .infinity, alignment: .center)
            }
            .padding(20)
        }
}
        .padding(.horizontal, 20)
        .padding(.top, 10)
        // Owner 2026-12-05: the scroll bar stays on screen in every list and page,
        // so the room can always see how much is left to scroll.
        .scrollIndicators(.visible)
        .navigationTitle("")
        // Owner 2026-12-04: the first entry takes focus on appearance and again a
        // beat later, so scrolling starts on the first press.
        .onAppear {
            guard let first = credits.first?.0 else { return }
            let target = "credit-\(first)"
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { focused = target }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { focused = target }
        }
    }
}

/// The same "How to be saved" text the phone and watch show.
private struct TVGospelView: View {
    @Environment(\.readerScale) private var readerScale
    @EnvironmentObject var store: BibleStore
    let close: () -> Void
    /// Owner 2026-12-04: the page holds focus on its first block as it opens, so
    /// the first down press moves the page instead of being swallowed.
    @FocusState private var focused: String?
    @AppStorage(Pref.fontStep) private var fontStep = 0
    @AppStorage(Pref.face) private var faceRaw = ""

    private var gospelFace: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }
    private var gospelSize: CGFloat { 22 * readerScale }

    /// Owner 2026-12-04: the two addresses the phone shows as links, listed here
    /// as a title and the address to type on another device.
    private let more: [(String, String)] = [
        ("The full gospel page", "kingjamesbiblereader.com/gospel"),
        ("The teaching playlists", "youtube.com/playlist?list=PLNGhZnJavRf3f2_NI79j5GigC6xK5_YYq"),
    ]

    var body: some View {
        // Owner 2026-12-05: Main Menu sits above the page in its own space, so
        // pressing up always finds it and pressing down enters the page and
        // scrolls it, with no text passing under the button.
        VStack(alignment: .leading, spacing: 0) {
TVSidePageHeader(title: "Gospel", icon: TVPage.gospel.icon, close: close)
ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                ForEach(Array(store.gospel.enumerated()), id: \.offset) { index, block in
                    if index > 0 { Divider() }
                    // Owner 2026-12-04: the supplied words in the quoted verses
                    // stay italic, as they are in the text.
                    Text(AttributedString.verse(block, size: gospelSize, face: gospelFace))
                        .multilineTextAlignment(index == 0 ? .center : .leading)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.vertical, 10)
                        .padding(.horizontal, 8)
                        .frame(maxWidth: .infinity,
                               alignment: index == 0 ? .center : .leading)
                        // Owner 2026-12-04: focus is what lets the remote scroll.
                        .background(RoundedRectangle(cornerRadius: 10).fill(focused == "block-\(index)" ? Color.white : Color.clear))
                        .foregroundStyle(focused == "block-\(index)" ? Color.black : Color.primary)
                        .focusable(true)
                        .focused($focused, equals: "block-\(index)")
                        .focusEffectDisabled()
                }

                Divider()
                    .padding(.vertical, 12)

                // Owner 2026-12-04: the television cannot open a browser, so the
                // rest of the gospel page and the playlists are given as text,
                // bulleted and spaced the way the Resources page lists them.
                VStack(alignment: .leading, spacing: 14) {
                    Text("MORE:")
                        .kjbFont(17, bold: true)
                        .tracking(1.5)
                        .padding(.top, 8)
                    ForEach(more, id: \.0) { item in
                        HStack(alignment: .top, spacing: 14) {
                            Text("\u{2022}")
                                .kjbFont(26, bold: true)
                            VStack(alignment: .leading, spacing: 4) {
                                Text(item.0)
                                    .kjbFont(18, bold: true)
                                Text(item.1)
                                    .kjbFont(16)
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(.vertical, 10)
                        .padding(.horizontal, 12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .foregroundStyle(focused == "more-\(item.0)" ? Color.black : Color.primary)
                        .background(RoundedRectangle(cornerRadius: 10).fill(focused == "more-\(item.0)" ? Color.white : Color.clear))
                        .focusable(true)
                        .focused($focused, equals: "more-\(item.0)")
                        .focusEffectDisabled()
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(24)
        }
}
        .padding(.horizontal, 24)
        .padding(.top, 12)
        // Owner 2026-12-05: the scroll bar stays on screen in every list and page,
        // so the room can always see how much is left to scroll.
        .scrollIndicators(.visible)
        .navigationTitle("")
        // Owner 2026-12-04: the first block takes focus on appearance and again a
        // beat later, so scrolling starts on the first press.
        .onAppear {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { focused = "block-0" }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { focused = "block-0" }
        }
    }
}

/// Owner 2026-12-04: the text size and typeface for the whole app, so a reader
/// who needs larger words or an accessibility face sets it once, here.
private struct TVTextSettingsView: View {
    @Environment(\.readerScale) private var readerScale
    let close: () -> Void
    @AppStorage(Pref.continueOn) private var continueReading = true
    @AppStorage(Pref.fontStep) private var fontStep = 0
    @AppStorage(Pref.face) private var faceRaw = ""
    @FocusState private var focusedSample: Bool
    @FocusState private var focusedFontOption: String?
    @FocusState private var focusedSize: Int?
    @State private var resizingFocus: Int?

    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }

    @EnvironmentObject var store: BibleStore

    private var sampleSize: CGFloat { 22 * readerScale }
    private var controlScale: CGFloat { ReaderType.controlScale(readerScale) }

    var body: some View {
        // Owner 2026-12-05: Main Menu sits above the page in its own space, so
        // pressing up always finds it and pressing down enters the page and
        // scrolls it, with no text passing under the button.
        VStack(alignment: .leading, spacing: 0) {
            TVSidePageHeader(title: TVPage.text.title, icon: TVPage.text.icon, close: close)
            ScrollViewReader { proxy in
            ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 10) {
                    Text("PLAYBACK").kjbFont(17, bold: true).tracking(1.5)
                    Button { continueReading.toggle() } label: {
                        HStack {
                            Label("Continue to next chapter",
                                  systemImage: continueReading ? "infinity" : "arrow.turn.down.right")
                                .kjbFont(18)
                            Spacer(minLength: 12)
                            Text(continueReading ? "On" : "Off").kjbFont(17, bold: true)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .accessibilityLabel("Continue to next chapter")
                    .accessibilityValue(continueReading ? "On" : "Off")
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.white.opacity(0.045), in: RoundedRectangle(cornerRadius: 14))

                VStack(alignment: .leading, spacing: 10) {
                    // Restore the original combined Typeface / App size row.
                    HStack(alignment: .center, spacing: 12) {
                        Text("TYPEFACE")
                            .kjbFont(17, bold: true)
                            .tracking(1.5)
                            .lineLimit(1)
                            .minimumScaleFactor(0.75)
                        Spacer(minLength: 12)
                        sizeControls
                    }

                    LazyVGrid(
                        columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: 2),
                        alignment: .leading,
                        spacing: 8
                    ) {
                        ForEach(ReaderFont.allCases) { option in
                            let isFocused = focusedFontOption == option.rawValue
                            Button {
                                faceRaw = option.rawValue
                            } label: {
                                VStack(alignment: .leading, spacing: 7) {
                                    HStack(spacing: 7) {
                                        Image(systemName: option == face ? "checkmark.circle.fill" : "circle")
                                            .tvSymbolFont(17)
                                        Text(option.label)
                                            .font(option.font(19 * readerScale, bold: true))
                                            .fixedSize(horizontal: false, vertical: true)
                                    }
                                    Text(option.note)
                                        .kjbFont(14)
                                        .lineLimit(3)
                                        .fixedSize(horizontal: false, vertical: true)
                                        .foregroundStyle(isFocused ? Color.black.opacity(0.88) : Color.primary.opacity(0.82))
                                }
                                .padding(.vertical, 10)
                                .padding(.horizontal, 10)
                                .frame(maxWidth: .infinity, minHeight: 76 * max(1, readerScale), alignment: .topLeading)
                                .background {
                                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                                        .fill(isFocused ? Color.white : Color.white.opacity(0.055))
                                }
                            }
                            .buttonStyle(TVMenuRowStyle())
                            .foregroundStyle(isFocused ? Color.black : Color.primary)
                            .focused($focusedFontOption, equals: option.rawValue)
                            .id("tv-typeface-\(option.rawValue)")
                            .focusEffectDisabled()
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(14)
                .background(Color.white.opacity(0.045), in: RoundedRectangle(cornerRadius: 14))
                .id("tv-settings-typeface")

                ReaderSettingsPreview(size: sampleSize, face: face)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(18)
                .modifier(TVMenuFocusStyle(isFocused: focusedSample))
                .focusable(true)
                .focused($focusedSample)
                .focusEffectDisabled()
            }
            .padding(24)
        }
        .padding(.top, 20)
        .task(id: fontStep) {
            guard let target = resizingFocus else { return }
            let step = fontStep
            // Let the globally scaled preview, header and cards lay out
            // before revealing the whole font section, not just the button.
            await Task.yield()
            guard !Task.isCancelled, fontStep == step, resizingFocus == target else { return }
            defer { resizingFocus = nil }
            if focusedSize == nil && (focusedFontOption != nil || focusedSample) { return }
            var transaction = Transaction(animation: nil)
            transaction.disablesAnimations = true
            withTransaction(transaction) {
                proxy.scrollTo("tv-settings-typeface", anchor: .top)
                if focusedSize == nil { focusedSize = target }
            }
        }
        .onChange(of: faceRaw) { _, newFace in
            guard focusedFontOption == newFace else { return }
            var transaction = Transaction(animation: nil)
            transaction.disablesAnimations = true
            withTransaction(transaction) { proxy.scrollTo("tv-typeface-\(newFace)", anchor: .center) }
        }
            }
        }
        .padding(.horizontal, 24)
        .padding(.top, 12)
        // Owner 2026-12-05: the scroll bar stays on screen in every list and page,
        // so the room can always see how much is left to scroll.
        .scrollIndicators(.visible)
        .navigationTitle("")
    }

    private var sizeControls: some View {
        HStack(spacing: 14) {
            Button { changeSize(-1) } label: {
                Image(systemName: "textformat.size.smaller")
                    .tvSymbolFont(22)
                    .frame(width: 44 * controlScale, height: 40 * controlScale)
                    .contentShape(Rectangle())
            }
            .focused($focusedSize, equals: -1)
            .disabled(fontStep <= -2)
            .accessibilityLabel("Decrease app size")
            Text("App size \(min(9, max(1, fontStep + 3))) of 9")
                .kjbFont(15, bold: true)
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .fixedSize(horizontal: false, vertical: true)
                .layoutPriority(1)
            Button { changeSize(1) } label: {
                Image(systemName: "textformat.size.larger")
                    .tvSymbolFont(22)
                    .frame(width: 44 * controlScale, height: 40 * controlScale)
                    .contentShape(Rectangle())
            }
            .focused($focusedSize, equals: 1)
            .disabled(fontStep >= 6)
            .accessibilityLabel("Increase app size")
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    private func changeSize(_ step: Int) {
        let next = min(6, max(-2, fontStep + step))
        guard next != fontStep else { return }
        var transaction = Transaction(animation: nil)
        transaction.disablesAnimations = true
        withTransaction(transaction) {
            // At the limit keep focus within the original size row.
            let target = next == -2 ? 1 : (next == 6 ? -1 : step)
            resizingFocus = target
            if focusedSize != target { focusedSize = target }
            fontStep = next
        }
    }
}

/// The testament title page the phone prints before Genesis and before
/// Matthew, in the same words the front matter carries.
private struct TVTestamentPageView: View {
    @Environment(\.readerScale) private var readerScale
    /// Owner 2026-12-05: set while the page hands the reading to the chapter it
    /// opens, so the page leaving does not stop what it just started.
    @State private var handedOver = false
    let key: String
    /// Owner 2026-12-04: read the page as soon as it appears, as after
    /// Malachi 4.
    var autoPlay = false
    /// Opens a chapter; the flag asks it to start speaking on its own.
    let open: (Place, Bool) -> Void
    @EnvironmentObject var store: BibleStore
    @EnvironmentObject var speech: SpeechController
    @Environment(\.dismiss) private var dismiss
    @FocusState private var focus: String?
    @Namespace private var playerFocusScope
    @Environment(\.resetFocus) private var resetPlayerFocus
    @State private var playerLandingRequest = 0
    @AppStorage("tvSpeechSpeed") private var speed = 2
    @AppStorage(Pref.continueOn) private var continueReading = true
    @AppStorage(Pref.fontStep) private var fontStep = 0
    @AppStorage(Pref.face) private var faceRaw = ""

    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }
    private var lines: [String] {
        store.front.testamentLines(key).filter { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    }

    /// Section boundaries in the printed title-page wording.
    private func sectionGapBefore(_ index: Int) -> CGFloat {
        let starts = key == "old" ? [2, 4, 7, 8] : [2, 5, 8]
        return starts.contains(index) ? 58 : (index == 0 ? 0 : 16)
    }

    private func isMainTitle(_ index: Int) -> Bool {
        index == 1
    }

    /// The chapter this page stands in front of: Genesis 1 or Matthew 1.
    private var firstChapter: Place {
        Place(abbr: key == "old" ? "GEN" : "MAT", chapter: 1)
    }

    var body: some View {
        // Owner 2026-12-04: the player is the reader's own, on the left, so the
        // page is read and heard from the same controls as a chapter.
        HStack(alignment: .top, spacing: 28) {
            playerColumn
                .focusScope(playerFocusScope)
                .focusSection()
            pageText
                .focusSection()
        }
         .defaultFocus($focus, "listen-play")
        .navigationTitle("")
        .onAppear {
            // Owner 2026-12-04: the focus is set again once the page is on
            // screen, so the first press reaches the player instead of being
            // swallowed by the transition.
            focus = "listen-play"
            playerLandingRequest &+= 1
            guard autoPlay else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { play() }
        }
        .onChange(of: speech.playing) { playing in
            if playing && (focus == nil || focus == "listen-play") {
                focus = "listen-play"
                playerLandingRequest &+= 1
            }
        }
        .onDisappear { if !handedOver { speech.stop() } }
    }

    private var playerColumn: some View {
        ScrollViewReader { proxy in
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                playerPanel("Navigate") {
                    Button {
                        speech.stop()
                        dismiss()
                    } label: {
                        Label("Main Menu", systemImage: "chevron.left")
                            .kjbFont(19)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .focused($focus, equals: "navigate-menu")
                    .focusEffectDisabled()

                    if let previous = store.neighbour(of: firstChapter, step: -1) {
                        Button {
                            speech.stop()
                            open(previous, false)
                        } label: {
                            Label(store.reference(previous.abbr, previous.chapter),
                                  systemImage: "chevron.left")
                                .kjbFont(19)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .focused($focus, equals: "navigate-previous")
                        .focusEffectDisabled()
                    }

                    Button {
                        speech.stop()
                        open(firstChapter, false)
                    } label: {
                        Label(store.reference(firstChapter.abbr, firstChapter.chapter),
                              systemImage: "chevron.right")
                            .kjbFont(19)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .focused($focus, equals: "navigate-next")
                    .focusEffectDisabled()
                }

                playerPanel("Listen") {
                    Button {
                        play()
                    } label: {
                        Label(speech.playing ? "Pause" : "Play",
                              systemImage: speech.playing ? "pause.fill" : "play.fill")
                            .kjbFont(19)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .focused($focus, equals: "listen-play")
                    .id("testament-play-control")

                    Button {
                        speech.stop()
                    } label: {
                        Label("Stop", systemImage: "stop.fill")
                            .kjbFont(19)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .focused($focus, equals: "listen-stop")
                    .focusEffectDisabled()
                    .disabled(!speech.active)
                    .foregroundStyle(speech.active ? Color.primary : Color.gray)
                    .opacity(speech.active ? 1 : 0.45)

                    Button {
                        continueReading.toggle()
                    } label: {
                        Label(continueReading ? "Continue: On" : "Continue: Off",
                              systemImage: continueReading ? "infinity" : "arrow.turn.down.right")
                            .kjbFont(17)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .focused($focus, equals: "listen-continue")
                    .focusEffectDisabled()

                    HStack(spacing: 12) {
                        Button { changeSpeed(-1) } label: {
                            Image(systemName: "minus").tvSymbolFont(17)
                            .frame(maxWidth: .infinity)
                        }
                        .focused($focus, equals: "listen-slower")
                        .focusEffectDisabled()
                        .disabled(speed <= 1)
                        Text(["Slow", "Normal", "Fast", "Faster"][min(4, max(1, speed)) - 1])
                            .kjbFont(17)
                        Button { changeSpeed(1) } label: {
                            Image(systemName: "plus").tvSymbolFont(17)
                            .frame(maxWidth: .infinity)
                        }
                        .focused($focus, equals: "listen-faster")
                        .focusEffectDisabled()
                        .disabled(speed >= 4)
                        .saturation(speed >= 4 ? 0 : 1)
                        .opacity(speed >= 4 ? 0.45 : 1)
                    }
                }

                playerPanel("Text") {
                    HStack(spacing: 14) {
                        Button { changeFont(-1) } label: {
                            Image(systemName: "textformat.size.smaller")
                                .tvSymbolFont(17)
                            .frame(maxWidth: .infinity)
                        }
                        .focused($focus, equals: "text-smaller")
                        .focusEffectDisabled()
                        .disabled(fontStep <= -2)
                        Text("App size \(min(9, max(1, fontStep + 3))) of 9")
                            .kjbFont(15, bold: true)
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                            .monospacedDigit()
                            .foregroundStyle(.primary)
                        Button { changeFont(1) } label: {
                            Image(systemName: "textformat.size.larger")
                                .tvSymbolFont(17)
                            .frame(maxWidth: .infinity)
                        }
                        .focused($focus, equals: "text-larger")
                        .focusEffectDisabled()
                        .disabled(fontStep >= 6)
                        .saturation(fontStep >= 6 ? 0 : 1)
                        .opacity(fontStep >= 6 ? 0.45 : 1)
                    }
                    TVFaceCycle()
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .focused($focus, equals: "text-type")
                        .focusEffectDisabled()
                }

                Spacer(minLength: 0)
            }
            .padding(.bottom, 40)
        }
        // Owner 2026-12-05: the scroll bar stays on screen in every list and page,
        // so the room can always see how much is left to scroll.
        .scrollIndicators(.visible)
        // Owner 2026-12-04: a narrower column leaves the words more of the
        // width of the screen.
        .frame(width: 300 * ReaderType.controlScale(readerScale), alignment: .leading)
        .padding(.leading, 10)
        .padding(.top, 20)
        .defaultFocus($focus, "listen-play")
        .task(id: playerLandingRequest) {
            let request = playerLandingRequest
            await Task.yield()
            guard !Task.isCancelled, request == playerLandingRequest,
                  focus == nil || focus == "listen-play" else { return }
            var transaction = Transaction(animation: nil)
            transaction.disablesAnimations = true
            withTransaction(transaction) {
                proxy.scrollTo("testament-play-control", anchor: .center)
                resetPlayerFocus(in: playerFocusScope)
                focus = "listen-play"
            }
        }
        }
    }

    private var pageText: some View {
        // Owner 2026-12-04: the lines are spread down the whole page rather than
        // stacked at the top, so the title stands tall and the gaps between the
        // lines grow with the screen.
        GeometryReader { geo in
        // Owner 2026-12-04: the page shrinks its own type until the whole page
        // fits the screen, so nothing is ever cut off and nothing has to scroll.
        let fit = fitScale(width: geo.size.width, height: geo.size.height)
        ScrollViewReader { proxy in
        ScrollView {
        VStack(spacing: 0) {
            Spacer(minLength: 0)
            ForEach(Array(lines.enumerated()), id: \.offset) { index, line in
                Text(line)
                    // The main title is the only bold display line. Supporting
                    // wording stays regular, like a traditionally printed title page.
                    .kjbFont(titleSize(for: line) * fit, bold: isMainTitle(index))
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity)
                    // Keep the speaking wash on the printed line itself, not the
                    // large section spacing above it.
                    .background(
                        RoundedRectangle(cornerRadius: 8)
                            .fill(speech.spoken == .frontLine(index)
                                  ? Color.accentColor.opacity(0.28) : Color.clear)
                    )
                    .padding(.top, sectionGapBefore(index) * fit)
                    .id(index)
            }
            Rectangle()
                .fill(Color.accentColor)
                .frame(width: 200, height: 2)
                .padding(.top, 30 * fit)
            Spacer(minLength: 0)
        }
        // Owner 2026-12-04: the page runs edge to edge, the same width the
        // reader's own text has, so the title lines reach both sides.
        .frame(maxWidth: .infinity, minHeight: geo.size.height)
        .padding(.horizontal, 0)
        .padding(.top, 24)
        .padding(.bottom, 40)
        }
            .onChange(of: speech.spoken) { spoken in
                guard case .frontLine(let index) = spoken else { return }
                withTransaction(Transaction(animation: nil)) { proxy.scrollTo(index, anchor: .center) }
            }
        }
        // Owner 2026-12-05: the scroll bar stays on screen in every list and page,
        // so the room can always see how much is left to scroll.
        .scrollIndicators(.visible)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    /// Fit the baseline title design; the shared font multiplier is applied
    /// by kjbFont afterwards. Larger sizes can scroll rather than being capped.
    private func titleSize(for line: String) -> CGFloat {
        line.count <= 6 ? 104 : (line.count <= 16 ? 72 : 44)
    }

    /// How far the page's type has to shrink for the whole page to fit the
    /// screen, worked out from the lines themselves. One when it already fits.
    private func fitScale(width: CGFloat, height: CGFloat) -> CGFloat {
        let usableW = max(240, width - 24)
        let usableH = max(240, height - 64)
        var needed: CGFloat = 0
        for (index, line) in lines.enumerated() {
            let size = titleSize(for: line)
            // About two characters to every point of type at this width.
            let perRow = max(1, Int(usableW / (size * 0.52)))
            let rows = max(1, Int(ceil(Double(line.count) / Double(perRow))))
            needed += CGFloat(rows) * size * 1.32
            needed += sectionGapBefore(index)
        }
        needed += 36
        guard needed > 0 else { return 1 }
        return min(1, usableH / needed)
    }

    /// Reads the page, and with Continue on it reads on into the chapter.
    private func play() {
        if speech.active {
            speech.toggle()
            return
        }
        // Owner 2026-12-05: every line of the page is its own part of the reading,
        // so each line is lit as it is said and followed down the page.
        speech.read(lines: lines, speed: speed, numbered: true) {
            guard (UserDefaults.standard.object(forKey: Pref.continueOn) as? Bool ?? true) else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
                guard (UserDefaults.standard.object(forKey: Pref.continueOn) as? Bool ?? true), !speech.active else { return }
                // Owner 2026-12-05: the page is leaving as the chapter starts, and
                // its own stop would cut the new reading off after a few words.
                handedOver = true
                open(firstChapter, true)
            }
        }
    }

    private func changeSpeed(_ step: Int) {
        let next = min(4, max(1, speed + step))
        guard next != speed else { return }
        speed = next
        if speech.active {
            speech.stop()
            play()
        }
    }

    private func changeFont(_ step: Int) {
        fontStep = min(6, max(-2, fontStep + step))
    }

    private func cycleFace() {
        let all = ReaderFont.allCases
        let index = all.firstIndex(of: face) ?? 0
        faceRaw = all[(index + 1) % all.count].rawValue
    }
}

/// Owner 2026-12-06: the search chips (testament scope, whole words). The system
/// bordered style draws a white platter that lifts and turns the words black when
/// focused. This one stays dark: words stay white, a chosen chip is tinted yellow,
/// and focus is a yellow outline.
private struct TVSearchChipStyle: ButtonStyle {
    let selected: Bool

    func makeBody(configuration: Configuration) -> some View {
        Chip(configuration: configuration, selected: selected)
    }

    private struct Chip: View {
        let configuration: ButtonStyleConfiguration
        let selected: Bool
        @Environment(\.isFocused) private var focused

        var body: some View {
            configuration.label
                .foregroundStyle(Color.white)
                .padding(.horizontal, 18)
                .padding(.vertical, 10)
                .background(
                    Capsule(style: .continuous)
                        .fill(focused
                              ? Color.white.opacity(0.16)
                              : (selected ? Color.yellow.opacity(0.20) : Color.white.opacity(0.07)))
                )
                .overlay(
                    Capsule(style: .continuous)
                        .stroke(focused ? Color.yellow : (selected ? Color.yellow.opacity(0.7) : Color.white.opacity(0.18)),
                                lineWidth: focused ? 3 : 1)
                )
                .opacity(configuration.isPressed ? 0.8 : 1)
        }
    }
}

/// Keeps UIKit's tvOS focus transition from repainting the native search field
/// with the system's bright focused-field background. The text field remains
/// genuinely focusable, so the Siri Remote and native keyboard keep working.
private enum TVSearchTypography {
    static let prompt = "Search the King James Bible"

    static func font(face: ReaderFont, scale: CGFloat) -> UIFont {
        let size = 44 * scale
        switch face {
        case .serif:
            return UIFont(name: "Georgia", size: size) ?? .systemFont(ofSize: size)
        case .sans:
            return .systemFont(ofSize: size)
        case .dyslexic:
            return UIFont(name: "OpenDyslexic-Regular", size: size) ?? .systemFont(ofSize: size)
        case .legible:
            return UIFont(name: "AtkinsonHyperlegible-Regular", size: size) ?? .systemFont(ofSize: size)
        }
    }

    static func height(face: ReaderFont, scale: CGFloat) -> CGFloat {
        max(54, ceil(font(face: face, scale: scale).lineHeight) + 20)
    }
}

private final class TVBlackSearchTextField: UITextField {
    // The SwiftUI wrapper is the remote-focus target. Keeping the UIKit text
    // field out of the focus engine prevents tvOS from adding its white platter;
    // becomeFirstResponder() still presents the native text-entry keyboard.
    override var canBecomeFocused: Bool { false }

    private let searchSurface = UIColor.black
    private var preferredSearchFont: UIFont?

    func configureSearchFont(_ preferred: UIFont) {
        preferredSearchFont = preferred
        if font != preferred { font = preferred }
        textColor = .white
        defaultTextAttributes = [.font: preferred, .foregroundColor: UIColor.white]
        typingAttributes = [.font: preferred, .foregroundColor: UIColor.white]
        refreshPlaceholder()
    }

    // The text field is one line. Keep the entire prompt visible even if the
    // largest typeface is wider than the space remaining after the search icon.
    // Typed queries keep their configured size and scroll horizontally.
    private func refreshPlaceholder() {
        guard let preferred = preferredSearchFont else { return }
        let prompt = TVSearchTypography.prompt
        let measured = (prompt as NSString).size(withAttributes: [.font: preferred]).width
        let available = placeholderRect(forBounds: bounds).width - 4
        let factor = available > 0 && measured > 0 ? min(1, available / measured) : 1
        let fitted = preferred.withSize(max(1, preferred.pointSize * factor))
        let placeholder = NSAttributedString(string: prompt,
            attributes: [.foregroundColor: UIColor.white, .font: fitted])
        if attributedPlaceholder?.isEqual(to: placeholder) != true {
            attributedPlaceholder = placeholder
        }
    }

    private func applySearchAppearance() {
        backgroundColor = searchSurface
        layer.backgroundColor = searchSurface.cgColor
        layer.cornerRadius = 8
        layer.masksToBounds = true
        setNeedsDisplay()
    }

    override func didUpdateFocus(in context: UIFocusUpdateContext,
                                 with coordinator: UIFocusAnimationCoordinator) {
        super.didUpdateFocus(in: context, with: coordinator)
        applySearchAppearance()
        coordinator.addCoordinatedAnimations {
            self.applySearchAppearance()
        }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        applySearchAppearance()
        refreshPlaceholder()
    }
}

private struct TVSearchInput: UIViewRepresentable {
    @Binding var text: String
    @Binding var isFocused: Bool
    @Binding var activate: Bool
    @Environment(\.readerFace) private var readerFace
    @Environment(\.readerScale) private var readerScale

    private var inputFont: UIFont {
        TVSearchTypography.font(face: readerFace, scale: readerScale)
    }

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> UITextField {
        let field = TVBlackSearchTextField()
        field.backgroundColor = .black
        // UITextField's tvOS focus treatment can paint a light interior over
        // backgroundColor. A stretchable background image keeps the field
        // black through the focus animation as well.
        let searchSurface = UIColor.black
        let goldPixel = UIGraphicsImageRenderer(size: CGSize(width: 2, height: 2)).image { context in
            searchSurface.setFill()
            context.fill(CGRect(x: 0, y: 0, width: 2, height: 2))
        }
        field.background = goldPixel.resizableImage(withCapInsets: .zero, resizingMode: .stretch)
        field.disabledBackground = goldPixel.resizableImage(withCapInsets: .zero, resizingMode: .stretch)
        field.textColor = .white
        field.defaultTextAttributes = [
            .font: inputFont,
            .foregroundColor: UIColor.white
        ]
        field.typingAttributes = [
            .font: inputFont,
            .foregroundColor: UIColor.white
        ]
        field.tintColor = .yellow
        let searchIcon = UIImageView(image: UIImage(systemName: "magnifyingglass"))
        searchIcon.tintColor = .white
        searchIcon.contentMode = .scaleAspectFit
        let iconContainer = UIView(frame: CGRect(x: 0, y: 0, width: 48, height: 44))
        searchIcon.frame = CGRect(x: 8, y: 7, width: 30, height: 30)
        iconContainer.addSubview(searchIcon)
        field.leftView = iconContainer
        field.leftViewMode = .always
        field.borderStyle = .none
        field.layer.cornerRadius = 8
        field.layer.masksToBounds = true
        field.font = inputFont
        field.defaultTextAttributes = [
            .font: inputFont,
            .foregroundColor: UIColor.white
        ]
        field.typingAttributes = [
            .font: inputFont,
            .foregroundColor: UIColor.white
        ]
        field.backgroundColor = searchSurface
        field.configureSearchFont(inputFont)
        field.autocorrectionType = .no
        field.autocapitalizationType = .none
        field.returnKeyType = .done
        field.delegate = context.coordinator
        field.addTarget(context.coordinator, action: #selector(Coordinator.textChanged(_:)),
                        for: .editingChanged)
        return field
    }

    func updateUIView(_ field: UITextField, context: Context) {
        context.coordinator.parent = self
        (field as? TVBlackSearchTextField)?.configureSearchFont(inputFont)
        if field.text != text { field.text = text }
        if activate && !field.isFirstResponder {
            DispatchQueue.main.async {
                guard field.window != nil else { return }
                field.becomeFirstResponder()
                // Treat activation as a one-shot request so focus can move
                // to the other search controls without being stolen back.
                self.activate = false
            }
        }
    }

    final class Coordinator: NSObject, UITextFieldDelegate {
        var parent: TVSearchInput
        var didSetInitialFocus = false

        init(_ parent: TVSearchInput) { self.parent = parent }

        @objc func textChanged(_ sender: UITextField) {
            parent.text = sender.text ?? ""
        }

        func textFieldDidBeginEditing(_ textField: UITextField) {
            parent.isFocused = true
            (textField as? TVBlackSearchTextField)?.configureSearchFont(parent.inputFont)
        }

        func textFieldDidEndEditing(_ textField: UITextField) {
            parent.isFocused = false
        }

        func textFieldShouldReturn(_ textField: UITextField) -> Bool {
            // Return finishes editing only. Search requires the separate button.
            parent.text = textField.text ?? parent.text
            textField.resignFirstResponder()
            return false
        }
    }
}

/// Owner 2026-12-04: search on the television. The remote's keyboard types, the
/// words are marked in each result, and choosing one opens the reader at it.
private struct TVSearchView: View {
    @Environment(\.readerScale) private var readerScale
    @Environment(\.readerFace) private var readerFace
    @EnvironmentObject private var store: BibleStore
    @StateObject private var search = BibleSearch()
    @State private var query = ""
    // Filters re-run the last submitted term, not unfinished keyboard input.
    @State private var submittedQuery = ""
    @State private var keyboardVisible = false
    @State private var shiftEnabled = false
    @FocusState private var focusedKey: String?
    @FocusState private var searchFieldFocused: Bool
    @FocusState private var focusedResult: String?
    let goHome: () -> Void
    let openResult: (SearchHit, String) -> Void
    @State private var selectedReference: String?
    @State private var wholeWords = false
    @State private var scope: TestamentScope = .all

    var body: some View {
        ScrollViewReader { proxy in
            VStack(alignment: .leading, spacing: 14) {
                TVSidePageHeader(title: "Search", icon: "", close: goHome)

                Button {
                    keyboardVisible = true
                    shiftEnabled = false
                    DispatchQueue.main.async { focusedKey = "q" }
                } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "magnifyingglass")
                        Text(query.isEmpty ? TVSearchTypography.prompt : query)
                            .lineLimit(1)
                            .minimumScaleFactor(0.5)
                        Spacer(minLength: 0)
                    }
                    .kjbFont(22)
                    .foregroundStyle(.white)
                    .padding(.horizontal, 18)
                    .frame(maxWidth: .infinity)
                    .frame(height: TVSearchTypography.height(face: readerFace, scale: readerScale))
                    .background(Color.black, in: RoundedRectangle(cornerRadius: 8))
                    .overlay {
                        RoundedRectangle(cornerRadius: 8).stroke(
                            searchFieldFocused ? Color.yellow : Color.white.opacity(0.35),
                            lineWidth: searchFieldFocused ? 3 : 1)
                    }
                }
                .buttonStyle(TVMenuRowStyle())
                .focused($searchFieldFocused)
                .focusEffectDisabled()
                .accessibilityLabel("Search the King James Bible")

                if keyboardVisible {
                    VStack(spacing: 8) {
                        HStack(spacing: 8) {
                            ForEach(Array("1234567890"), id: \.self) { number in
                                keyboardKey(String(number), title: String(number), width: 54) {
                                    query.append(number)
                                }
                            }
                            keyboardKey("delete", title: "⌫", width: 100) {
                                if !query.isEmpty { query.removeLast() }
                            }
                            .accessibilityLabel("Delete")
                        }
                        ForEach(["qwertyuiop", "asdfghjkl", "zxcvbnm"], id: \.self) { row in
                            HStack(spacing: 8) {
                                if row == "zxcvbnm" {
                                    keyboardKey("shift", title: "⇧ Shift", width: 118, selected: shiftEnabled) {
                                        shiftEnabled.toggle()
                                    }
                                    .accessibilityValue(shiftEnabled ? "On" : "Off")
                                }
                                ForEach(Array(row), id: \.self) { letter in
                                    let key = String(letter)
                                    keyboardKey(key, title: shiftEnabled ? key.uppercased() : key, width: 54) {
                                        query.append(contentsOf: shiftEnabled ? key.uppercased() : key)
                                        shiftEnabled = false
                                    }
                                }
                            }
                        }
                        HStack(spacing: 8) {
                            keyboardKey("-", title: "-", width: 54) { query.append("-") }
                            keyboardKey("'", title: "'", width: 54) { query.append("'") }
                            keyboardKey("space", title: "Space", width: 248) { query.append(" ") }
                            keyboardKey("clear", title: "Clear", width: 92) { query = ""; shiftEnabled = false }
                            keyboardKey("submit", title: "Search ↵", width: 154) {
                                submitSearch()
                            }
                            .accessibilityLabel("Search")
                            .disabled(!canSearch)
                        }
                    }
                    .padding(16)
                    .frame(maxWidth: .infinity)
                    .background(Color.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 18))
                    .focusSection()
                }

                LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)],
                          alignment: .leading, spacing: 10) {
                    ForEach(TestamentScope.allCases) { option in
                        Button {
                            scope = option
                        } label: {
                            Label(option.title,
                                  systemImage: scope == option ? "largecircle.fill.circle" : "circle")
                                .kjbFont(16)
                                .lineLimit(1)
                                .minimumScaleFactor(0.65)
                                .frame(maxWidth: .infinity, minHeight: 44 * max(1, readerScale), alignment: .leading)
                        }
                        .buttonStyle(.bordered)
                    }
                    Button {
                        wholeWords.toggle()
                    } label: {
                        Label("Whole words",
                              systemImage: wholeWords ? "checkmark.square.fill" : "square")
                            .kjbFont(16)
                                .lineLimit(1)
                                .minimumScaleFactor(0.65)
                                .frame(maxWidth: .infinity, minHeight: 44 * max(1, readerScale), alignment: .leading)
                    }
                    .buttonStyle(.bordered)

                }

                if search.searched && !search.searching {
                    Text(search.hits.count == 1 ? "1 result" : "\(search.hits.count) results")
                        .kjbFont(16, bold: true)
                        .foregroundStyle(Color.white)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.vertical, 4)
                }

                if search.searching || (search.searched && search.hits.isEmpty) {
                    Spacer(minLength: 0)
                    Label(search.searching ? "Searching…" : "No matching verses",
                          systemImage: search.searching ? "arrow.triangle.2.circlepath" : "text.magnifyingglass")
                        .kjbFont(18)
                        .foregroundStyle(Color.white)
                        .frame(maxWidth: .infinity)
                    Spacer(minLength: 0)
                } else {
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 8) {
                            Color.clear
                                .frame(height: 1)
                                .id("tv-search-results-top")

                            ForEach(search.hits) { hit in
                                Button {
                                    selectedReference = hit.reference
                                    openResult(hit, submittedQuery)
                                } label: {
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text(hit.reference)
                                            .kjbFont(20, bold: true)
                                            .foregroundStyle(Color.primary)
                                        if let note = hit.note {
                                            Text(note)
                                                .kjbFont(16)
                                                .foregroundStyle(Color.white.opacity(0.82))
                                        }
                                        Text(AttributedString.marked(hit.text, submittedQuery))
                                            .kjbFont(20)
                                            .foregroundStyle(Color.white)
                                            .fixedSize(horizontal: false, vertical: true)
                                    }
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(.horizontal, 16)
                                    .padding(.vertical, 12)
                                    .background {
                                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                                            .fill(focusedResult == hit.reference
                                                  ? Color(red: 0.055, green: 0.075, blue: 0.11)
                                                  : Color.white.opacity(0.055))
                                    }
                                    .overlay {
                                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                                            .stroke(focusedResult == hit.reference
                                                    ? Color.yellow
                                                    : Color.white.opacity(0.10),
                                                    lineWidth: focusedResult == hit.reference ? 3 : 1)
                                    }
                                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                                    .contentShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                                }
                                .buttonStyle(TVMenuRowStyle())
                                .focused($focusedResult, equals: hit.reference)
                                .id(hit.reference)
                                .focusEffectDisabled()
                            }
                        }
                        .padding(.bottom, 40)
                    }
                    .scrollIndicators(.visible)
                }
            }
            .padding(.horizontal, 44)
            .padding(.top, 12)
            .navigationTitle("")
            .defaultFocus($searchFieldFocused, true)
            .onChange(of: scope) { _, _ in rerunSearch() }
            .onChange(of: wholeWords) { _, _ in rerunSearch() }
            .onExitCommand {
                // Back first closes the inline keyboard, then exits Search.
                if keyboardVisible {
                    keyboardVisible = false
                    shiftEnabled = false
                    focusedKey = nil
                    searchFieldFocused = true
                    return
                }
                goHome()
            }
            .onAppear {
                // Land the Siri Remote on the search field as soon as this
                // page opens instead of relying on inferred focus order.
                if let reference = selectedReference, search.hits.contains(where: { $0.reference == reference }) {
                    searchFieldFocused = false
                    proxy.scrollTo(reference, anchor: .center)
                    DispatchQueue.main.async { focusedResult = reference }
                } else {
                    DispatchQueue.main.async { searchFieldFocused = true }
                }
            }
        }
    }

    private var canSearch: Bool {
        !query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private func keyboardKey(_ id: String, title: String, width: CGFloat,
                             selected: Bool = false, action: @escaping () -> Void) -> some View {
        let focused = focusedKey == id
        let shape = RoundedRectangle(cornerRadius: 8, style: .continuous)
        return Button(action: action) {
            Text(title)
                .font(readerFace.font(24 * readerScale))
                .lineLimit(1)
                .minimumScaleFactor(0.65)
                .foregroundStyle(focused || selected ? Color.black : Color.white)
                .frame(width: width, height: max(48, 48 * ReaderType.controlScale(readerScale)))
                .background {
                    shape.fill(focused ? Color.white : selected ? Color.yellow : Color.white.opacity(0.16))
                }
                .overlay {
                    shape.strokeBorder(focused ? Color.yellow : Color.clear, lineWidth: 2)
                }
                .clipShape(shape)
                .contentShape(shape)
        }
        // Match the flat TV menu style: no native focus platter, enlargement,
        // or overlay. A stable key ID keeps focus when Shift changes its label.
        .buttonStyle(TVMenuRowStyle())
        .focused($focusedKey, equals: id)
        .focusEffectDisabled()
    }

    private func submitSearch() {
        guard canSearch else { return }
        keyboardVisible = false
        shiftEnabled = false
        focusedKey = nil
        submittedQuery = query.trimmingCharacters(in: .whitespacesAndNewlines)
        rerunSearch()
        DispatchQueue.main.async { searchFieldFocused = true }
    }

    private func rerunSearch() {
        guard !submittedQuery.isEmpty else { return }
        selectedReference = nil
        // BibleSearch cancels the previous scan and rejects stale results.
        search.run(submittedQuery, books: store.books, front: store.front,
                   wholeWords: wholeWords, scope: scope)
    }

}

/// The phone's Resources list, shown as text: a television cannot open a browser,
/// so the address is printed for the reader to use on another device.
private struct TVResourcesView: View {
    let close: () -> Void
    /// Owner 2026-12-04: the page holds focus on its first row as it opens, so
    /// the first down press scrolls instead of being swallowed.
    @FocusState private var focused: String?

    /// Owner 2026-12-04: every resource the phone lists, grouped into sections
    /// and bulleted, with each row taking focus so the remote can scroll them.
    private let sections: [(String, [(String, String, String)])] = [
        ("Verified KJB preachers", [
            ("Robert Breaker", "KJB missionary evangelist, rightly dividing the word of truth. Also preaches in Spanish.", "youtube.com/@Robertbreaker3 · instagram.com/robertbreaker3 · tiktok.com/@robertbreaker3 · x.com/Robert_Breaker · facebook.com/thecloudchurch.org · thecloudchurch.org · laiglesiadelanube.com · spanishbibleissue.com"),
            ("Robert Potthoff", "Big Red Preacher, KJB soul winner.", "facebook.com/people/Mission-1611/61570948244190 · instagram.com/big_red_preacher · tiktok.com/@bigredpreacher87 · mission1611.com"),
            ("Ryan Poff", "Seed of Hope Church, KJB pastor and preacher.", "seedofhopechurch.org · youtube.com/@ryan_poff · tiktok.com/@ryan_sohc · m.facebook.com/profile.php?id=61590619977678"),
            ("Skyler (AV1611 Ministry)", "AV1611 Ministry, KJB defence and preaching.", "youtube.com/@av1611ministries"),
            ("Crown of Thorns", "KJB preaching ministry on YouTube.", "youtube.com/@CrownOfThorns"),
            ("Paul Johnson", "Biblical Salvation — KJB preaching and Bible teaching.", "tiktok.com/@pauljohnson9632 · youtube.com/@biblicalsalvation"),
            ("CPR Missions", "Church Planting and Revival Missions, soul winning and church planting.", "youtube.com/channel/UCWBR5DmAi2XPMFRtb-wqHwg · tiktok.com/@cprmissions · facebook.com/CPRmission · instagram.com/cprmissions"),
            ("James Bray", "KJB preacher and Bible teacher.", "youtube.com/@jamesbrayall3 · tiktok.com/@james.brayall.iii7"),
            ("Evangelist Joshua Michael", "Bible Believer AV1611 Gospel, KJB evangelist and preacher.", "youtube.com/@biblebeliever1611avgospel · tiktok.com/@biblebelieverav1611 · instagram.com/evan.gelistjoshuamichael · facebook.com/share/19fDBL25qe"),
            ("Zach Pina", "Faith in the Blood, KJB preacher.", "youtube.com/@FaithintheBlood777 · instagram.com/zach.pina · tiktok.com/@zachpina0"),
            ("Pastor Jim Hunsucker", "KJB pastor and preacher.", "youtube.com/@PastorJimHunsucker · tiktok.com/@jimhunsucker · facebook.com/profile.php?id=100088127371765"),
        ]),
        ("Bible study", [
            ("KJBI.org", "Free online Bible college", "kjbi.org"),
            ("KJB Defence", "Materials on the King James Bible and modern versions", "kingjamesbiblereader.com/kjb-defence"),
        ]),
        ("Tools", [
            ("KJB SidePanel", "The browser extension for any web page", "chromewebstore.google.com/detail/kjb-reader-sidepanel"),
            ("Linktree", "Every link in one place", "linktr.ee/shawnr325av"),
        ]),
        ("Community", [
            ("Discord", "The KJB Reader community and bot", "kingjamesbiblereader.com/discord"),
            ("Email", "Questions or feedback", "kingjamesbiblereader@outlook.sg"),
        ]),
        ("Watch and listen", [
            ("YouTube", "Preaching and teaching", "youtube.com/@shawnr325av"),
            ("Rumble", "Preaching and teaching", "rumble.com/user/Godisgracious1031"),
            ("TikTok", "Short videos", "tiktok.com/@svdbyfaithinr325av"),
            ("Instagram", "Short videos", "instagram.com/svdbyfaithinhisbloodr325av"),
        ]),
        ("Ministry", [
            ("God is Gracious 1031 Ministries", "Ministry website", "godisgracious1031ministriescom.odoo.com"),
        ]),
        ("En español", [
            ("Recursos bíblicos", "Bible resources in Spanish", "kingjamesbiblereader.com/espanol"),
        ]),
    ]

    var body: some View {
        // Owner 2026-12-05: Main Menu sits above the page in its own space, so
        // pressing up always finds it and pressing down enters the page and
        // scrolls it, with no text passing under the button.
        VStack(alignment: .leading, spacing: 0) {
TVSidePageHeader(title: "Resources", icon: TVPage.resources.icon, close: close)
ScrollView {
            VStack(alignment: .leading, spacing: 10) {

                ForEach(sections, id: \.0) { section in
                    VStack(alignment: .leading, spacing: 8) {
                        Text(section.0.uppercased())
                            .kjbFont(15, bold: true)
                            .tracking(1.8)
                            .foregroundStyle(.secondary)
                            .padding(.top, 14)
                            .padding(.bottom, 2)
                        ForEach(section.1, id: \.0) { item in
                            HStack(alignment: .top, spacing: 12) {
                                Text("\u{2022}")
                                    .kjbFont(20, bold: true)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(item.0)
                                        .kjbFont(16, bold: true)
                                    Text(item.1)
                                        .kjbFont(15)
                                    Text(item.2)
                                        .kjbFont(13)
                                }
                                Spacer(minLength: 0)
                            }
                            .padding(.vertical, 8)
                            .padding(.horizontal, 12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .modifier(TVMenuFocusStyle(isFocused: focused == "res-\(section.0)-\(item.0)"))
                            .focusable(true)
                            .focused($focused, equals: "res-\(section.0)-\(item.0)")
                            .focusEffectDisabled()
                        }
                    }
                }
            }
            .padding(24)
        }
}
        .padding(.horizontal, 24)
        .padding(.top, 12)
        // Owner 2026-12-05: the scroll bar stays on screen in every list and page,
        // so the room can always see how much is left to scroll.
        .scrollIndicators(.visible)
        .navigationTitle("")
        // Owner 2026-12-04: the first row takes focus on appearance and again a
        // beat later, so scrolling starts on the first press.
        .onAppear {
            guard let section = sections.first, let item = section.1.first else { return }
            let target = "res-\(section.0)-\(item.0)"
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { focused = target }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { focused = target }
        }
    }
}

/// Owner 2026-12-04: what the app says the first time it is opened. The icon
/// sits inside a television, as it does on the top shelf, and the features are
/// listed beside it in the chosen typeface.
private struct TVWelcome: View {
    var start: () -> Void
    @FocusState private var ready: Bool
    @Namespace private var welcomeFocusScope
    @Environment(\.resetFocus) private var resetWelcomeFocus

    private let features = [
        "Authorised Version, Pure Cambridge Edition",
        "Read or listen, chapter by chapter",
        "Search the Bible by word or phrase",
        "Serif, Sans, OpenDyslexic and Atkinson Hyperlegible, set on the menu",
        "Works offline, on the television",
    ]

    var body: some View {
        GeometryReader { geometry in
            let compact = geometry.size.height < 760
            VStack(spacing: compact ? 22 : 34) {
                Text("KJB Reader")
                    .kjbFont(compact ? 48 : 64, bold: true)
                    .foregroundStyle(LinearGradient(colors: [.yellow, .orange, .pink, .purple, .blue],
                                                    startPoint: .leading, endPoint: .trailing))
                    .shadow(color: .black.opacity(0.55), radius: 6, y: 3)

                HStack(alignment: .center, spacing: compact ? 40 : 64) {
                    Image("AppIconArt")
                        .resizable()
                        .scaledToFit()
                        .frame(width: compact ? 220 : 320, height: compact ? 220 : 320)
                        .clipShape(RoundedRectangle(cornerRadius: 26))
                    VStack(alignment: .leading, spacing: compact ? 12 : 18) {
                        ForEach(features, id: \.self) { line in
                            HStack(alignment: .firstTextBaseline, spacing: 14) {
                                Text("•")
                                    .kjbFont(compact ? 22 : 26)
                                    .foregroundStyle(.yellow)
                                Text(line).kjbFont(compact ? 22 : 26)
                            }
                        }
                    }
                }

                Button(action: start) {
                    Text("Get Started")
                        .kjbFont(compact ? 26 : 30, bold: true)
                        .padding(.horizontal, 46)
                        .padding(.vertical, 16)
                }
                .buttonStyle(.card)
                .focused($ready, equals: true)
                .prefersDefaultFocus(true, in: welcomeFocusScope)
            }
            .padding(.horizontal, compact ? 40 : 70)
            .padding(.vertical, compact ? 18 : 40)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .focusScope(welcomeFocusScope)
        .defaultFocus($ready, true)
        .background(Color.black)
        // The full-screen cover's focus environment settles after onAppear.
        // Reset this scope once after presentation, not on every focus change.
        .onAppear {
            DispatchQueue.main.async {
                ready = true
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                guard !ready else { return }
                resetWelcomeFocus(in: welcomeFocusScope)
                ready = true
            }
        }
    }

}


