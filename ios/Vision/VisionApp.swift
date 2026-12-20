import SwiftUI

private struct VisionMenuPauseKey: EnvironmentKey {
    static let defaultValue: @MainActor () -> Void = {}
}

extension EnvironmentValues {
    var visionMenuPause: @MainActor () -> Void {
        get { self[VisionMenuPauseKey.self] }
        set { self[VisionMenuPauseKey.self] = newValue }
    }
}

@main
struct KJBVisionApp: App {
    @StateObject private var store = BibleStore(deferInitialLoad: true)
    @StateObject private var speech = SpeechController()
    @State private var storeReady = false
    @AppStorage(Pref.face) private var faceRaw = ""
    @AppStorage(Pref.fontStep) private var fontStep = 0

    var body: some Scene {
        WindowGroup {
            Group {
                // Owner 2026-12-05: the probe app is built with this condition, so
                // one run says whether a press reaches the app at all.
                #if KJB_PRESS_PROBE
                PressProbe()
                #else
                if storeReady {
                    VisionLaunch()
                } else {
                    VisionStartupScreen()
                }
                #endif
            }
            .environmentObject(store)
            .environmentObject(speech)
            .environment(\.readerFace, ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved)
            .environment(\.readerScale, ReaderType.scale(fontStep))
            .font((ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved).font(17 * ReaderType.scale(fontStep)))
            .environment(\.visionMenuPause, { speech.pauseForVisionMenu() })
            .task {
                #if !KJB_PRESS_PROBE
                guard !storeReady else { return }
                // Warm the local British speech engine alongside Bible loading,
                // so the first Play does not also pay the voice startup cost.
                async let voiceReady: Void = speech.prepareVisionSpeech()
                await store.loadInitialData()
                await voiceReady
                guard !Task.isCancelled else { return }
                storeReady = true
                #endif
            }
        }
        .defaultSize(width: 1280, height: 860)
        .windowResizability(.contentMinSize)
    }
}

/// Displayed immediately while the bundled Bible index is decoded off the UI
/// thread. Keeping this view deliberately lightweight gives visionOS something
/// to render before the reader's data is ready.
private struct VisionStartupScreen: View {
    var body: some View {
        VStack(spacing: 24) {
            Image("LoadingAppIcon")
                .resizable()
                .scaledToFit()
                .frame(width: 168, height: 168)
                .clipShape(RoundedRectangle(cornerRadius: 36))
            VStack(spacing: 6) {
                Text("KJB Reader")
                    .kjbFont(51, bold: true)
                Text("for visionOS")
                    .kjbFont(25)
                    .foregroundStyle(.secondary)
            }
            ProgressView()
                .controlSize(.large)
                .scaleEffect(1.4)
                .padding(8)
            Text("Loading…")
                .kjbFont(26)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(.regularMaterial)
    }
}

/// The reader appears as soon as the asynchronously loaded Bible index is ready.
/// An empty book list means the bundled text did not arrive in this build.
struct VisionLaunch: View {
    @EnvironmentObject private var store: BibleStore

    var body: some View {
        let _ = print("KJB launch: window built, books \(store.books.count), "
                      + "gospel \(store.gospel.count), testaments \(store.front.testaments.count)")
        if store.books.isEmpty {
            VStack(spacing: 16) {
                Text("KJB Reader").kjbFont(34, bold: true)
                Text("The Bible text is missing from this build.")
                    .kjbFont(20)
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
