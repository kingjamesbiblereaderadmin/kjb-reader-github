import SwiftUI

@main
struct KJBWatchApp: App {
    @StateObject private var store = BibleStore()
    @StateObject private var speech = SpeechController()
    @StateObject private var nav = Nav()
    // Owner 2026-12-04: the typeface and size chosen in Settings are handed to
    // every screen, so OpenDyslexic or larger words apply app-wide.
    @AppStorage(Pref.face) private var faceRaw = ""
    @AppStorage(Pref.fontStep) private var fontStep = 0

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .environmentObject(speech)
                .environmentObject(nav)
                .environment(\.readerFace, ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved)
                .environment(\.readerScale, ReaderType.scale(fontStep))
                .font((ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved).font(16 * ReaderType.scale(fontStep)))
        }
    }
}
