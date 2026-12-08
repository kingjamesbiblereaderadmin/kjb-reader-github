import SwiftUI

@main
struct KJBTVApp: App {
    @StateObject private var store = BibleStore()
    @StateObject private var speech = SpeechController()
    // Owner 2026-12-04: one text size and typeface for the whole app.
    @AppStorage(Pref.fontStep) private var fontStep = 0
    @AppStorage(Pref.face) private var faceRaw = ""

    var body: some Scene {
        WindowGroup {
            // The narration host is deliberately NOT wrapped around the whole
            // app: hosting the root inside a second UIHostingController breaks
            // the tvOS focus engine, so the home screen stops scrolling and the
            // remote cannot move between items. Focus and scrolling matter more
            // than the navigation click, so the app keeps its normal root.
            TVRoot()
                .environmentObject(store)
                .environmentObject(speech)
                // The audio route opens with the app, so the first press of
                // Play does not have to switch it while the voice is starting.
                .onAppear { speech.prepareAudio() }
                .environment(\.readerFace, ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved)
                .environment(\.readerScale, ReaderType.scale(fontStep))
        }
    }
}