import SwiftUI

/// The pages of the app, in the order the phone app lists them.
enum Route: String, Hashable, CaseIterable {
    case contents, search, saved, gospel, resources, about, settings

    var title: String {
        switch self {
        case .contents: return "Contents"
        case .search: return "Search"
        case .saved: return "Saved"
        case .gospel: return "Gospel"
        case .resources: return "Resources"
        case .about: return "About"
        case .settings: return "Settings"
        }
    }

    var icon: String {
        switch self {
        case .contents: return "list.bullet"
        case .search: return "magnifyingglass"
        case .saved: return "bookmark.fill"
        case .gospel: return "heart.fill"
        case .resources: return "books.vertical.fill"
        case .about: return "info.circle"
        case .settings: return "gearshape.fill"
        }
    }

    /// A colour per page so the home screen reads as a set of distinct tiles
    /// rather than a flat grey list.
    var tint: Color {
        switch self {
        case .contents: return .teal
        case .search: return .blue
        case .saved: return .orange
        case .gospel: return .pink
        case .resources: return .green
        case .about: return .gray
        case .settings: return .gray
        }
    }
}

/// Owner 2026-12-04: the reader's whole stack, held where every page can reach
/// it, so Main Menu always goes home instead of back one screen.
final class Nav: ObservableObject {
    @Published var path = NavigationPath()
    /// Owner 2026-12-05: a title page hands the reading on to the chapter it
    /// opens. The reader takes the flag as it appears and clears it, so the
    /// chapter starts speaking instead of arriving silent.
    @Published var carryOn = false
    /// Owner 2026-12-05: set by a title page as it hands the reading to the
    /// chapter it opens, so its own disappearance does not stop that reading.
    /// Only the page reads it, so a stale flag can never start a chapter.
    @Published var handover = false

    func home() { path = NavigationPath() }

    /// Pop exactly one destination, preserving the page underneath Contents.
    func back() {
        guard !path.isEmpty else { return }
        path.removeLast()
    }

    /// Return to the book selector (Contents), not the Watch app dashboard.
    func contentsSelector() {
        // Preserve the exact page the reader came from. Contents is pushed
        // above that page so Back returns to that same destination.
        path.append(Route.contents)
    }
}


/// Gives each top-level Watch page the same coloured title as its home-menu icon.
struct RouteTitleModifier: ViewModifier {
    let route: Route

    func body(content: Content) -> some View {
        content
            .navigationTitle("")
            // Apply the page accent to the navigation container as well as
            // the custom title; watchOS otherwise inherits the system toolbar
            // tint and can render principal-item content in neutral grey.
            .tint(route.tint)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    HStack(spacing: 4) {
                        Image(systemName: route.icon)
                            // Use a two-colour palette explicitly; hierarchical
                            // symbols can be flattened to the Watch toolbar's
                            // default secondary grey.
                            .symbolRenderingMode(.palette)
                            .foregroundStyle(route.tint, route.tint)
                        Text(route.title)
                            .foregroundColor(route.tint)
                    }
                    .kjbFont(13, bold: true)
                    .foregroundColor(route.tint)
                    .tint(route.tint)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                }
            }
    }
}

extension View {
    func routeTitle(_ route: Route) -> some View {
        modifier(RouteTitleModifier(route: route))
    }
}

struct RootView: View {
    @EnvironmentObject var store: BibleStore
    @EnvironmentObject private var nav: Nav
    @AppStorage("watch.lastTitlePage") private var lastTitlePage = ""

    /// The pages shown as tiles, two to a row. About stays a small link at the
    /// foot of the screen so the tiles keep their size.
    private let tiles: [Route] = [.contents, .search, .saved, .gospel, .resources, .settings]

    private var resume: Place { store.last ?? Place(abbr: "GEN", chapter: 1) }

