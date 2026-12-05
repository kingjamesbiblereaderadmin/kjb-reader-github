import AVFoundation
import SwiftUI

/// Word progress is kept separate so reader views can observe it without
/// making the speech controller's other published state redraw continuously.
final class SpeechMeter: ObservableObject {
    @Published var value: Double = 0
}

/// Reads a chapter aloud with the watch's own voice, verse by verse, and tells
/// the reader which verse is being spoken so it can be highlighted. (The phone
/// app's recorded voice is far too large to carry on a watch.)
@MainActor
final class SpeechController: NSObject, ObservableObject, AVSpeechSynthesizerDelegate {
    @Published private(set) var playing = false
    @Published private(set) var paused = false
    /// The verse being spoken now (nil during the chapter announcement).
    @Published private(set) var current: Int?
    /// Owner 2026-12-04: what the voice is on right now, so the reader can light
    /// up the announcement, the superscription and the closing markers as well as
    /// the verses.
    @Published private(set) var spoken: Spoken?

    enum Spoken: Equatable {
        case announcement
        case front
        case frontLine(Int)
        case heading(Int)
        case verse(Int)
        case end
    }
    @Published private(set) var active = false
    /// True while the synthesizer is speaking a stanza heading.
    var onHeading: Bool {
        if case .heading = spoken { return true }
        return false
    }
    let meter = SpeechMeter()

    private let synth = AVSpeechSynthesizer()
    private var spokenOf: [ObjectIdentifier: Spoken] = [:]
    private var lastUtterance: ObjectIdentifier?
    /// Owner 2026-12-04: what comes after each utterance, so the highlight can
    /// move on the moment a verse ends instead of waiting for the next to start.
    private var nextOf: [ObjectIdentifier: Spoken] = [:]
    private var onFinished: (() -> Void)?
    private var generation = 0

    override init() {
        super.init()
        synth.delegate = self
    }

