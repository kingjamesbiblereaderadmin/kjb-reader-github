import SwiftUI

struct ReaderView: View {
    @EnvironmentObject var store: BibleStore
    @State var place: Place
    @State private var verses: [Verse] = []

    init(place: Place) { _place = State(initialValue: place) }

    private var info: BookInfo? { store.book(place.abbr) }
    private var size: CGFloat { 15 + CGFloat(store.fontStep) * 2 }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    Color.clear.frame(height: 0).id("top")
                    ForEach(verses) { verse in
                        VStack(alignment: .leading, spacing: 2) {
                            if let heading = verse.h {
                                Text(heading.capitalized).font(.caption.italic()).foregroundStyle(.secondary)
                            }
                            (Text("\(verse.n) ").font(.system(size: size * 0.6, weight: .bold)).foregroundColor(.red)
                             + Text(verse.t).font(.system(size: size, design: .serif)))
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    HStack {
                        if store.neighbour(of: place, step: -1) != nil {
                            Button { move(-1, proxy) } label: { Image(systemName: "chevron.left") }
                        }
                        Spacer()
                        if store.neighbour(of: place, step: 1) != nil {
                            Button { move(1, proxy) } label: { Image(systemName: "chevron.right") }
                        }
                    }
                    .padding(.top, 8)
                }
                .padding(.horizontal, 2)
            }
        }
        .navigationTitle("\(info?.name ?? place.abbr) \(place.chapter)")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .bottomBar) {
                Button { store.fontStep = max(-2, store.fontStep - 1) } label: { Image(systemName: "textformat.size.smaller") }
                Button { store.fontStep = min(6, store.fontStep + 1) } label: { Image(systemName: "textformat.size.larger") }
            }
        }
        .onAppear { load() }
    }

    private func load() {
        verses = store.verses(place.abbr, chapter: place.chapter)
        store.last = place
    }

    private func move(_ step: Int, _ proxy: ScrollViewProxy) {
        guard let next = store.neighbour(of: place, step: step) else { return }
        place = next
        load()
        proxy.scrollTo("top", anchor: .top)
    }
}
