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
        case .settings: return "Font"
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
        case .contents: return .orange
        case .search: return .blue
        case .saved: return .teal
        case .gospel: return .pink
        case .resources: return .green
        case .about: return .gray
        case .settings: return .purple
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

    /// Open the same Contents destination used by the home card. There is
    /// only one path type and one destination for Contents throughout the app.
    func contentsSelector() {
        path.append(Route.contents)
    }
}


/// Gives each top-level Watch page its matching title colour using the
/// native watchOS navigation-title API. A custom principal toolbar item is
/// unavailable on watchOS.
struct RouteTitleModifier: ViewModifier {
    let route: Route

    func body(content: Content) -> some View {
        content
            // Colour only the navigation title; keep buttons at system tint.
            .navigationTitle(Text(route.title).foregroundColor(route.tint))
    }
}

extension View {
    func routeTitle(_ route: Route) -> some View {
        modifier(RouteTitleModifier(route: route))
    }
}

/// A visible, consistently coloured heading inside each Watch section.
/// This keeps the section name and its home-card colour unmistakable.
struct RoutePageHeading: View {
    let route: Route

    var body: some View {
        HStack {
            Text(route.title)
                .kjbFont(14, bold: true)
                .foregroundColor(route.tint)
                .lineLimit(1)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityAddTraits(.isHeader)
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
            ScrollViewReader { proxy in
                List {
                    continueCard
                        .id("homeTop")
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
            // A custom principal toolbar title keeps the title in the native
            // navigation area while allowing its foreground gradient to render.
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Text("KJB Reader")
                        .kjbFont(17, bold: true)
                        .foregroundStyle(
                            LinearGradient(
                                colors: [.yellow, .orange, .pink, .purple, .blue],
                                startPoint: .leading,
                                endPoint: .trailing
                            )
                        )
                        .lineLimit(1)
                        .minimumScaleFactor(0.65)
                        .accessibilityLabel("KJB Reader")
                }
            }
            .tint(.gray)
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
            Button {
                if lastTitlePage == "old" || lastTitlePage == "new" {
                    nav.path.append(TitleTarget.testament(lastTitlePage))
                } else if lastTitlePage.hasPrefix("book:") {
                    nav.path.append(TitleTarget.book(String(lastTitlePage.dropFirst(5))))
                } else {
                    nav.path.append(resume)
                }
            } label: {
                continueCardLabel
            }
        }
        .buttonStyle(.plain)
        .tint(.yellow)
    }

    private var continueCardLabel: some View {
            HStack(spacing: 7) {
                Image(systemName: "book.fill")
                    .font(.system(size: 16, weight: .semibold))
                    // Palette rendering with both layers orange prevents the
                    // Watch list/button environment from muting it to grey.
                    .symbolRenderingMode(.palette)
                    .foregroundStyle(Color.yellow, Color.yellow)
                    .foregroundColor(.yellow)
                    .frame(width: 20)
                    .tint(.green)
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

    private func tileLabel(_ route: Route) -> some View {
        VStack(spacing: 3) {
            Image(systemName: route.icon)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(route.tint)
            Text(route.title)
                .kjbFont(10, bold: true)
                .foregroundColor(route.tint)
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

    private var tileGrid: some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)], spacing: 6) {
            ForEach(tiles, id: \.self) { route in
                Button {
                    nav.path.append(route)
                } label: {
                    tileLabel(route)
                }
                .buttonStyle(.plain)
            }
        }
    }
}

struct ContentsView: View {
    @EnvironmentObject var speech: SpeechController
    @EnvironmentObject var store: BibleStore
    @EnvironmentObject private var nav: Nav
    // Owner 2026-12-04: the testaments start closed, so the page is two buttons
    // and a way back rather than a wall of sixty-six names.
    @State private var openOld = true
    @State private var openNew = false

