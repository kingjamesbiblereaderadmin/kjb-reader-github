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

// The scene owns these objects. Only views using their published values
// should refresh for speech and reading-position changes.
@MainActor
private final class VisionServices: ObservableObject {
    let store = BibleStore(deferInitialLoad: true)
    let speech = SpeechController()
}

@main
struct KJBVisionApp: App {
    @StateObject private var services = VisionServices()
    @State private var storeReady = false
    @AppStorage(Pref.face) private var faceRaw = ""
    @AppStorage(Pref.fontStep) private var fontStep = 0

    var body: some Scene {
        let store = services.store
        let speech = services.speech
        let face = ReaderFont(rawValue: faceRaw) ?? ReaderFont.saved
        WindowGroup {
            Group {
                if storeReady {
                    VisionLaunch()
                } else {
                    VisionStartupScreen()
                }
            }
            .environmentObject(store)
            .environmentObject(speech)
            .environment(\.readerFace, face)
            .environment(\.readerScale, ReaderType.scale(fontStep))
            .font(face.font(17 * ReaderType.scale(fontStep)))
            .environment(\.visionMenuPause, { speech.pauseForVisionMenu() })
            .task {
                guard !storeReady else { return }
                // Warm the initial chapter concurrently with the small menu
                // index, but do not hold the window waiting for speech services.
                async let initialChapter = VisionBibleLoader.shared.verses("GEN", chapter: 1)
                await store.loadInitialData()
                guard !Task.isCancelled else { return }
                storeReady = true
                _ = await initialChapter
                // No audio work gates the first interactive frame. Resolve
                // standard British voice identifiers during subsequent idle time.
                try? await Task.sleep(for: .milliseconds(750))
                guard !Task.isCancelled else { return }
                await speech.prewarmVisionVoice()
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
