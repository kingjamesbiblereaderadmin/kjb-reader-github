import SwiftUI

/// Chapter selector opened after a book is chosen from Contents.
/// Uses the native navigation stack so Back returns to the same book list.
struct ChapterGrid: View {
    @EnvironmentObject var speech: SpeechController
    let book: BookInfo

    private let columns = [
        GridItem(.flexible(), spacing: 8),
        GridItem(.flexible(), spacing: 8),
        GridItem(.flexible(), spacing: 8),
        GridItem(.flexible(), spacing: 8)
    ]

    var body: some View {
        ScrollViewReader { proxy in
        ScrollView {
            VStack(spacing: 8) {
                Text(book.fullName)
                    .id("pageTop")
                    .kjbFont(13, bold: true)
                    .foregroundColor(book.ot ? .orange : .pink)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 8)
                    .padding(.top, 8)

                LazyVGrid(columns: columns, spacing: 9) {
                ForEach(1...max(book.chapters, 1), id: \.self) { chapter in
                    NavigationLink(value: Place(abbr: book.abbr, chapter: chapter)) {
                        Text("\(chapter)")
                            .kjbFont(13, bold: true)
                            .foregroundStyle(.primary)
                            .frame(maxWidth: .infinity)
                            .frame(height: 38)
                            .background(Color.accentColor.opacity(0.14), in: RoundedRectangle(cornerRadius: 10))
                            .contentShape(RoundedRectangle(cornerRadius: 10))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Chapter \(chapter)")
                    .id("chapter-\(chapter)")
                }
                }
                .padding(.horizontal, 8)
            }
            .padding(.vertical, 8)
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
                .accessibilityLabel("Jump to top of chapters")
                    .disabled(speech.playing)
            }
        }
        }
        // Keep the full title in the scrolling page body, clear of the
        // navigation buttons and clock.
        .navigationTitle("")
    }
}
