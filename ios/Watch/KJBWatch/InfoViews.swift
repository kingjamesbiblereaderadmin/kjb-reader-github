import SwiftUI

struct GospelView: View {
    @EnvironmentObject var speech: SpeechController
    @EnvironmentObject var store: BibleStore
    @AppStorage(Pref.fontStep) private var fontStep = 0
    @AppStorage(Pref.face) private var faceRaw = ""

    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }
    private var scale: CGFloat { ReaderType.scale(fontStep) }

    /// Owner 2026-12-04: the addresses the phone shows, as buttons rather than
    /// bare text.
    private let links: [(String, String)] = [
        ("The full gospel page", "https://kingjamesbiblereader.com/gospel"),
        ("The teaching playlist", "https://youtube.com/playlist?list=PLNGhZnJavRf3f2_NI79j5GigC6xK5_YYq"),
    ]

    var body: some View {
        ScrollViewReader { proxy in
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                ForEach(Array(store.gospel.enumerated()), id: \.offset) { index, block in
                    if index > 0 { Divider() }
                    // Owner 2026-12-04: the supplied words stay italic.
                    Text(AttributedString.verse(block, size: 13 * scale, face: face))
                        .fixedSize(horizontal: false, vertical: true)
                }

                Divider()
                Text("More").kjbFont(10, bold: true)
                ForEach(links, id: \.0) { item in
                    if let url = URL(string: item.1) {
                        Link(destination: url) {
                            Label(item.0, systemImage: "play.rectangle.fill")
                                .kjbFont(10)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .buttonStyle(.bordered)
                    }
                }
            }
            .padding(.horizontal, 2)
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
                .accessibilityLabel("Jump to top of Gospel")
                    .disabled(speech.playing)
            }
        }
        }
        .routeTitle(.gospel)
    }
}

struct ResourcesView: View {
    @EnvironmentObject var speech: SpeechController
    /// Owner 2026-12-04: every resource the phone lists, in the phone's own
    /// categories, with the full verified preacher list. Each row opens its
    /// address as a button, since watchOS can hand a URL to the paired iPhone.
    private let sections: [(String, [(String, String, String)])] = [
        ("Verified KJB preachers", [
            ("Robert Breaker", "KJB missionary evangelist, rightly dividing the word of truth. Also preaches in Spanish.", "youtube.com/@Robertbreaker3 · instagram.com/robertbreaker3 · tiktok.com/@robertbreaker3 · x.com/Robert_Breaker · facebook.com/thecloudchurch.org · thecloudchurch.org · laiglesiadelanube.com · spanishbibleissue.com"),
            ("Robert Potthoff", "Big Red Preacher, KJB soul winner.", "facebook.com/people/Mission-1611/61570948244190 · instagram.com/big_red_preacher · tiktok.com/@bigredpreacher87 · mission1611.com"),
            ("Ryan Poff", "Seed of Hope Church, KJB pastor and preacher.", "seedofhopechurch.org · youtube.com/@ryan_poff · tiktok.com/@ryan_sohc · m.facebook.com/profile.php?id=61590619977678"),
            ("Skyler (AV1611 Ministry)", "AV1611 Ministry, KJB defence and preaching.", "youtube.com/@av1611ministries"),
            ("Crown of Thorns", "KJB preaching ministry on YouTube.", "youtube.com/@CrownOfThorns"),
            ("Paul Johnson", "Biblical Salvation, KJB preaching and Bible teaching.", "tiktok.com/@pauljohnson9632 · youtube.com/@biblicalsalvation"),
            ("CPR Missions", "Church Planting and Revival Missions, soul winning and church planting.", "youtube.com/channel/UCWBR5DmAi2XPMFRtb-wqHwg · tiktok.com/@cprmissions · facebook.com/CPRmission · instagram.com/cprmissions"),
            ("James Bray", "KJB preacher and Bible teacher.", "youtube.com/@jamesbrayall3 · tiktok.com/@james.brayall.iii7"),
            ("Evangelist Joshua Michael", "Bible Believer AV1611 Gospel, KJB evangelist and preacher.", "youtube.com/@biblebeliever1611avgospel · tiktok.com/@biblebelieverav1611 · instagram.com/evan.gelistjoshuamichael · facebook.com/share/19fDBL25qe"),
            ("Zach Pina", "Faith in the Blood, KJB preacher.", "youtube.com/@FaithintheBlood777 · instagram.com/zach.pina · tiktok.com/@zachpina0"),
            ("Pastor Jim Hunsucker", "KJB pastor and preacher.", "youtube.com/@PastorJimHunsucker · tiktok.com/@jimhunsucker · facebook.com/profile.php?id=100088127371765"),
        ]),
        ("Bible study", [
            ("KJBI.org", "Free online Bible college", "kjbi.org"),
            ("KJB Defence", "Materials on the King James Bible and modern versions", "kingjamesbiblereader.com/kjb-defence"),
        ]),
        ("Tools", [
            ("KJB SidePanel", "The browser extension for any web page", "chromewebstore.google.com/detail/kjb-reader-sidepanel"),
            ("Linktree", "Every link in one place", "linktr.ee/shawnr325av"),
        ]),
        ("Community", [
            ("Discord", "The KJB Reader community and bot", "kingjamesbiblereader.com/discord"),
            ("Email", "Questions or feedback", "mailto:kingjamesbiblereader@outlook.sg"),
        ]),
        ("Watch and listen", [
            ("YouTube", "Preaching and teaching", "youtube.com/@shawnr325av"),
            ("Rumble", "Preaching and teaching", "rumble.com/user/Godisgracious1031"),
            ("TikTok", "Short videos", "tiktok.com/@svdbyfaithinr325av"),
            ("Instagram", "Short videos", "instagram.com/svdbyfaithinhisbloodr325av"),
        ]),
        ("Ministry", [
            ("God is Gracious 1031 Ministries", "Ministry website", "godisgracious1031ministriescom.odoo.com"),
        ]),
        ("En español", [
            ("Recursos bíblicos", "Bible resources in Spanish", "kingjamesbiblereader.com/espanol"),
        ]),
    ]

