import SwiftUI

struct SavedView: View {
    @EnvironmentObject var store: BibleStore
    @Environment(\.readerFace) private var face
    @Environment(\.readerScale) private var scale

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
                        // Owner 2026-12-04: the saved verse is set as the
                        // reader sets it, supplied words in italic and no
                        // brackets, and it wraps to its whole length so
                        // nothing is clipped.
                        Text(AttributedString.verse(store.text(of: item),
                                                    size: 11 * scale, face: face))
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
            .onDelete { store.remove(at: $0) }
        }
        .navigationTitle("Saved")
    }
}
