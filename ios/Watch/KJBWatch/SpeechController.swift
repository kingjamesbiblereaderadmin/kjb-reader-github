import AVFoundation
import SwiftUI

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
        case verse(Int)
        case end
    }
    @Published private(set) var active = false
    /// Owner 2026-12-04: how far the voice is through the verse being spoken, so
    /// a verse taller than the screen can be followed down as it is read.
    @Published private(set) var progress: Double = 0

    private let synth = AVSpeechSynthesizer()
    /// One part of what is being read: the stretch of the utterance that carries
    /// it, and what it is, so the highlight can follow the voice inside a single
    /// utterance.
    private struct Segment {
        let range: NSRange
        let spoken: Spoken
    }
    private var segments: [Segment] = []
    private var lastUtterance: ObjectIdentifier?
    private var onFinished: (() -> Void)?
    private var generation = 0
    /// Owner 2026-12-04: the last thing the voice did, kept where Settings can
    /// show it, so a silent watch can say why it is silent.
    @Published private(set) var lastEvent: String =
        UserDefaults.standard.string(forKey: "voice.lastEvent") ?? "none yet"

    /// Owner 2026-12-04: a plain tone, played by the app itself rather than by
    /// the voice, so a watch that stays quiet can be asked one question: can this
    /// app make any sound at all?
    private var toneEngine: AVAudioEngine?
    private var tonePlayer: AVAudioPlayerNode?

    func playTone() {
        let session = AVAudioSession.sharedInstance()
        var trouble = "no error"
        do {
            try session.setCategory(.playback, mode: .default, options: [])
            try session.setActive(true, options: [])
        } catch {
            trouble = "session error \(error.localizedDescription)"
        }
        let route = session.currentRoute.outputs.map { $0.portType.rawValue }.joined(separator: ",")
        let engine = AVAudioEngine()
        let player = AVAudioPlayerNode()
        engine.attach(player)
        // Owner 2026-12-04: the tone takes the format the watch's own output asks
        // for. A made-up 44.1 kHz mono format is rejected outright (CoreAudio
        // -10851), which says nothing about whether the speaker works.
        let out = engine.outputNode.outputFormat(forBus: 0)
        let rate = out.sampleRate > 0 ? out.sampleRate : 48_000
        let channels = out.channelCount > 0 ? out.channelCount : 1
        guard let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: channels) else {
            note("tone: no audio format")
            return
        }
        engine.connect(player, to: engine.mainMixerNode, format: format)
        do {
            try engine.start()
        } catch {
            note("tone could not start: \(error.localizedDescription)")
            return
        }
        let frames = AVAudioFrameCount(rate / 2)
        guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames) else { return }
        buffer.frameLength = frames
        if let samples = buffer.floatChannelData?[0] {
            for i in 0..<Int(frames) {
                samples[i] = Float(0.25 * sin(2 * Double.pi * 440 * Double(i) / rate))
            }
        }
        player.scheduleBuffer(buffer, at: nil, options: [], completionHandler: nil)
        player.play()
        toneEngine = engine
        tonePlayer = player
        note("tone played: route \(route.isEmpty ? "none" : route) out \(Int(rate)) Hz \(channels) ch volume \(String(format: "%.2f", session.outputVolume)) \(trouble)")
    }

    private func note(_ line: String) {
        lastEvent = line
        UserDefaults.standard.set(line, forKey: "voice.lastEvent")
    }

    override init() {
        super.init()
        synth.delegate = self
    }

    /// Owner 2026-12-04: read with the British Apple voice. The best quality
    /// British voice the device offers wins (premium, then enhanced, then the
    /// standard one), falling back to US English only if there is no British
    /// voice installed at all.
    static func britishVoice() -> AVSpeechSynthesisVoice? {
        // Owner 2026-12-04: on the watch, take the system's own British voice.
        // The quality-sorted pick can land on a premium voice that was never
        // downloaded to the watch, and a missing voice speaks nothing at all.
        #if os(watchOS)
        if let plain = AVSpeechSynthesisVoice(language: "en-GB") { return plain }
        if let american = AVSpeechSynthesisVoice(language: "en-US") { return american }
        #endif
        let british = AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language.hasPrefix("en-GB") && !$0.voiceTraits.contains(.isNoveltyVoice) }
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
               onFinished: @escaping () -> Void) {
        stop()
        generation += 1
        self.onFinished = onFinished
        var sessionInfo = "none"
        #if os(iOS) || os(visionOS) || os(watchOS)
        // tvOS has no AVAudioSession. Everywhere else the app sets the session up
        // itself and records what it was given, so a watch that stays quiet can
        // say whether the sound had a route to leave by.
        let session = AVAudioSession.sharedInstance()
        var trouble = "no error"
        do {
            #if os(watchOS)
            try session.setCategory(.playback, mode: .default, options: [])
            #else
            try session.setCategory(.playback, mode: .spokenAudio, options: [])
            #endif
            try session.setActive(true, options: [])
        } catch {
            trouble = "error \(error.localizedDescription)"
        }
        let route = session.currentRoute.outputs.map { $0.portType.rawValue }.joined(separator: ",")
        sessionInfo = "\(session.category.rawValue) \(session.mode.rawValue) route \(route.isEmpty ? "none" : route) volume \(String(format: "%.2f", session.outputVolume)) \(trouble)"
        #endif

        // Owner 2026-12-04: the chapter goes to the voice as one utterance, its
        // parts joined by a full stop and a space. A separate utterance per verse
        // left an audible click at every join; one utterance has no joins, and
        // the ranges below still say which verse is being spoken.
        var combined = NSMutableAttributedString()
        var plain = ""
        var parts: [(NSRange, Spoken)] = []
        func add(_ piece: String, _ tag: Spoken) {
            let trimmed = piece.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty else { return }
            // Owner 2026-12-04: the device voice gets the app's own
            // pronunciation corrections, the same ones the recorded clips are
            // built from, before it is handed the words.
            // Owner 2026-12-04: the voice is handed the words exactly as they
            // are printed. No respelling and no phonetic pins, so nothing stands
            // between the text and the device's own reading of it.
            let spoken = NSAttributedString(string: trimmed)
            let spokenPlain = spoken.string
            guard !spokenPlain.isEmpty else { return }
            if !plain.isEmpty {
                combined.append(NSAttributedString(string: " "))
                plain += " "
            }
            let location = (plain as NSString).length
            combined.append(spoken)
            plain += spokenPlain
            // A full stop between parts gives the voice somewhere to breathe,
            // unless the part already ends in punctuation of its own.
            if let last = plain.last, !".!?;:,".contains(last) {
                combined.append(NSAttributedString(string: "."))
                plain += "."
            }
            parts.append((NSRange(location: location,
                                  length: (spokenPlain as NSString).length), tag))
        }
        if verse == nil || verse == 1 {
            add(title, .announcement)
            for line in before where !line.isEmpty { add(line, .front) }
        }
        for item in verses where item.n >= (verse ?? 1) {
            if let heading = item.h { add(heading.capitalized, .verse(item.n)) }
            add(item.t.plainVerse, .verse(item.n))
        }
        if verse == nil {
            for line in after where !line.isEmpty { add(line, .end) }
        }
        guard !parts.isEmpty else {
            note("nothing to say: \(verses.count) verses, \(before.count) front, title \(title.count) chars")
            return
        }
        // Owner 2026-12-04: nothing attributed is left to carry, so the
        // utterance is built from a plain string again, the way it was before the
        // pronunciation tags were tried. The watch stayed silent on the
        // attributed form while the voice still reported that it had started.
        let utterance: AVSpeechUtterance
        if combined.length == (plain as NSString).length {
            utterance = AVSpeechUtterance(string: plain)
        } else {
            utterance = AVSpeechUtterance(attributedString: combined)
        }
        utterance.rate = rate(speed)
        utterance.voice = SpeechController.britishVoice()
        utterance.postUtteranceDelay = 0.2
        segments = parts.map { Segment(range: $0.0, spoken: $0.1) }
        lastUtterance = ObjectIdentifier(utterance)
        active = true
        playing = true
        paused = false
        note("asked the voice: \(parts.count) parts, \(combined.length) chars, voice \(utterance.voice?.name ?? "none"), rate \(String(format: "%.2f", utterance.rate)), session \(sessionInfo)")
        synth.speak(utterance)
        // Owner 2026-12-04: a quiet first attempt is retried once, plainly, so a
        // voice that refuses the words cannot leave Play with no sound at all.
        let plainChapter = plain
        let stamp = generation
        let keptRate = utterance.rate
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 900_000_000)
            guard self.generation == stamp, self.playing,
                  !self.synth.isSpeaking, !self.synth.isPaused else { return }
            self.note("quiet after 0.9s, trying the plain voice")
            let retry = AVSpeechUtterance(string: plainChapter)
            retry.rate = keptRate
            retry.voice = AVSpeechSynthesisVoice(language: "en-GB")
            self.lastUtterance = ObjectIdentifier(retry)
            self.synth.speak(retry)
        }
    }

    /// Owner 2026-12-04: read a page of text on its own, the way a title page
    /// is read before the book it opens.
    func read(lines: [String], speed: Int = 5, onFinished: @escaping () -> Void = {}) {
        let spoken = lines.filter { !$0.isEmpty }
        guard !spoken.isEmpty else { return }
        start(title: spoken[0], verses: [], from: nil, speed: speed,
              before: Array(spoken.dropFirst()), after: [], onFinished: onFinished)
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
        segments.removeAll()
        lastUtterance = nil
        if synth.isSpeaking || synth.isPaused { synth.stopSpeaking(at: .immediate) }
        playing = false
        paused = false
        active = false
        current = nil
        spoken = nil
    }

    // MARK: AVSpeechSynthesizerDelegate

    /// Owner 2026-12-04: the voice reports where it is inside the chapter, so
    /// the highlight moves from verse to verse without the audio ever breaking.
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       willSpeakRangeOfSpeechString characterRange: NSRange,
                                       utterance: AVSpeechUtterance) {
        Task { @MainActor in
            guard let segment = self.segments.last(where: { $0.range.location <= characterRange.location })
            else { return }
            // Owner 2026-12-04: the position inside the verse is reported every
            // few words, not only when the verse changes.
            if case .verse = segment.spoken {
                let span = Double(max(1, segment.range.length))
                let done = Double(max(0, characterRange.location - segment.range.location))
                self.progress = min(1, max(0, done / span))
            } else {
                self.progress = 0
            }
            guard segment.spoken != self.spoken else { return }
            self.spoken = segment.spoken
            if case .verse(let number) = segment.spoken {
                self.current = number
            } else {
                self.current = nil
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
        Task { @MainActor in
            self.note("voice started")
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        Task { @MainActor in
            self.note("voice cancelled")
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in
            guard ObjectIdentifier(utterance) == self.lastUtterance else { return }
            let done = self.onFinished
            self.onFinished = nil
            self.note("voice finished")
            self.segments.removeAll()
            self.current = nil
            self.spoken = nil
            self.progress = 0
            self.playing = false
            self.active = false
            done?()
        }
    }
}