    var body: some View {
        ScrollViewReader { proxy in
        List {
            ForEach(sections, id: \.0) { section in
                Section(section.0) {
                    ForEach(section.1, id: \.0) { item in
                        // Owner 2026-12-04: a preacher with several addresses
                        // lists every one, each opening on the paired iPhone,
                        // instead of only the first.
                        VStack(alignment: .leading, spacing: 1) {
                            Text(item.0).kjbFont(11, bold: true)
                            Text(item.1)
                                .kjbFont(9)
                                .foregroundStyle(.secondary)
                            ForEach(item.2.components(separatedBy: " · "), id: \.self) { link in
                                if let url = address(link) {
                                    Link(destination: url) {
                                        Text(link.replacingOccurrences(of: "mailto:", with: ""))
                                            .kjbFont(9)
                                            .foregroundColor(.accentColor)
                                    }
                                }
                            }
                        }
                    }
                }
                .id(section.0 == sections.first?.0 ? "pageTop" : section.0)
            }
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
                .accessibilityLabel("Jump to top of resources")
                    .disabled(speech.playing)
            }
        }
        }
        .routeTitle(.resources)
    }

    /// The address as a URL, adding https:// where the phone leaves it off.
    private func address(_ text: String) -> URL? {
        let trimmed = text.trimmingCharacters(in: .whitespaces)
        guard !trimmed.isEmpty else { return nil }
        if trimmed.hasPrefix("mailto:") { return URL(string: trimmed) }
        return URL(string: trimmed.hasPrefix("http") ? trimmed : "https://" + trimmed)
    }
}

struct AboutView: View {
    @EnvironmentObject var speech: SpeechController
    @EnvironmentObject private var nav: Nav
    /// Owner 2026-12-04: the version is the version, with no build number in
    /// brackets after it.
    private var version: String {
        Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0"
    }

