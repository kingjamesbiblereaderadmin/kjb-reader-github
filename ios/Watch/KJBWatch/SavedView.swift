import SwiftUI

struct SavedView: View {
    @EnvironmentObject var store: BibleStore

    var body: some View {
        List {
            if store.saved.isEmpty {
                Text("Tap a verse while reading to save or highlight it.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            ForEach(store.saved) { item in
                NavigationLink(value: Place(abbr: item.abbr, chapter: item.chapter, verse: item.verse)) {
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 5) {
                            if let mark = item.mark { Circle().fill(mark.color).frame(width: 9, height: 9) }
                            Text(store.reference(item.abbr, item.chapter, item.verse))
                                .font(.footnote.weight(.semibold)).foregroundColor(.red)
                        }
                        Text(store.text(of: item)).font(.footnote).lineLimit(3)
                    }
                }
            }
            .onDelete { store.remove(at: $0) }
        }
        .navigationTitle("Saved")
    }
}
