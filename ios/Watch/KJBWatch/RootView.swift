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

struct RootView: View {
    @EnvironmentObject var store: BibleStore
    @State private var path = NavigationPath()

    /// The pages shown as tiles, two to a row. About stays a small link at the
    /// foot of the screen so the tiles keep their size.
    private let tiles: [Route] = [.contents, .search, .saved, .gospel, .resources, .settings]

    private var resume: Place { store.last ?? Place(abbr: "GEN", chapter: 1) }

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(spacing: 8) {
                    heading
                    continueCard
                    tileGrid
                    NavigationLink(value: Route.about) {
                        Label(Route.about.title, systemImage: Route.about.icon)
                            .font(.system(size: 10))
                            .foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 4)
                    }
                    .buttonStyle(.plain)
                }
                .padding(.horizontal, 4)
                .padding(.bottom, 6)
            }
            .scrollIndicators(.hidden)
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: Route.self) { route in
                switch route {
                case .contents: ContentsView()
                case .search: SearchView()
                case .saved: SavedView()
                case .gospel: GospelView()
                case .resources: ResourcesView()
                case .about: AboutView()
                case .settings: SettingsView()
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
            Text("KJB Reader")
                .font(.system(size: 18, weight: .semibold, design: .serif))
                .multilineTextAlignment(.center)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 2)
        .padding(.bottom, 2)
    }

    /// The one thing a reader usually wants: carry on where they left off.
    private var continueCard: some View {
        NavigationLink(value: resume) {
            HStack(spacing: 7) {
                Image(systemName: "book.fill")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(.tint)
                    .frame(width: 20)
                VStack(alignment: .leading, spacing: 0) {
                    Text(store.last == nil ? "Start reading" : "Continue reading")
                        .font(.system(size: 9, weight: .semibold))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    Text(store.reference(resume.abbr, resume.chapter))
                        .font(.system(size: 13, weight: .semibold, design: .serif))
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
        .buttonStyle(.plain)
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
                            .font(.system(size: 10, weight: .medium))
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

    var body: some View {
        List {
            Section("Old Testament") {
                NavigationLink("Title Page", value: TitleTarget.testament("old"))
                ForEach(store.books.filter { $0.ot }) { book in
                    NavigationLink(book.name, value: book)
                }
            }
            Section("New Testament") {
                NavigationLink("Title Page", value: TitleTarget.testament("new"))
                ForEach(store.books.filter { !$0.ot }) { book in
                    NavigationLink(book.name, value: book)
                }
            }
        }
        .navigationTitle("Contents")
    }
}

struct ChapterGrid: View {
    let book: BookInfo
    private let columns = [GridItem(.adaptive(minimum: 34), spacing: 5)]

    var body: some View {
        ScrollView {
            VStack(spacing: 6) {
                // Owner 2026-12-04: the whole book name above the grid, so it is
                // not left to the navigation bar to shorten.
                Text(book.fullName)
                    .font(.system(size: 12, weight: .semibold, design: .serif))
                    .multilineTextAlignment(.center)
                    .lineLimit(3)
                    .minimumScaleFactor(0.5)
                    .frame(maxWidth: .infinity)
                NavigationLink(value: TitleTarget.book(book.abbr)) {
                    Label("Title Page", systemImage: "book.closed")
                        .font(.system(size: 10))
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                }
                .buttonStyle(.bordered)
                LazyVGrid(columns: columns, spacing: 5) {
                    ForEach(1...max(book.chapters, 1), id: \.self) { chapter in
                        NavigationLink(value: Place(abbr: book.abbr, chapter: chapter)) {
                            Text("\(chapter)")
                                .font(.system(size: 12, weight: .semibold))
                                .lineLimit(1)
                                .minimumScaleFactor(0.7)
                                .frame(maxWidth: .infinity, minHeight: 30)
                        }
                        .buttonStyle(.bordered)
                    }
                }
                .padding(.horizontal, 2)
            }
            .padding(.horizontal, 2)
        }
        .navigationTitle(book.name)
        .navigationBarTitleDisplayMode(.inline)
    }
}