    var body: some View {
        NavigationStack(path: $nav.path) {
            // Use a native Watch List as the main-menu scrolling container,
            // just as Contents does. A standalone ScrollView inside a VStack
            // lets its content extend into the system time region on watchOS;
            // List reserves that region and keeps the title clear of the clock.
            // Match ContentsView's working navigation/container hierarchy:
            // the List lives inside ScrollViewReader and the title belongs
            // to that wrapper, not to the List itself.
            ScrollViewReader { _ in
                List {
                    // Keep the branded title in the app's own content rather
                    // than the system principal toolbar slot. watchOS can
                    // desaturate toolbar titles regardless of foregroundStyle.
                    heading
                        .listRowInsets(EdgeInsets(top: 2, leading: 4, bottom: 2, trailing: 4))
                        .listRowBackground(Color.clear)
                    continueCard
                        .listRowInsets(EdgeInsets(top: 4, leading: 4, bottom: 4, trailing: 4))
                        .listRowBackground(Color.clear)
                    tileGrid
                        .listRowInsets(EdgeInsets(top: 4, leading: 4, bottom: 4, trailing: 4))
                        .listRowBackground(Color.clear)
                    NavigationLink(value: Route.about) {
                        Label(Route.about.title, systemImage: Route.about.icon)
                            .kjbFont(10)
                            .foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 4)
                    }
                    .listRowInsets(EdgeInsets(top: 2, leading: 4, bottom: 4, trailing: 4))
                    .listRowBackground(Color.clear)
                }
            }
            .navigationTitle("")
            // The KJB Reader brand is rendered by the custom gradient heading
            // inside the List above, not the system toolbar's principal slot.
            // This avoids watchOS applying its neutral-grey toolbar treatment.
            .navigationDestination(for: Route.self) { route in
                switch route {
                case .contents: ContentsView().routeTitle(.contents)
                case .search: SearchView().routeTitle(.search)
                case .saved: SavedView().routeTitle(.saved)
                case .gospel: GospelView().routeTitle(.gospel)
                case .resources: ResourcesView().routeTitle(.resources)
                case .about: AboutView().routeTitle(.about)
                case .settings: SettingsView().routeTitle(.settings)
                }
            }
            .navigationDestination(for: BookInfo.self) { book in
                ChapterGrid(book: book)
            }
            .navigationDestination(for: Place.self) { place in
                ReaderView(place: place)
            }
            .navigationDestination(for: TitleTarget.self) { target in
                TitlePageView(target: target)
            }
        }
    }

    /// Owner 2026-12-03: the home title is centred, and the subtitle says which
    /// edition, so the opening screen is not just a bare list.
    private var heading: some View {
        VStack(spacing: 2) {
            // Owner 2026-12-04: the home title is centred and colourful, in the
            // typeface chosen in Settings.
            Text("KJB Reader")
                .kjbFont(19, bold: true)
                .foregroundStyle(LinearGradient(colors: [.yellow, .orange, .pink, .purple, .blue],
                                                startPoint: .leading, endPoint: .trailing))
                .multilineTextAlignment(.center)
                .lineLimit(1)
                .minimumScaleFactor(0.5)
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 2)
        .padding(.bottom, 2)
    }

    /// The one thing a reader usually wants: carry on where they left off.
    private var continueCard: some View {
        Group {
            if lastTitlePage == "old" || lastTitlePage == "new" {
                NavigationLink(value: TitleTarget.testament(lastTitlePage)) { continueCardLabel }
            } else if lastTitlePage.hasPrefix("book:") {
                NavigationLink(value: TitleTarget.book(String(lastTitlePage.dropFirst(5)))) { continueCardLabel }
            } else {
                NavigationLink(value: resume) { continueCardLabel }
            }
        }
        .buttonStyle(.plain)
        .tint(.orange)
    }

    private var continueCardLabel: some View {
            HStack(spacing: 7) {
                Image(systemName: "book.fill")
                    .font(.system(size: 16, weight: .semibold))
                    // Palette rendering with both layers orange prevents the
                    // Watch list/button environment from muting it to grey.
                    .symbolRenderingMode(.palette)
                    .foregroundStyle(Color.orange, Color.orange)
                    .foregroundColor(.orange)
                    .frame(width: 20)
                    .tint(.orange)
                VStack(alignment: .leading, spacing: 0) {
                    Text(store.last == nil ? "Start reading" : "Continue reading")
                        .kjbFont(9, bold: true)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    Text(store.reference(resume.abbr, resume.chapter))
                        .kjbFont(12, bold: true)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right")
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundStyle(.secondary)
            }
            .padding(.horizontal, 7)
            .padding(.vertical, 6)
            .frame(maxWidth: .infinity)
            .background(
                RoundedRectangle(cornerRadius: 10, style: .continuous)
                    .fill(Color.gray.opacity(0.22))
            )
        }

    private var tileGrid: some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)], spacing: 6) {
            ForEach(tiles, id: \.self) { route in
                NavigationLink(value: route) {
                    VStack(spacing: 3) {
                        Image(systemName: route.icon)
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(route.tint)
                        Text(route.title)
                            .kjbFont(10)
                            .foregroundStyle(.primary)
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                    }
                    .frame(maxWidth: .infinity)
                    .frame(height: 48)
                    .background(
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .fill(Color.gray.opacity(0.22))
                    )
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel(route.title)
                }
                .buttonStyle(.plain)
            }
        }
    }
}

