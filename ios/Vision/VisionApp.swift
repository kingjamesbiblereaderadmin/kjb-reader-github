import SwiftUI

@main
struct KJBVisionApp: App {
    @StateObject private var store = BibleStore()
    @StateObject private var speech = SpeechController()

    var body: some Scene {
        WindowGroup {
            VisionLaunch()
                .environmentObject(store)
                .environmentObject(speech)
        }
        .defaultSize(width: 1000, height: 720)
    }
}

/// Owner 2026-12-04: the window is put on screen straight away, so a slow start
/// shows the app itself instead of an empty room. The store reads its text in
/// its initialiser, so an empty book list means the bundled text did not arrive
/// in this build, and the window says so rather than drawing nothing.
struct VisionLaunch: View {
    @EnvironmentObject private var store: BibleStore

    var body: some View {
        if store.books.isEmpty {
            VStack(spacing: 16) {
                Text("KJB Reader").font(.largeTitle.bold())
                Text("The Bible text is missing from this build.")
                    .font(.title3)
                Text("Please send this build number in Send feedback so it can be fixed.")
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: 420)
            }
            .padding(40)
        } else {
            VisionRoot()
        }
    }
}
