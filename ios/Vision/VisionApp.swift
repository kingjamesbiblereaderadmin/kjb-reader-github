import SwiftUI

@main
struct KJBVisionApp: App {
    @StateObject private var store = BibleStore()
    @StateObject private var speech = SpeechController()

    var body: some Scene {
        WindowGroup {
            VisionRoot()
                .environmentObject(store)
                .environmentObject(speech)
        }
        .defaultSize(width: 900, height: 760)
    }
}
