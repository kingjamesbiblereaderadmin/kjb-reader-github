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

    func openFromHome<Destination: Hashable>(_ destination: Destination) {
        var transaction = Transaction(animation: nil)
        transaction.disablesAnimations = true
        withTransaction(transaction) { path.append(destination) }
    }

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

/// Show touch-down immediately while native buttons handle release and scroll cancellation.
struct WatchPressStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isEnabled) private var enabled

    func makeBody(configuration: Configuration) -> some View {
        let pressed = enabled && configuration.isPressed
        return configuration.label
            .scaleEffect(pressed && !reduceMotion ? 0.96 : 1)
            .opacity(enabled ? (pressed ? 0.72 : 1) : 0.4)
            .animation(pressed || reduceMotion ? nil : .easeOut(duration: 0.06),
                       value: pressed)
            .contentShape(Rectangle())
    }
}

/// Keep the release visible even when the destination opens without animation.
private struct HomeCardButton<Label: View>: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var activated = false
    @State private var compressed = false
    var opensImmediately = false
    let action: () -> Void
    @ViewBuilder let label: () -> Label

    var body: some View {
        Button {
            guard !activated else { return }
            if opensImmediately { action(); return }
            compressed = true
            activated = true
        } label: {
            label()
                .scaleEffect(compressed && !reduceMotion ? 0.92 : 1)
                .opacity(compressed ? 0.65 : 1)
                .contentShape(Rectangle())
        }
        .buttonStyle(WatchPressStyle())
        .task(id: activated) {
            guard activated else { return }
            do {
                try await Task.sleep(for: .milliseconds(25))
                withAnimation(.easeOut(duration: 0.055)) { compressed = false }
                try await Task.sleep(for: .milliseconds(55))
            } catch { return }
            activated = false
            action()
        }
        .onDisappear {
            compressed = false
            activated = false
        }
    }
}

struct RootView: View {
    @Environment(\.readerScale) private var readerScale
    private var uiScale: CGFloat { ReaderType.controlScale(readerScale) }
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
                    HomeCardButton { nav.openFromHome(Route.about) } label: {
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
            HomeCardButton {
                // The card displays a chapter, so its destination must be
                // that same chapter, never a previously visited title page.
                if !lastTitlePage.isEmpty { lastTitlePage = "" }
                if nav.carryOn { nav.carryOn = false }
                if nav.handover { nav.handover = false }
                nav.openFromHome(resume)
            } label: {
                continueCardLabel
            }
        }
        .tint(.yellow)
    }

    private var continueCardLabel: some View {
            HStack(spacing: 7) {
                Image(systemName: "book.fill")
                    .font(.system(size: 16 * uiScale, weight: .semibold))
                    // Palette rendering with both layers orange prevents the
                    // Watch list/button environment from muting it to grey.
                    .symbolRenderingMode(.palette)
                    .foregroundStyle(Color.yellow, Color.yellow)
                    .foregroundColor(.yellow)
                    .frame(width: 20 * uiScale)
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
                    .font(.system(size: 10 * uiScale, weight: .semibold))
                    .foregroundStyle(.secondary)
            }
            .padding(.horizontal, 7)
            .padding(.vertical, 6 * uiScale)
            .frame(maxWidth: .infinity)
            .background(
                RoundedRectangle(cornerRadius: 10, style: .continuous)
                    .fill(Color.gray.opacity(0.22))
            )
        }

    private func tileLabel(_ route: Route) -> some View {
        VStack(spacing: 3 * uiScale) {
            Image(systemName: route.icon)
                .font(.system(size: 15 * uiScale, weight: .semibold))
                .foregroundStyle(route.tint)
            Text(route.title)
                .kjbFont(10, bold: true)
                .foregroundColor(route.tint)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity)
        .frame(height: 48 * uiScale)
        .background(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .fill(Color.gray.opacity(0.22))
        )
        .accessibilityElement(children: .combine)
        .accessibilityLabel(route.title)
    }

    private var tileGrid: some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 6 * uiScale), GridItem(.flexible(), spacing: 6 * uiScale)], spacing: 6 * uiScale) {
            ForEach(tiles, id: \.self) { route in
                HomeCardButton(opensImmediately: route == .search) {
                    nav.openFromHome(route)
                } label: {
                    tileLabel(route)
                }
            }
        }
    }
}

struct ContentsView: View {
    @Environment(\.readerScale) private var readerScale
    private var uiScale: CGFloat { ReaderType.controlScale(readerScale) }
    @EnvironmentObject var speech: SpeechController
    @EnvironmentObject var store: BibleStore
    @EnvironmentObject private var nav: Nav
    // Owner 2026-12-04: the testaments start closed, so the page is two buttons
    // and a way back rather than a wall of sixty-six names.
    @State private var openOld = false
    @State private var openNew = false

    var body: some View {
        ScrollViewReader { proxy in
            List {
                // Main Menu is a normal Contents row, matching the
                // Old/New Testament rows. The native Back arrow stays in the
                // navigation bar and continues to pop to the previous page.
                Button {
                    nav.home()
                } label: {
                    HStack {
                        Image(systemName: "house.fill")
                            .symbolRenderingMode(.monochrome)
                            .foregroundStyle(Color.gray)
                        Text("Main Menu")
                            .kjbFont(11, bold: true)
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.right")
                            .foregroundStyle(Color.orange)
                    }
                }
                .buttonStyle(WatchPressStyle())
                .padding(.vertical, 3 * uiScale)
                .id("contentsTop")

                // The testaments open and close with a button of their own.
                Button { openOld.toggle() } label: {
                HStack {
                    Image(systemName: "books.vertical.fill")
                        .symbolRenderingMode(.monochrome)
                        .foregroundStyle(Color.teal)
                    Text("Old Testament")
                        .kjbFont(11, bold: true)
                    Spacer(minLength: 0)
                    Image(systemName: openOld ? "chevron.down" : "chevron.right")
                        .foregroundStyle(Color.orange)
                }
            }
            .buttonStyle(WatchPressStyle())
            .padding(.vertical, 3 * uiScale)

            if openOld {
                NavigationLink("Title Page", value: TitleTarget.testament("old"))
                    .kjbFont(11)
                    .padding(.vertical, 3 * uiScale)
                ForEach(store.books.filter { $0.ot }) { book in
                    NavigationLink(book.name, value: book)
                        .kjbFont(11)
                    .padding(.vertical, 3 * uiScale)
                }
            }

            Button { openNew.toggle() } label: {
                HStack {
                    Image(systemName: "book.fill")
                        .symbolRenderingMode(.palette)
                        .foregroundStyle(Color.indigo)
                    Text("New Testament")
                        .kjbFont(11, bold: true)
                    Spacer(minLength: 0)
                    Image(systemName: openNew ? "chevron.down" : "chevron.right")
                        .foregroundStyle(Color.orange)
                }
            }
            .buttonStyle(WatchPressStyle())
            .padding(.vertical, 3 * uiScale)

            if openNew {
                NavigationLink("Title Page", value: TitleTarget.testament("new"))
                    .kjbFont(11)
                    .padding(.vertical, 3 * uiScale)
                ForEach(store.books.filter { !$0.ot }) { book in
                    NavigationLink(book.name, value: book)
                        .kjbFont(11)
                    .padding(.vertical, 3 * uiScale)
                }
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
