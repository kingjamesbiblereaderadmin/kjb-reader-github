import SwiftUI
import AVFoundation

/// Temporary diagnostic entry point. This deliberately bypasses the Bible
/// reader, SpeechController, engine warm-up, cue mapping, focus and scrolling.
@main
struct KJBTVApp: App {
    var body: some Scene {
        WindowGroup {
            TVMinimalAudioTestView()
        }
    }
}

private struct TVMinimalAudioTestView: View {
    @State private var didStart = false
    @State private var synthesizer = AVSpeechSynthesizer()
    @State private var warmUpSynthesizer = AVSpeechSynthesizer()
    @State private var didFinishWarmUp = false
    @State private var status = "Starting plain speech test…"

    var body: some View {
        VStack(spacing: 20) {
            Text("KJB Reader — Minimal Audio Test")
                .font(.largeTitle)
            Text(status)
                .font(.title2)
            Text("One plain sentence will play automatically.")
                .font(.body)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onAppear(perform: startOnce)
    }

    private func startOnce() {
        guard !didStart else { return }
        didStart = true

        let session = AVAudioSession.sharedInstance()
        do {
            // Match the production tvOS playback session, without any reader
            // setup, focus hooks, observers or silent engine warm-up.
            try session.setCategory(.playback, mode: .default, options: [])
            try session.setActive(true)
        } catch {
            status = "Audio session error: \(error.localizedDescription)"
            print("[KJB TV MINIMAL TEST] AUDIO SESSION ERROR: \(error)")
            return
        }

        let voice = AVSpeechSynthesisVoice.speechVoices().first {
            $0.language == "en-GB" &&
            $0.quality == .default &&
            !$0.voiceTraits.contains(.isNoveltyVoice)
        } ?? AVSpeechSynthesisVoice(language: "en-GB")

        let utterance = AVSpeechUtterance(
            string: "The Lord is my shepherd; I shall not want."
        )
        utterance.voice = voice
        utterance.rate = 0.35
        utterance.postUtteranceDelay = 0.15

        status = "Silently warming speech engine…"
        print("[KJB TV WARM-UP TEST] SESSION READY; category=playback; mode=default")
        print("[KJB TV WARM-UP TEST] SILENT WARM-UP STARTED; voice=\(voice?.name ?? "system")")

        // Reintroduce only the production silent-render warm-up. No Bible
        // reader, cue map, focus hooks, observers, highlighting or scrolling.
        let warm = AVSpeechUtterance(string: "One. Two. Three. Four.")
        warm.voice = voice
        warm.rate = 0.35
        warmUpSynthesizer.write(warm) { buffer in
            guard let pcm = buffer as? AVAudioPCMBuffer, pcm.frameLength == 0 else { return }
            DispatchQueue.main.async {
                guard !didFinishWarmUp else { return }
                didFinishWarmUp = true
                status = "Warm-up complete; speaking with \(voice?.name ?? "the system default voice")"
                print("[KJB TV WARM-UP TEST] SILENT WARM-UP COMPLETE")
                print("[KJB TV WARM-UP TEST] SPEAK; voice=\(voice?.name ?? "system"); rate=0.35; chars=44")
                synthesizer.speak(utterance)
            }
        }
    }
}
