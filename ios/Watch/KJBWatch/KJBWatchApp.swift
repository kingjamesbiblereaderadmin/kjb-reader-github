import SwiftUI

// Keep speech progress and reading-position publications from invalidating
// the entire app scene; only the views that observe those objects refresh.
@MainActor
private final class WatchServices: ObservableObject {
    let store = BibleStore()
    let speech = SpeechController()
    let nav = Nav()
}

@main
struct KJBWatchApp: App {
    @StateObject private var services = WatchServices()
    // Owner 2026-12-04: the typeface and size chosen in Settings are handed to
    // every screen, so OpenDyslexic or larger words apply app-wide.
    @AppStorage(Pref.face) private var faceRaw = ""
    @AppStorage(Pref.fontStep) private var fontStep = 0

    var body: some Scene {
        let face = ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved
        WindowGroup {
            RootView()
                .environmentObject(services.store)
                .environmentObject(services.speech)
                .environmentObject(services.nav)
                .environment(\.readerFace, face)
                .environment(\.readerScale, ReaderType.scale(fontStep))
                .font(face.font(16 * ReaderType.scale(fontStep)))
        }
    }
}