    /// Owner 2026-12-04: the same attribution the other platforms carry.
    private let credits: [(String, String)] = [
        ("Bible text", "The King James Bible, Pure Cambridge Edition, from our authoritative PCE source document: 66 books, 1,189 chapters, 31,102 verses, with italics and paragraph marks as printed."),
        ("Verification", "Verified word-for-word, verse-by-verse, against an independent PCE reference text."),
        ("Printing", "Italics as they appear in print, pilcrows kept, and small-caps LORD and GOD intact."),
        ("Website", "kingjamesbiblereader.com"),
        ("Licensing", "The King James Bible and the Pure Cambridge Edition text are public domain, reproduced unaltered. The name Pure Cambridge Edition is used descriptively, to identify the text edition this app reproduces, and no claim is made to it."),
        ("UK licensing", "In the United Kingdom the King James Bible is Crown copyright, printed under Letters Patent with Cambridge University Press as the King's Printer. This app reproduces the Pure Cambridge Edition text, which is freely available, and copies no Cambridge printed edition."),
        ("Permissions", "None asked for: no microphone, camera, location, contacts, tracking or account."),
        ("Voice", "Reading aloud is powered by the built-in Apple Watch system voice; no audio is recorded or sent."),
        ("Offline", "The text is built in, so reading works with no connection."),
        ("Typefaces", "Serif, Sans, OpenDyslexic and Atkinson Hyperlegible. The two accessibility faces are built in and work offline, used under the SIL Open Font License."),
        ("Reading aloud", "Reading aloud uses the device's own voice, Apple's speech synthesis built into the device, not a recording. It is generally clear, but it is not always exact: some words, and especially the older names, may be said differently from how you would say them."),
        // Owner 2026-12-04: the website's privacy section for this app, word for
        // word, as the TV and Vision About pages carry their own.
        ("App User Policy", "The KJB Reader app for Apple Watch is a separate native app, and this section applies to it. It does not collect, share or sell any personal information. No account is needed, and there is no advertising or tracking. The Bible text and fonts are included in the app, so you can read offline. Your preferences, such as font, text size, listening speed, last search and reading position, are stored on your Apple Watch. Deleting the app removes them. Listen uses the speech voices provided by Apple Watch. Web addresses shown in the app lead to websites with their own privacy practices. Apple handles download and App Store account information under its own privacy policy."),
        ("Trademarks", "Apple Watch and watchOS are trademarks of Apple Inc. Apple, the Apple logo, App Store, iOS and macOS are trademarks of Apple Inc., registered in the U.S. and other countries. Used only to say what this app runs on; King James Bible Reader is not affiliated with or endorsed by Apple."),
    ]

    var body: some View {
        ScrollViewReader { proxy in
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                Text("KJB Reader")
                    .kjbFont(13, bold: true)
                    .frame(maxWidth: .infinity)
                ForEach(credits, id: \.0) { item in
                    Text(item.0.uppercased())
                        .kjbFont(9, bold: true)
                        .foregroundStyle(.secondary)
                    Text(item.1)
                        .kjbFont(10)
                        .fixedSize(horizontal: false, vertical: true)
                }
                // Owner 2026-12-04: feedback is a button, not a block of text.
                if let mail = URL(string: "mailto:kingjamesbiblereader@outlook.sg?subject=KJB%20Reader%20Apple%20Watch") {
                    Link(destination: mail) {
                        Label("Send feedback", systemImage: "envelope.fill")
                            .kjbFont(10, bold: true)
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .padding(.top, 4)
                }
                Text("MORE")
                    .kjbFont(9, bold: true)
                    .foregroundStyle(.secondary)
                    .padding(.top, 4)
                Text("The full app, with every feature: kingjamesbiblereader.com/download")
                    .kjbFont(10)
                    .fixedSize(horizontal: false, vertical: true)
                Text("Version \(version)")
                    .kjbFont(9)
                    .foregroundStyle(.secondary)
                    .padding(.top, 2)
            }
            .padding(.horizontal, 2)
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
                .accessibilityLabel("Jump to top of About")
                    .disabled(speech.playing)
            }
        }
        }
        .routeTitle(.about)
    }
}

