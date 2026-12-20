import SwiftUI

/// Chapter selector opened after a book is chosen from Contents.
/// Uses the native navigation stack so Back returns to the same book list.
struct ChapterGrid: View {
    @EnvironmentObject var speech: SpeechController
    let book: BookInfo
    @Environment(\.readerScale) private var readerScale
    private var uiScale: CGFloat { ReaderType.controlScale(readerScale) }

    private var columns: [GridItem] { [
        GridItem(.flexible(), spacing: 8 * uiScale),
        GridItem(.flexible(), spacing: 8 * uiScale),
        GridItem(.flexible(), spacing: 8 * uiScale),
        GridItem(.flexible(), spacing: 8 * uiScale)
    ] }

    var body: some View {
        VStack(spacing: 0) {
            // Keep the full book name anchored above the independently
            // scrolling chapter grid.
            Text(book.fullName)
                .id("pageTop")
                .kjbFont(13, bold: true)
                .foregroundStyle(.primary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 8)
                .padding(.vertical, 8 * uiScale)

            ScrollViewReader { proxy in
                ScrollView {
                    LazyVGrid(columns: columns, spacing: 9 * uiScale) {
                        ForEach(1...max(book.chapters, 1), id: \.self) { chapter in
                            NavigationLink(value: Place(abbr: book.abbr, chapter: chapter)) {
                                Text("\(chapter)")
                                    .kjbFont(13, bold: true)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.65)
                                    .foregroundStyle(.primary)
                                    .frame(maxWidth: .infinity)
                                    .frame(height: max(38, 38 * uiScale))
                                    .background(Color.accentColor.opacity(0.14), in: RoundedRectangle(cornerRadius: 10))
                                    .contentShape(RoundedRectangle(cornerRadius: 10))
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Chapter \(chapter)")
                            .id("chapter-\(chapter)")
                        }
                    }
                    .padding(.horizontal, 8)
                    .padding(.vertical, 8 * uiScale)
                }
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button {
                            withAnimation(.easeInOut(duration: 0.3)) {
                                proxy.scrollTo("chapter-1", anchor: .top)
                            }
                        } label: {
                            Label("Top", systemImage: "arrow.up")
                        }
                        .accessibilityLabel("Jump to top of chapters")
                        .disabled(speech.playing)
                    }
                }
            }
        }
        .navigationTitle("")
    }
}
