import SwiftUI

struct GospelView: View {
    @EnvironmentObject var store: BibleStore
    @AppStorage(Pref.fontStep) private var fontStep = 0
    @AppStorage(Pref.face) private var faceRaw = ""

    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }
    private var scale: CGFloat { ReaderType.scale(fontStep) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                ForEach(Array(store.gospel.enumerated()), id: \.offset) { index, block in
                    if index > 0 { Divider() }
                    // Owner 2026-12-04: the supplied words stay italic.
                    Text(AttributedString.verse(block, size: 13 * scale, face: face))
                        .font(.system(size: 14, design: .serif))
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.horizontal, 2)
        }
        .navigationTitle("Gospel")
    }
}

struct ResourcesView: View {
    /// The phone's Resources page, in the same order. Every row opens its link:
    /// watchOS can hand a URL to the paired iPhone or to Safari.
    private let items: [(String, String, String)] = [
        ("KJBI.org", "Free online Bible college", "https://kjbi.org"),
        ("KJB Defence", "Materials on the King James Bible and modern versions", "https://kingjamesbiblereader.com/kjb-defence"),
        ("KJB SidePanel", "The browser extension for any web page", "https://chromewebstore.google.com/detail/kjb-reader-sidepanel/gbnipepkpenjgdpjfepgcgddmgbofmah"),
        ("Bible Resources (Español)", "Recursos bíblicos en español", "https://kingjamesbiblereader.com/espanol"),
        ("Discord", "The KJB Reader community and bot", "https://kingjamesbiblereader.com/discord"),
        ("YouTube", "Preaching and teaching", "https://youtube.com/@shawnr325av"),
        ("Rumble", "Preaching and teaching", "https://rumble.com/user/Godisgracious1031"),
        ("TikTok", "Short videos", "https://www.tiktok.com/@svdbyfaithinr325av"),
        ("Instagram", "Short videos", "https://www.instagram.com/svdbyfaithinhisbloodr325av/"),
        ("Linktree", "Every link in one place", "https://linktr.ee/shawnr325av"),
        ("Email", "Questions or feedback", "mailto:kingjamesbiblereader@outlook.sg"),
    ]

    var body: some View {
        List {
            ForEach(items, id: \.0) { item in
                if let url = URL(string: item.2) {
                    Link(destination: url) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.0).font(.headline)
                            Text(item.1).font(.footnote).foregroundStyle(.secondary)
                            Text(item.2.replacingOccurrences(of: "mailto:", with: ""))
                                .font(.system(size: 10))
                                .foregroundColor(.accentColor)
                                .lineLimit(1)
                        }
                    }
                }
            }
        }
        .navigationTitle("Resources")
    }
}

struct AboutView: View {
    private var version: String {
        let info = Bundle.main.infoDictionary
        let short = info?["CFBundleShortVersionString"] as? String ?? "1.0"
        let build = info?["CFBundleVersion"] as? String ?? "1"
        return "\(short) (\(build))"
    }

    /// Owner 2026-12-04: the same attribution the other platforms carry.
    private let credits: [(String, String)] = [
        ("Bible text", "The King James Bible, Pure Cambridge Edition, from our authoritative PCE source document: 66 books, 1,189 chapters, 31,102 verses, with italics and paragraph marks as printed."),
        ("Verification", "Verified word-for-word, verse-by-verse, against an independent PCE reference text."),
        ("Printing", "Italics as they appear in print, pilcrows kept, and small-caps LORD and GOD intact."),
        ("Website", "kingjamesbiblereader.com"),
        ("Licensing", "The King James Bible and the Pure Cambridge Edition text are public domain, reproduced unaltered. The name Pure Cambridge Edition is used descriptively, to identify the text edition this app reproduces, and no claim is made to it."),
        ("UK licensing", "In the United Kingdom the Authorized Version is Crown copyright, printed under Letters Patent with Cambridge University Press as the King's Printer. This app reproduces the Pure Cambridge Edition text, which is freely available, and copies no Cambridge printed edition."),
        ("Permissions", "None asked for: no microphone, camera, location, contacts, tracking or account."),
        ("Voice", "Reading aloud is powered by the built-in Apple Watch system voice; no audio is recorded or sent."),
        ("Offline", "The text is built in, so reading works with no connection."),
        ("Typefaces", "Serif, Sans, OpenDyslexic and Atkinson Hyperlegible. The two accessibility faces are built in and work offline, used under the SIL Open Font License."),
        ("Trademarks", "Apple Watch and watchOS are trademarks of Apple Inc. Apple, the Apple logo, App Store, iOS and macOS are trademarks of Apple Inc., registered in the U.S. and other countries. Used only to say what this app runs on; King James Bible Reader is not affiliated with or endorsed by Apple."),
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 7) {
                Text("KJB Reader")
                    .font(.system(size: 13, weight: .semibold, design: .serif))
                    .frame(maxWidth: .infinity)
                ForEach(credits, id: \.0) { item in
                    Text(item.0.uppercased())
                        .font(.system(size: 8, weight: .semibold))
                        .foregroundStyle(.secondary)
                    Text(item.1)
                        .font(.system(size: 10))
                        .fixedSize(horizontal: false, vertical: true)
                }
                // Owner 2026-12-04: where to send feedback and report an issue.
                Link(destination: URL(string: "mailto:kingjamesbiblereader@outlook.sg")!) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("CONTACT")
                            .font(.system(size: 8, weight: .semibold))
                            .foregroundStyle(.secondary)
                        Text("Feedback and issues: kingjamesbiblereader@outlook.sg")
                            .font(.system(size: 10))
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                Text("MORE")
                    .font(.system(size: 8, weight: .semibold))
                    .foregroundStyle(.secondary)
                Text("The full app, with every feature: kingjamesbiblereader.com/download")
                    .font(.system(size: 10))
                    .fixedSize(horizontal: false, vertical: true)
                Text("Version \(version)")
                    .font(.system(size: 9))
                    .foregroundStyle(.secondary)
                    .padding(.top, 2)
            }
            .padding(.horizontal, 2)
        }
        .navigationTitle("About")
    }
}

struct SettingsView: View {
    @AppStorage(Pref.fontStep) private var fontStep = 0
    // Owner 2026-12-04: Serif, Sans, OpenDyslexic or Atkinson Hyperlegible.
    @AppStorage(Pref.face) private var faceRaw = ""
    @AppStorage(Pref.numbers) private var numbers = true
    @AppStorage(Pref.speed) private var speed = 5

    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }
    private var faceBinding: Binding<String> {
        Binding(get: { face.rawValue }, set: { faceRaw = $0 })
    }

    var body: some View {
        List {
            Section("Text") {
                Stepper("Size \(fontStep + 3)", value: $fontStep, in: -2...6)
                Picker("Typeface", selection: faceBinding) {
                    ForEach(ReaderFont.allCases) { option in
                        Text(option.label).tag(option.rawValue)
                    }
                }
                Text(face.note).font(.caption2).foregroundStyle(.secondary)
                Toggle("Verse numbers", isOn: $numbers)
            }
            Section("Listen") {
                Stepper("Speed \(speed)", value: $speed, in: 1...9)
            }
            Text("Reading aloud uses the watch's voice. Connect Bluetooth headphones to hear it.")
                .font(.caption2).foregroundStyle(.secondary)
        }
        .navigationTitle("Settings")
    }
}