struct SettingsView: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.readerScale) private var readerScale
    private var uiScale: CGFloat { ReaderType.controlScale(readerScale) }
    @EnvironmentObject var speech: SpeechController
    @AppStorage(Pref.fontStep) private var fontStep = 0
    // Owner 2026-12-04: Serif, Sans, OpenDyslexic or Atkinson Hyperlegible.
    @AppStorage(Pref.face) private var faceRaw = ""
    @AppStorage(Pref.speed) private var speed = 4
    @AppStorage(Pref.continueOn) private var continueOn = true

    private var face: ReaderFont { ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved }
    private var faceBinding: Binding<String> {
        Binding(get: { face.rawValue }, set: { faceRaw = $0 })
    }

    var body: some View {
        ScrollViewReader { proxy in
            List {
                Section {
                    Button { continueOn.toggle() } label: {
                        HStack(spacing: 8) {
                            Label("Continue to next chapter",
                                  systemImage: continueOn ? "play.rectangle.fill" : "play.rectangle")
                                .kjbFont(13, bold: true)
                                .fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 2)
                            Text(continueOn ? "On" : "Off")
                                .fixedSize()
                                .kjbFont(13, bold: true)
                                .foregroundStyle(continueOn ? Color.green : Color.secondary)
                        }
                        .padding(.vertical, 5)
                        .frame(maxWidth: .infinity, minHeight: max(48, 48 * uiScale))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Continue to next chapter")
                    .accessibilityValue(continueOn ? "On" : "Off")
                } header: {
                    sectionHeading("Reading", systemImage: "book")
                }
                .id("pageTop")

                Section {
                    VStack(spacing: 4 * uiScale) {
                        Label("App size \(fontStep + 3) of 9", systemImage: "textformat.size")
                            .labelStyle(.titleAndIcon)
                            .kjbFont(13, bold: true)
                            .frame(maxWidth: .infinity)
                        HStack(spacing: 10 * uiScale) {
                            Button { fontStep = max(-2, fontStep - 1) } label: {
                                Image(systemName: "minus")
                                    .frame(maxWidth: .infinity, minHeight: max(34, 34 * uiScale))
                            }
                            .disabled(fontStep <= -2)
                            .accessibilityLabel("Decrease app size")

                            Button { fontStep = min(6, fontStep + 1) } label: {
                                Image(systemName: "plus")
                                    .frame(maxWidth: .infinity, minHeight: max(34, 34 * uiScale))
                            }
                            .disabled(fontStep >= 6)
                            .accessibilityLabel("Increase app size")
                        }
                        .buttonStyle(.bordered)
                    }
                    .padding(.vertical, 3 * uiScale)

                    // The selected face's description is part of the picker
                    // label, not a separate list row.
                    Picker(selection: faceBinding) {
                        ForEach(ReaderFont.allCases) { option in
                            Text(option.label)
                                .font(option.font(13))
                                .tag(option.rawValue)
                        }
                    } label: {
                        VStack(alignment: .leading, spacing: 6) {
                            Label("Typeface", systemImage: "textformat")
                                .labelStyle(.titleAndIcon)
                                .kjbFont(13, bold: true)
                            ForEach(face.note.components(separatedBy: ", "), id: \.self) { point in
                                HStack(alignment: .firstTextBaseline, spacing: 5) {
                                    Text("•").accessibilityHidden(true)
                                    Text(point.prefix(1).uppercased() + String(point.dropFirst()))
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                            }
                                .kjbFont(11)
                                .foregroundStyle(.secondary)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(.vertical, 6)
                    }
                    .kjbFont(13)
                    .accessibilityHint(face.note)
                } header: {
                    sectionHeading("Text", systemImage: "textformat")
                }

                Section {
                    VStack(spacing: 4 * uiScale) {
                        Label("Speed \(min(4, max(1, speed)))", systemImage: "speedometer")
                            .labelStyle(.titleAndIcon)
                            .kjbFont(13, bold: true)
                            .frame(maxWidth: .infinity)
                        HStack(spacing: 10 * uiScale) {
                            Button { speed = max(1, min(4, speed) - 1) } label: {
                                Image(systemName: "minus")
                                    .frame(maxWidth: .infinity, minHeight: max(34, 34 * uiScale))
                            }
                            .disabled(speed <= 1)
                            .accessibilityLabel("Slower")

                            Button { speed = min(4, speed + 1) } label: {
                                Image(systemName: "plus")
                                    .frame(maxWidth: .infinity, minHeight: max(34, 34 * uiScale))
                            }
                            .disabled(speed >= 4)
                            .accessibilityLabel("Faster")
                        }
                        .buttonStyle(.bordered)
                    }
                    .padding(.vertical, 3 * uiScale)

                    Text("Reading aloud uses the watch's own voice, Apple's speech synthesis, not a recording, so a word or a name may not always be said as you would say it. Wear headphones to be able to listen better.")
                        .kjbFont(11)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.vertical, 8)
                } header: {
                    sectionHeading("Listen", systemImage: "headphones")
                }

                Section {
                    ReaderSettingsPreview(size: WatchReadingTypography.verseSize(fontStep, typeSize: typeSize), face: face)
                        .padding(.vertical, 10)
                } header: {
                    sectionHeading("Preview", systemImage: "eye")
                }
            }
            .scrollIndicators(.visible)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        withAnimation(.easeInOut(duration: 0.3)) {
                            proxy.scrollTo("pageTop", anchor: .top)
                        }
                    } label: {
                        Label("Top", systemImage: "arrow.up")
                    }
                    .accessibilityLabel("Jump to top of settings")
                    .disabled(speech.playing)
                }
            }
        }
        .routeTitle(.settings)
    }

    private func sectionHeading(_ title: String, systemImage: String) -> some View {
        Label(title, systemImage: systemImage)
            .labelStyle(.titleAndIcon)
            .kjbFont(13, bold: true)
            .foregroundStyle(.primary)
            .frame(maxWidth: .infinity, alignment: .center)
            .padding(.top, 12 * uiScale)
            .padding(.bottom, 6 * uiScale)
            .accessibilityAddTraits(.isHeader)
    }
}
