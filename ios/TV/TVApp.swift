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
                .onAppear {
                    // Keep the production audio-session preparation, but leave
                    // focus-sound suppression completely disabled for this test.
                    speech.prepareAudio()
                    // Install focus-sound interception before the first Play
                    // so the diagnostic covers the initial focus transition.
                    TVFocusSound.installIfNeeded()
                    TVFocusSound.silenced = false
                }
                // Owner 2026-12-08: the system's focus click is held back while
                // the voice is reading, so narration is not dotted with it. It
                // returns as soon as reading stops, and the app keeps its normal
                // root, so focus and scrolling are untouched.
                .environment(\.readerFace, ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved)
                .environment(\.readerScale, ReaderType.scale(fontStep))
                .font((ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved).font(29 * ReaderType.scale(fontStep)))
        }
    }
}