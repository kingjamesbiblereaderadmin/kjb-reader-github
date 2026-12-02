import SwiftUI

struct GospelView: View {
    @EnvironmentObject var store: BibleStore

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                ForEach(Array(store.gospel.enumerated()), id: \.offset) { index, block in
                    if index > 0 { Divider() }
                    Text(block)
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

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                Text("KJB Reader").font(.headline)
                Text("The King James Bible, Pure Cambridge Edition, to read and hear on your wrist. Your place, saved verses and highlights stay on this watch.")
                    .font(.footnote)
                Text("kingjamesbiblereader.com").font(.caption).foregroundColor(.accentColor)
                Text("Version \(version)").font(.caption2).foregroundStyle(.secondary)
            }
            .padding(.horizontal, 2)
        }
        .navigationTitle("About")
    }
}

struct SettingsView: View {
    @AppStorage(Pref.fontStep) private var fontStep = 0
    @AppStorage(Pref.serif) private var serif = true
    @AppStorage(Pref.numbers) private var numbers = true
    @AppStorage(Pref.speed) private var speed = 5

    var body: some View {
        List {
            Section("Text") {
                Stepper("Size \(fontStep + 3)", value: $fontStep, in: -2...6)
                Toggle("Serif font", isOn: $serif)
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
