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
    @Environment(\.scenePhase) private var scenePhase
    @State private var storeReady = false
    @State private var startupPresented = false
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
                } else if startupPresented {
                    VisionStartupScreen()
                } else {
                    Color.clear.accessibilityHidden(true)
                }
            }
            .environmentObject(store)
            .environmentObject(speech)
            .environment(\.readerFace, face)
            .environment(\.readerScale, ReaderType.scale(fontStep))
            .font(face.font(17 * ReaderType.scale(fontStep)))
            .environment(\.visionMenuPause, { speech.pauseForVisionMenu() })
            .frame(minWidth: 960, minHeight: 640)
            .task(id: scenePhase) {
                guard scenePhase == .active, !storeReady else { return }
                // Let the system complete its Home View launch transition before
                // revealing the branded splash in the existing app window.
                do { try await Task.sleep(for: .milliseconds(350)) } catch { return }
                guard !Task.isCancelled else { return }
                withAnimation(.easeIn(duration: 0.2)) { startupPresented = true }
                // Warm the initial chapter concurrently with the small menu
                // index, but do not hold the window waiting for speech services.
                async let initialChapter = VisionBibleLoader.shared.verses("GEN", chapter: 1)
                async let voiceReady: Void = speech.prewarmVisionVoice()
                await store.loadInitialData()
                _ = await initialChapter
                // Finish the silent voice warm-up while the splash is visible.
                // First Play can now reuse an already initialized synthesizer.
                await voiceReady
                guard !Task.isCancelled else { return }
                withAnimation(.easeInOut(duration: 0.25)) { storeReady = true }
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