struct ContentsView: View {
    @EnvironmentObject var store: BibleStore
    @EnvironmentObject private var nav: Nav
    // Owner 2026-12-04: the testaments start closed, so the page is two buttons
    // and a way back rather than a wall of sixty-six names.
    @State private var openOld = false
    @State private var openNew = false

    var body: some View {
        ScrollViewReader { proxy in
            List {
                // The Main Menu row is also the scroll-to-top destination,
                // avoiding an otherwise visible empty List card.
                Button { nav.home() } label: {
                    Label("Main Menu", systemImage: "chevron.left")
                        .kjbFont(11, bold: true)
                }
                .buttonStyle(.plain)
                .id("contentsTop")

                // Owner 2026-12-04: DisclosureGroup does not exist on watchOS, so
            // the testaments open and close with a button of their own.
            Button { openOld.toggle() } label: {
                HStack {
                    Label("Old Testament", systemImage: "books.vertical.fill")
                        .kjbFont(11, bold: true)
                    Spacer(minLength: 0)
                    Image(systemName: openOld ? "chevron.down" : "chevron.right")
                }
            }
            .buttonStyle(.plain)

            if openOld {
                NavigationLink("Title Page", value: TitleTarget.testament("old"))
                    .kjbFont(11)
                ForEach(store.books.filter { $0.ot }) { book in
                    NavigationLink(book.name, value: book)
                        .kjbFont(11)
                }
            }

            Button { openNew.toggle() } label: {
                HStack {
                    Label("New Testament", systemImage: "book.fill")
                        .kjbFont(11, bold: true)
                    Spacer(minLength: 0)
                    Image(systemName: openNew ? "chevron.down" : "chevron.right")
                }
            }
            .buttonStyle(.plain)

            if openNew {
                NavigationLink("Title Page", value: TitleTarget.testament("new"))
                    .kjbFont(11)
                ForEach(store.books.filter { !$0.ot }) { book in
                    NavigationLink(book.name, value: book)
                        .kjbFont(11)
                }
            }
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        nav.back()
                    } label: {
                        Label("Back", systemImage: "chevron.left")
                    }
                    .accessibilityLabel("Back to previous page")
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        withAnimation(.easeInOut(duration: 0.3)) {
                            proxy.scrollTo("contentsTop", anchor: .top)
                        }
                    } label: {
                        Label("Top", systemImage: "arrow.up")
                    }
                    .accessibilityLabel("Jump to top of contents")
                }
            }
        }
        .routeTitle(.contents)
    }
}

struct ChapterGrid: View {
    let book: BookInfo
    @EnvironmentObject var store: BibleStore
    private let columns = [GridItem(.adaptive(minimum: 34), spacing: 5)]

    var body: some View {
        ScrollView {
            VStack(spacing: 6) {
                // Owner 2026-12-04: the whole book name above the grid, so it is
                // not left to the navigation bar to shorten.
                Text(book.fullName)
                    .kjbFont(12, bold: true)
                    .multilineTextAlignment(.center)
                    .lineLimit(3)
                    .minimumScaleFactor(0.5)
                    .frame(maxWidth: .infinity)
                // Owner 2026-12-04: a book has no title page of its own, so the
                // chapter grid opens the book directly.
                LazyVGrid(columns: columns, spacing: 5) {
                    ForEach(1...max(book.chapters, 1), id: \.self) { chapter in
                        NavigationLink(value: Place(abbr: book.abbr, chapter: chapter)) {
                            Text("\(chapter)")
                                .kjbFont(12, bold: true)
                                .lineLimit(1)
                                .minimumScaleFactor(0.7)
                                .frame(width: 30, height: 30)
                                .contentShape(Circle())
                        }
                        .buttonStyle(.bordered)
                        // Keep the watchOS pressed/focused treatment circular,
                        // including the first row when the grid is at its top.
                        .clipShape(Circle())
                    }
                }
                .padding(.horizontal, 2)
                .padding(.top, 5)
            }
            .padding(.horizontal, 2)
            .padding(.top, 3)
        }
        .navigationTitle(book.name)
        .navigationBarTitleDisplayMode(.inline)
        // Owner 2026-12-04: choosing a book makes it the book being read, so the
        // home screen's Continue card names it.
        .onAppear {
            store.last = Place(abbr: book.abbr, chapter: 1)
        }
    }
}
