import SwiftUI

@main
struct KJBWatchApp: App {
    @StateObject private var store = BibleStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
        }
    }
}
