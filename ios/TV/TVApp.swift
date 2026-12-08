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
            TVNarrationHost(speech: speech) {
                TVRoot()
                    .environmentObject(store)
                    .environmentObject(speech)
                    .environment(\.readerFace, ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved)
                    .environment(\.readerScale, ReaderType.scale(fontStep))
            }
            // Navigation retains its normal sound outside narration. While
            // reading, UIKit focus changes must not inject clicks into speech.
            .onAppear { speech.prepareAudio() }
        }
    }
}