    var body: some View {
        ScrollViewReader { proxy in
            List {
                // Compact utility links stay together above a clear section gap.
                NavigationLink { nav.home() } label: { Label("Menu", systemImage: "house.fill").kjbFont(10, bold: true) }
                    .buttonStyle(.plain).listRowInsets(EdgeInsets(top: 1, leading: 8, bottom: 1, trailing: 8)).id("contentsTop")
                NavigationLink(value: Route.gospel) { Label("Gospel", systemImage: Route.gospel.icon).kjbFont(10) }
                    .listRowInsets(EdgeInsets(top: 1, leading: 8, bottom: 1, trailing: 8))
                NavigationLink(value: Route.search) { Label("Search", systemImage: Route.search.icon).kjbFont(10) }
                    .listRowInsets(EdgeInsets(top: 1, leading: 8, bottom: 1, trailing: 8))
                NavigationLink(value: Route.settings) { Label("Font", systemImage: "textformat.size").kjbFont(10) }
                    .listRowInsets(EdgeInsets(top: 1, leading: 8, bottom: 1, trailing: 8))
                NavigationLink(value: Route.about) { Label("About", systemImage: Route.about.icon).kjbFont(10) }
                    .listRowInsets(EdgeInsets(top: 1, leading: 8, bottom: 1, trailing: 8))
                NavigationLink(value: Route.resources) { Label("Resources", systemImage: Route.resources.icon).kjbFont(10) }
                    .listRowInsets(EdgeInsets(top: 1, leading: 8, bottom: 1, trailing: 8))

                // Deliberate blank row separates the menu from the book list.
                Color.clear.frame(height: 10)
                    .listRowInsets(EdgeInsets(top: 2, leading: 0, bottom: 2, trailing: 0))
                    .listRowBackground(Color.clear).listRowSeparator(.hidden).accessibilityHidden(true)

                Button { openOld.toggle() } label: {
                    HStack { Image(systemName: "books.vertical.fill").foregroundStyle(Color.teal); Text("Old Testament").kjbFont(10, bold: true); Spacer(minLength: 0); Image(systemName: openOld ? "chevron.down" : "chevron.right").foregroundStyle(Color.orange) }
                }.buttonStyle(.plain).listRowInsets(EdgeInsets(top: 1, leading: 8, bottom: 1, trailing: 8))
                if openOld {
                    NavigationLink(value: TitleTarget.testament("old")) { Text("Title Page").kjbFont(10) }
                        .listRowInsets(EdgeInsets(top: 0, leading: 14, bottom: 0, trailing: 8))
                    ForEach(store.books.filter { $0.ot }) { book in
                        NavigationLink(value: book) { Text(book.name).kjbFont(10) }
                            .listRowInsets(EdgeInsets(top: 0, leading: 14, bottom: 0, trailing: 8))
                    }
                }
                Button { openNew.toggle() } label: {
                    HStack { Image(systemName: "book.fill").foregroundStyle(Color.indigo); Text("New Testament").kjbFont(10, bold: true); Spacer(minLength: 0); Image(systemName: openNew ? "chevron.down" : "chevron.right").foregroundStyle(Color.orange) }
                }.buttonStyle(.plain).listRowInsets(EdgeInsets(top: 1, leading: 8, bottom: 1, trailing: 8))
                if openNew {
                    NavigationLink(value: TitleTarget.testament("new")) { Text("Title Page").kjbFont(10) }
                        .listRowInsets(EdgeInsets(top: 0, leading: 14, bottom: 0, trailing: 8))
                    ForEach(store.books.filter { !$0.ot }) { book in
                        NavigationLink(value: book) { Text(book.name).kjbFont(10) }
                            .listRowInsets(EdgeInsets(top: 0, leading: 14, bottom: 0, trailing: 8))
                    }
                }

            .toolbar {
                // Keep the page's Jump to Top control on the trailing side.
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        withAnimation(.easeInOut(duration: 0.3)) {
                            proxy.scrollTo("contentsTop", anchor: .top)
                        }
                    } label: {
                        Label("Top", systemImage: "arrow.up")
                    }
                    .accessibilityLabel("Jump to top of contents")
                    .disabled(speech.playing)
                }
            }
        }
        .routeTitle(.contents)
    }
}
