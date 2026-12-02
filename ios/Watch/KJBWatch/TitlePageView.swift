import SwiftUI

/// Which title page is on screen: one of the two testament pages, or a book's own.
enum TitleTarget: Hashable {
    case testament(String)   // "old" | "new"
    case book(String)        // abbr
}

/// The title pages the phone shows before a book: the testament's front matter
/// and the book's own page (testament label, full book name, chapter count and
/// the hairline rule). Text comes from frontmatter.json, so it stays word for
/// word with the phone.
struct TitlePageView: View {
    let target: TitleTarget
    @EnvironmentObject var store: BibleStore

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                switch target {
                case .testament(let key):
                    ForEach(Array(store.front.testamentLines(key).enumerated()), id: \.offset) { _, line in
                        Text(line)
                            .font(.system(size: line.count > 14 ? 11 : 14, design: .serif))
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                case .book(let abbr):
                    if let book = store.book(abbr) {
                        Text(book.ot ? "Old Testament" : "New Testament")
                            .font(.system(size: 9))
                            .tracking(2)
                            .textCase(.uppercase)
                            .foregroundStyle(.secondary)
                        Text(book.name)
                            .font(.system(size: 20, weight: .semibold, design: .serif))
                            .multilineTextAlignment(.center)
                            .fixedSize(horizontal: false, vertical: true)
                        Text("\(book.chapters) \(book.chapters == 1 ? "Chapter" : "Chapters")")
                            .font(.system(size: 11))
                            .foregroundStyle(.secondary)
                        Rectangle()
                            .fill(Color.accentColor)
                            .frame(width: 40, height: 1)
                            .padding(.top, 6)
                    }
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.horizontal, 6)
            .padding(.vertical, 12)
        }
        .navigationTitle("Title Page")
    }
}
