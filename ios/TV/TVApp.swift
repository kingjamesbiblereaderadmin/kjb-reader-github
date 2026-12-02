import SwiftUI

@main
struct KJBTVApp: App {
    @StateObject private var store = BibleStore()
    @StateObject private var speech = SpeechController()

    var body: some Scene {
        WindowGroup {
            TVRoot()
                .environmentObject(store)
                .environmentObject(speech)
        }
    }
}