    /// Owner 2026-12-04: read with the British Apple voice. The best quality
    /// British voice the device offers wins (premium, then enhanced, then the
    /// standard one), falling back to US English only if there is no British
    /// voice installed at all.
    static func britishVoice() -> AVSpeechSynthesisVoice? {
        let british = AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language.hasPrefix("en-GB") }
            .sorted { $0.quality.rawValue > $1.quality.rawValue }
        return british.first
            ?? AVSpeechSynthesisVoice(language: "en-GB")
            ?? AVSpeechSynthesisVoice(language: "en-US")
    }

    private func rate(_ speed: Int) -> Float {
        // 5 is the voice's normal pace; each step is about 10 percent.
        let factor = 1.0 + Double(speed - 5) * 0.1
        let value = Double(AVSpeechUtteranceDefaultSpeechRate) * factor
        return Float(min(Double(AVSpeechUtteranceMaximumSpeechRate), max(Double(AVSpeechUtteranceMinimumSpeechRate), value)))
    }

    /// Owner 2026-12-04: the superscription, the section headings, the colophon
    /// and the closing markers are read as well, not just the numbered verses.
    func start(title: String, verses: [Verse], from verse: Int?, speed: Int,
               before: [String] = [], after: [String] = [],
               titleSpoken: Spoken = .announcement,
               numberedFrontMatter: Bool = false,
               onFinished: @escaping () -> Void) {
        stop()
        generation += 1
        self.onFinished = onFinished
        #if !os(tvOS)
        // AVAudioSession does not exist on tvOS; the system plays speech there.
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .spokenAudio)
        try? session.setActive(true)
        #endif

        var utterances: [AVSpeechUtterance] = []
        func add(_ text: String, _ tag: Spoken) {
            // Owner 2026-12-04: the device voice gets the app's own
            // pronunciation corrections, the same ones the recorded clips are
            // built from, before it is handed the words.
            let utterance = AVSpeechUtterance(attributedString: Pronunciation.utterance(text))
            utterance.rate = rate(speed)
            utterance.voice = SpeechController.britishVoice()
            // Owner 2026-12-04: a short silence either side of a verse keeps the
            // click out of the join between one utterance and the next.
            if case .verse = tag {
                utterance.preUtteranceDelay = 0.06
                utterance.postUtteranceDelay = 0.18
            } else {
                utterance.postUtteranceDelay = 0.4
            }
            spokenOf[ObjectIdentifier(utterance)] = tag
            utterances.append(utterance)
        }
        if verse == nil || verse == 1 {
            add(title, titleSpoken)
            for (index, line) in before.enumerated() where !line.isEmpty {
                add(line, numberedFrontMatter ? .frontLine(index + 1) : .front)
            }
        }
        for item in verses where item.n >= (verse ?? 1) {
            if let heading = item.h { add(heading.capitalized, .heading(item.n)) }
            add(item.t.plainVerse, .verse(item.n))
        }
        if verse == nil {
            for line in after where !line.isEmpty { add(line, .end) }
        }
        guard !utterances.isEmpty else { return }
        nextOf.removeAll()
        for (index, utterance) in utterances.enumerated() where index + 1 < utterances.count {
            if let nextTag = spokenOf[ObjectIdentifier(utterances[index + 1])] {
                nextOf[ObjectIdentifier(utterance)] = nextTag
            }
        }
        lastUtterance = ObjectIdentifier(utterances[utterances.count - 1])
        active = true
        playing = true
        paused = false
        utterances.forEach { synth.speak($0) }
    }

    /// Owner 2026-12-04: read a page of text on its own, the way a title page
    /// is read before the book it opens.
    func read(lines: [String], speed: Int = 5, numbered: Bool = false,
              onFinished: @escaping () -> Void = {}) {
        let spoken = lines.filter { !$0.isEmpty }
        guard !spoken.isEmpty else { return }
        start(title: spoken[0], verses: [], from: nil, speed: speed,
              before: Array(spoken.dropFirst()), after: [],
              titleSpoken: numbered ? .frontLine(0) : .front,
              numberedFrontMatter: numbered,
              onFinished: onFinished)
    }

    func toggle() {
        if synth.isPaused {
            synth.continueSpeaking()
            paused = false
            playing = true
        } else if synth.isSpeaking {
            synth.pauseSpeaking(at: .word)
            paused = true
            playing = false
        }
    }

    func stop() {
        generation += 1
        onFinished = nil
        spokenOf.removeAll()
        nextOf.removeAll()
        lastUtterance = nil
        if synth.isSpeaking || synth.isPaused { synth.stopSpeaking(at: .immediate) }
        playing = false
        paused = false
        active = false
        current = nil
        spoken = nil
    }

    // MARK: AVSpeechSynthesizerDelegate

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
        let id = ObjectIdentifier(utterance)
        Task { @MainActor in
            guard let tag = self.spokenOf[id] else { return }
            self.spoken = tag
            if case .verse(let number) = tag { self.current = number } else { self.current = nil }
            self.meter.value = 0
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                        willSpeakRangeOfSpeechString characterRange: NSRange,
                                        utterance: AVSpeechUtterance) {
        let total = max(1, utterance.attributedSpeechString.length)
        let progress = min(1, max(0, Double(NSMaxRange(characterRange)) / Double(total)))
        Task { @MainActor in
            self.meter.value = progress
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        let id = ObjectIdentifier(utterance)
        Task { @MainActor in
            guard id == self.lastUtterance else {
                // Owner 2026-12-04: hand the highlight straight to the next
                // verse as this one finishes, so the two never drift apart.
                if let next = self.nextOf[id] {
                    self.spoken = next
                    if case .verse(let number) = next { self.current = number } else { self.current = nil }
                }
                return
            }
            let done = self.onFinished
            self.onFinished = nil
            self.current = nil
            self.spoken = nil
            self.meter.value = 1
            self.playing = false
            self.active = false
            done?()
        }
    }
}
