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
        case .saved: return "bookmark"
        case .gospel: return "heart"
        case .resources: return "books.vertical"
        case .about: return "info.circle"
        case .settings: return "gearshape"
        }
    }
}

struct RootView: View {
    @EnvironmentObject var store: BibleStore
    @State private var path = NavigationPath()
    @State private var started = false

    var body: some View {
        NavigationStack(path: $path) {
            List {
                if let last = store.last {
                    NavigationLink(value: last) {
                        Label {
                            VStack(alignment: .leading, spacing: 1) {
                                Text("Read").font(.headline)
                                Text(store.reference(last.abbr, last.chapter))
                                    .font(.footnote).foregroundStyle(.secondary)
                            }
                        } icon: { Image(systemName: "book") }
                    }
                } else {
                    NavigationLink(value: Place(abbr: "GEN", chapter: 1)) {
                        Label("Read", systemImage: "book")
                    }
                }
                ForEach(Route.allCases, id: \.self) { route in
                    NavigationLink(value: route) {
                        Label(route.title, systemImage: route.icon)
                    }
                }
            }
            .navigationTitle("KJB Reader")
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
        .onAppear {
            // Reopen on the chapter that was being read, as the phone app does.
            guard !started else { return }
            started = true
            if let last = store.last { path.append(last) }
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
    private let columns = [GridItem(.adaptive(minimum: 38), spacing: 6)]

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                NavigationLink(value: TitleTarget.book(book.abbr)) {
                    Label("Title Page", systemImage: "book.closed")
                        .font(.footnote)
                }
                .buttonStyle(.bordered)
                LazyVGrid(columns: columns, spacing: 6) {
                ForEach(1...max(book.chapters, 1), id: \.self) { chapter in
                    NavigationLink(value: Place(abbr: book.abbr, chapter: chapter)) {
                        Text("\(chapter)")
                            .font(.footnote.weight(.semibold))
                            .frame(maxWidth: .infinity, minHeight: 34)
                    }
                    .buttonStyle(.bordered)
                }
                }
                .padding(.horizontal, 4)
            }
        }
        .navigationTitle(book.name)
    }
}
