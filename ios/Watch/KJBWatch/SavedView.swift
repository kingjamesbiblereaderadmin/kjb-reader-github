import SwiftUI

struct SavedView: View {
    @EnvironmentObject var speech: SpeechController
    @EnvironmentObject var store: BibleStore
    @Environment(\.readerFace) private var face
    @Environment(\.readerScale) private var scale

    var body: some View {
        ScrollViewReader { proxy in
        List {
            Section {
            if store.saved.isEmpty {
                Text("Saved verses appear here with their highlight colours.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            ForEach(store.saved) { item in
                NavigationLink(value: Place(abbr: item.abbr, chapter: item.chapter, verse: item.verse)) {
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 5) {
                            // Owner 2026-12-04: every saved verse carries the
                            // same dot, filled with its highlight colour when it
                            // has one, so the list reads evenly instead of only
                            // the coloured verse having a mark.
                            Circle()
                                .fill(item.mark?.color ?? Color.clear)
                                .overlay(Circle().strokeBorder(item.mark == nil ? Color.secondary.opacity(0.5) : Color.clear))
                                .frame(width: 9, height: 9)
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
            .id("pageTop")
        }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    withAnimation(.easeInOut(duration: 0.3)) {
                        proxy.scrollTo("pageTop", anchor: .top)
                    }
                } label: {
                    Label("Top", systemImage: "arrow.up")
                }
                .accessibilityLabel("Jump to top of saved verses")
                    .disabled(speech.playing)
            }
        }
        }
        .routeTitle(.saved)
    }
}
