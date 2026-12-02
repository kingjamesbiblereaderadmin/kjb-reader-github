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
    private let items: [(String, String, String)] = [
        ("KJBI.org", "Free online Bible college", "kjbi.org"),
        ("KJB Defence", "Materials on the King James Bible and modern versions", "kingjamesbiblereader.com/kjb-defence"),
        ("Español", "Recursos bíblicos en español", "kingjamesbiblereader.com/espanol"),
        ("Discord", "The KJB Reader community and bot", "kingjamesbiblereader.com/discord"),
        ("Contact", "Questions or feedback", "kingjamesbiblereader@outlook.sg"),
    ]

    var body: some View {
        List {
            ForEach(items, id: \.0) { item in
                VStack(alignment: .leading, spacing: 2) {
                    Text(item.0).font(.headline)
                    Text(item.1).font(.footnote).foregroundStyle(.secondary)
                    Text(item.2).font(.caption2).foregroundColor(.accentColor)
                }
            }
            Text("Open these on your iPhone or computer.")
                .font(.caption2).foregroundStyle(.secondary)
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
