import SwiftUI

@main
struct KJBVisionApp: App {
    @StateObject private var store = BibleStore()
    @StateObject private var speech = SpeechController()

    var body: some Scene {
        WindowGroup {
            Group {
                // Owner 2026-12-05: the probe app is built with this condition, so
                // one run says whether a press reaches the app at all.
                #if KJB_PRESS_PROBE
                PressProbe()
                #else
                VisionLaunch()
                #endif
            }
            .environmentObject(store)
            .environmentObject(speech)
        }
        // Owner 2026-12-04: the window opens wide enough for the sidebar and the
        // reading column side by side, and cannot be dragged narrower than that,
        // so a book name never breaks across lines ("Gen / esis").
        .defaultSize(width: 1280, height: 860)
        .windowResizability(.contentMinSize)
    }
}

/// Owner 2026-12-04: the window is put on screen straight away, so a slow start
/// shows the app itself instead of an empty room. The store reads its text in
/// its initialiser, so an empty book list means the bundled text did not arrive
/// in this build, and the window says so rather than drawing nothing.
struct VisionLaunch: View {
    @EnvironmentObject private var store: BibleStore

    var body: some View {
        // Owner 2026-12-04: a line in the Xcode console the moment the window is
        // built, so a run that shows the room and no app says how far it got.
        let _ = print("KJB launch: window built, books \(store.books.count), "
                      + "gospel \(store.gospel.count), testaments \(store.front.testaments.count)")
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
