import SwiftUI

@main
struct KJBWatchApp: App {
    @StateObject private var store = BibleStore()
    @StateObject private var speech = SpeechController()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .environmentObject(speech)
        }
    }
}
