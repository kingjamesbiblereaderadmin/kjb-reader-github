import AVFoundation
import SwiftUI

/// Isolated progress channel: verse text can animate without redrawing the
/// entire reader for every synthesizer callback.
final class SpeechMeter: ObservableObject {
    @Published var value: Double = 0
    /// Exact Swift-Character offset in the printed verse, used by Text.Layout.
    var characterOffset: Int = 0
}

/// Independent, lower-frequency progress channel for Watch auto-scroll.
final class SpeechScrollMeter: ObservableObject {
    @Published var value: Double = 0
}

/// Coalesces off-main speech callbacks so a busy Watch main queue cannot
/// accumulate stale word positions behind the voice.
private final class SpeechCallbackMailbox: @unchecked Sendable {
    private let lock = NSLock()
    private var latest: (range: NSRange, utterance: ObjectIdentifier)?
    private var scheduled = false

    func offer(_ range: NSRange, utterance: ObjectIdentifier) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        latest = (range, utterance)
        guard !scheduled else { return false }
        scheduled = true
        return true
    }

    func take() -> (range: NSRange, utterance: ObjectIdentifier)? {
        lock.lock()
        defer { lock.unlock() }
        let result = latest
        latest = nil
        scheduled = false
        return result
    }
}

/// Watch narration engine.
///
/// Design:
/// - One continuous AVSpeechUtterance per chapter/page (no per-verse audio
///   restarts, which caused clicks and clipped joins).
/// - A separately built UTF-16 cue map drives verse, stanza and word highlights.
/// - A generation token makes callbacks from stopped/replaced utterances inert.
/// - No timed duplicate-utterance fallback: it could queue a second chapter
///   behind a slow first start and produce doubled or delayed speech.
@MainActor
final class SpeechController: NSObject, ObservableObject, AVSpeechSynthesizerDelegate {
    enum Spoken: Equatable {
        case announcement
        case front
        case heading(Int)
        case frontLine(Int)
        case verse(Int)
        case endLine(Int)
        case end
    }

    @Published private(set) var playing = false
    @Published private(set) var paused = false
    @Published private(set) var current: Int?
    @Published private(set) var spoken: Spoken?
    @Published private(set) var active = false
    @Published private(set) var lastEvent: String =
        UserDefaults.standard.string(forKey: "voice.lastEvent") ?? "none yet"

    let meter = SpeechMeter()
    let scrollMeter = SpeechScrollMeter()
    var onHeading: Bool {
        if case .heading = spoken { return true }
        return false
    }

    private struct Cue {
        let range: NSRange
        let kind: Spoken
        let spokenWords: [Int]
        let displayWords: [Int]
        let displayLength: Int
    }

    nonisolated(unsafe) private let callbackMailbox = SpeechCallbackMailbox()
    private let synthesizer = AVSpeechSynthesizer()
    private var cues: [Cue] = []
    private var utteranceID: ObjectIdentifier?
    private var generation: UInt64 = 0
    private var completion: (() -> Void)?
    private var litCue = -1
    private var lastCallbackLocation = -1
    private var pauseOnStart = false
    private var handoverDeadline: Date?
    private var voiceProgress = false
    /// The first tvOS utterance can begin before the system speech engine has
    /// finished its cold start. Prime it once, silently, before the first real
    /// chapter so the opening announcement and first verse are not corrupted.
    #if os(tvOS)
    private var speechEngineWarmed = false
    private var warmupUtteranceID: ObjectIdentifier?
    private var pendingWarmupUtterance: AVSpeechUtterance?
    #endif

    override init() {
        super.init()
        synthesizer.delegate = self
    }

    private func note(_ message: String) {
        lastEvent = message
        UserDefaults.standard.set(message, forKey: "voice.lastEvent")
    }

    /// Returns the best available British voice when one is installed.
    static func britishVoice() -> AVSpeechSynthesisVoice? {
        AVSpeechSynthesisVoice(language: "en-GB")
    }

    static func standardBritishVoice() -> AVSpeechSynthesisVoice? {
        let voices = AVSpeechSynthesisVoice.speechVoices()
        return voices.first {
            $0.language == "en-GB" &&
            $0.quality == .default &&
            !$0.voiceTraits.contains(.isNoveltyVoice)
        } ?? AVSpeechSynthesisVoice(language: "en-GB")
    }

    /// Watch fallback order: British English, any installed English voice,
    /// then any installed non-novelty voice. A nil result lets AVFoundation
    /// use its system default rather than preventing narration altogether.
    static func watchVoice() -> AVSpeechSynthesisVoice? {
        let voices = AVSpeechSynthesisVoice.speechVoices()
        let usable = voices.filter { !$0.voiceTraits.contains(.isNoveltyVoice) }

        if let british = usable.first(where: { $0.language == "en-GB" }) {
            return british
        }
        if let english = usable.first(where: {
            $0.language == "en" || $0.language.hasPrefix("en-")
        }) {
            return english
        }
        return usable.first
    }

    private func speechRate(_ requested: Int) -> Float {
        #if os(visionOS)
        let speed = min(4, max(1, requested))
        let table: [Float] = [0.25, 0.32, 0.40, 0.48]
        #elseif os(tvOS)
        let speed = min(8, max(1, requested))
        let table: [Float] = [0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.48, 0.55]
        #else
        let speed = min(6, max(1, requested))
        let table: [Float] = [0.30, 0.40, 0.50, 0.60, 0.65, 1.00]
        #endif
        return min(AVSpeechUtteranceMaximumSpeechRate,
                   max(AVSpeechUtteranceMinimumSpeechRate, table[speed - 1]))
    }

    /// UTF-16 offsets are required for AVSpeechSynthesizer callback ranges.
    private func wordStarts(_ text: String) -> [Int] {
        let length = (text as NSString).length
        guard length > 0,
              let regex = try? NSRegularExpression(pattern: #"\S+"#) else { return [] }
        return regex.matches(in: text, range: NSRange(location: 0, length: length))
            .map { $0.range.location }
    }

    /// Text.Layout counts Swift Characters, not UTF-16 code units. Keep the
    /// printed-text offsets in that same unit so wrapped-line selection aligns.
    private func displayWordStarts(_ text: String) -> [Int] {
        wordStarts(text).map { offset in
            let index = String.Index(utf16Offset: offset, in: text)
            return text.distance(from: text.startIndex, to: index)
        }
    }

    /// Builds the speech string and cue map together. All offsets are NSString
    /// UTF-16 offsets because AVSpeechSynthesizer reports NSRange in UTF-16.
    private func makePlan(title: String, verses: [Verse], from verse: Int?,
                          before: [String], after: [String],
                          numberedFront: Bool, colophonLineCount: Int)
        -> (String, [Cue]) {
        var text = ""
        var result: [Cue] = []

        func append(_ source: String, kind: Spoken, display: String? = nil,
                    stanzaBoundary: Bool = false) {
            let trimmed = source.trimmingCharacters(in: .whitespacesAndNewlines)
            let shown = (display ?? source).trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty else { return }

            #if os(watchOS) || os(tvOS)
            let spoken = Pronunciation.matched(trimmed).string
            #else
            let spoken = trimmed
            #endif
            guard !spoken.isEmpty else { return }

            if !text.isEmpty { text += " " }
            let location = (text as NSString).length
            text += spoken
                result.append(Cue(
                range: NSRange(location: location, length: (spoken as NSString).length),
                kind: kind,
                spokenWords: wordStarts(spoken),
                displayWords: displayWordStarts(shown),
                displayLength: shown.count
            ))

            // Punctuation provides natural prosody and deliberate stanza/page
            // breathing room without stopping/restarting the speech engine.
            let final = text.last ?? " "
            switch kind {
            case .heading, .frontLine:
                #if os(tvOS)
                // Do not append punctuation to Psalm stanza headings on Apple TV.
                // The comma itself was leaving an audible artefact between the
                // heading (for example, "Aleph") and the first verse. The normal
                // inter-cue space is enough to keep the words separate.
                if case .heading = kind {
                    break
                } else if !".!?;:…".contains(final) {
                    text += " …"
                }
                #else
                if !".!?;:…".contains(final) { text += " …" }
                #endif
            default:
                #if os(tvOS)
                if stanzaBoundary {
                    // Keep the final verse of a Psalm 119 stanza connected to
                    // the following stanza heading. A hard full stop here was
                    // producing a small audible break/glitch on Apple TV.
                    if final == "." {
                        text.removeLast()
                        text += ","
                    } else if !".!?;:,".contains(final) {
                        text += ","
                    }
                } else if !".!?;:…".contains(final) {
                    text += "."
                }
                #else
                if !".!?;:…".contains(final) { text += "." }
                #endif
            }
        }

        if verse == nil || verse == 1 {
            append(title, kind: .announcement)
            for (index, line) in before.enumerated() where !line.isEmpty {
                append(line, kind: numberedFront ? .frontLine(index) : .front)
            }
        }

        for (index, item) in verses.enumerated() where item.n >= (verse ?? 1) {
            if let heading = item.h {
                let voiceHeading = heading.capitalized.replacingOccurrences(of: "Vau", with: "Vaw")
                append(voiceHeading, kind: .heading(item.n), display: heading.uppercased())
            }
            // Speech omits the printed pilcrow, but the line highlighter
            // measures the displayed verse. Keep a parallel display string so
            // word indexes map to the actual printed characters.
            let display = item.t
                .replacingOccurrences(of: "[", with: "")
                .replacingOccurrences(of: "]", with: "")
                .replacingOccurrences(of: "\u{00B6}", with: "\u{00B6} ")
            let normalizedDisplay = display
                .replacingOccurrences(of: "  ", with: " ")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            let endsStanza = index + 1 < verses.count && verses[index + 1].h != nil
            append(item.t.plainVerse, kind: .verse(item.n), display: normalizedDisplay,
                   stanzaBoundary: endsStanza)
        }

        for (index, line) in after.enumerated() where !line.isEmpty {
            append(line, kind: index < colophonLineCount ? .endLine(index) : .end)
        }
        return (text, result)
    }

    func start(title: String, verses: [Verse], from verse: Int?, speed: Int,
               before: [String] = [], after: [String] = [],
               numberedFront: Bool = false, colophonLineCount: Int = 0,
               onFinished: @escaping () -> Void) {
        // Invalidate the previous playback synchronously before constructing a
        // new plan. Late callbacks can no longer affect the new chapter.
        stopPlayback(clearHandover: false)
        generation &+= 1
        let request = generation
        completion = onFinished
        pauseOnStart = false
        voiceProgress = false
        lastCallbackLocation = -1
        litCue = -1
        meter.characterOffset = 0
        meter.value = 0
        scrollMeter.value = 0

        #if os(watchOS) || os(iOS) || os(tvOS)
        do {
            let session = AVAudioSession.sharedInstance()
            // tvOS had no session of its own, so the system created one the
            // first time the voice produced sound — that route/format switch
            // landed mid-utterance, which is the "weird sound" the owner hears
            // after the book name or stanza on a first play. Activating the
            // session up front removes the late switch.
            #if os(tvOS)
            try session.setCategory(.playback, mode: .default, options: [])
            #else
            try session.setCategory(.playback, mode: .spokenAudio, options: [])
            #endif
            try session.setActive(true)
        } catch {
            note("Audio session could not start: \(error.localizedDescription)")
            completion = nil
            return
        }
        #endif

        let plan = makePlan(title: title, verses: verses, from: verse,
                            before: before, after: after,
                            numberedFront: numberedFront,
                            colophonLineCount: colophonLineCount)
        guard !plan.0.isEmpty, !plan.1.isEmpty else {
            note("Nothing to speak: no readable text in this selection")
            completion = nil
            return
        }

        let utterance = AVSpeechUtterance(string: plan.0)
        utterance.rate = speechRate(speed)
        #if os(visionOS)
        utterance.voice = nil
        #elseif os(watchOS)
        utterance.voice = Self.watchVoice()
        #else
        utterance.voice = Self.standardBritishVoice()
        #endif
        #if os(watchOS)
        utterance.preUtteranceDelay = 0.25
        #endif
        utterance.postUtteranceDelay = 0.15

        cues = plan.1
        utteranceID = ObjectIdentifier(utterance)
        active = true
        playing = true
        paused = false
        light(cues[0].kind)
        note("Starting continuous reading: \(cues.count) cues, \(plan.0.count) characters, voice \(utterance.voice?.name ?? "system"), rate \(String(format: "%.2f", utterance.rate))")

        // tvOS can produce a clipped/garbled transition after the chapter
        // announcement on the first playback after a cold app launch. A short,
        // muted utterance lets AVSpeechSynthesizer initialise its audio/render
        // path before the real chapter is queued. It is done once per controller
        // lifetime; later chapters and Stop/Play retain the single-utterance path.
        #if os(tvOS)
        if !speechEngineWarmed {
            // Do not queue audible speech behind a timed warm-up delay. Wait
            // for AVSpeechSynthesizer's completion callback so the first
            // chapter begins only after the silent render has fully finished.
            // Prime the exact hand-off the owner hears garbled on a cold
            // launch: the announcement running into the first stanza heading
            // or verse. A single word only warmed the engine's first buffer;
            // the silent pass now speaks the real opening (announcement plus
            // the start of what follows it), so the buffer change that the
            // glitch came from has already happened before any audible speech.
            var opening = plan.0.components(separatedBy: ". ").first ?? ""
            if let next = plan.0.components(separatedBy: ". ").dropFirst().first {
                opening += ". " + next.split(separator: " ").prefix(5).joined(separator: " ")
            }
            let warmup = AVSpeechUtterance(string: opening.hasSuffix(".") ? opening : opening + ".")
            warmup.voice = utterance.voice
            // Rendered faster than the narration itself, so the extra priming
            // pass costs a brief silence instead of a whole spoken sentence.
            warmup.rate = min(AVSpeechUtteranceMaximumSpeechRate, utterance.rate + 0.3)
            warmup.volume = 0
            warmup.preUtteranceDelay = 0
            warmup.postUtteranceDelay = 0
            warmupUtteranceID = ObjectIdentifier(warmup)
            pendingWarmupUtterance = utterance
            synthesizer.speak(warmup)
        } else {
            synthesizer.speak(utterance)
        }
        #else
        // The synthesizer owns one continuous chapter utterance. Do not queue
        // per-verse utterances or launch a timed second copy during startup.
        synthesizer.speak(utterance)
        #endif

        // A request token guards the startup state if Stop or a new chapter
        // arrives before AVSpeechSynthesizer sends its first delegate callback.
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 500_000_000)
            guard let self, self.generation == request,
                  self.active, self.utteranceID == ObjectIdentifier(utterance) else { return }
            self.note("Narration request accepted by the Watch speech engine")
        }
    }

    func read(lines: [String], speed: Int = 5, numbered: Bool = false,
              onFinished: @escaping () -> Void = {}) {
        let content = lines.filter { !$0.isEmpty }
        guard !content.isEmpty else { return }
        if numbered {
            start(title: "", verses: [], from: nil, speed: speed,
                  before: content, numberedFront: true, onFinished: onFinished)
        } else {
            start(title: content[0], verses: [], from: nil, speed: speed,
                  before: Array(content.dropFirst()), onFinished: onFinished)
        }
    }

    func toggle() {
        if synthesizer.isPaused {
            pauseOnStart = false
            synthesizer.continueSpeaking()
            paused = false
            playing = true
        } else if synthesizer.isSpeaking {
            pauseOnStart = true
            synthesizer.pauseSpeaking(at: .word)
            paused = true
            playing = false
        } else if active && playing {
            // Pause is reflected immediately even while the voice warms up.
            pauseOnStart = true
            paused = true
            playing = false
        } else if active && paused {
            pauseOnStart = false
            paused = false
            playing = true
        }
    }

    func beginHandover(seconds: TimeInterval = 2.5) {
        handoverDeadline = Date().addingTimeInterval(seconds)
    }

    func stop() {
        if let deadline = handoverDeadline, Date() < deadline {
            handoverDeadline = nil
            note("Stop deferred during title-page handover")
            return
        }
        stopPlayback(clearHandover: true)
    }

    private func stopPlayback(clearHandover: Bool) {
        generation &+= 1
        if clearHandover { handoverDeadline = nil }
        completion = nil
        pauseOnStart = false
        utteranceID = nil
        #if os(tvOS)
        pendingWarmupUtterance = nil
        warmupUtteranceID = nil
        #endif
        cues.removeAll(keepingCapacity: false)
        litCue = -1
        lastCallbackLocation = -1
        meter.value = 0
        meter.characterOffset = 0
        if synthesizer.isSpeaking || synthesizer.isPaused {
            synthesizer.stopSpeaking(at: .immediate)
        }
        playing = false
        paused = false
        active = false
        current = nil
        spoken = nil
    }

    private func light(_ kind: Spoken) {
        guard spoken != kind else { return }
        spoken = kind
        switch kind {
        case .verse(let number), .heading(let number):
            current = number
        default:
            current = nil
        }
    }

    private func apply(_ range: NSRange) {
        guard range.location >= lastCallbackLocation else {
            return
        }
        lastCallbackLocation = range.location
        guard !cues.isEmpty else { return }

        // Binary search the sorted cue ranges; this stays inexpensive even for
        // long chapters and avoids scanning every verse for every spoken word.
        var low = 0
        var high = cues.count
        while low < high {
            let middle = (low + high) / 2
            if NSMaxRange(cues[middle].range) <= range.location {
                low = middle + 1
            } else {
                high = middle
            }
        }
        guard low < cues.count, low >= litCue else { return }
        let cue = cues[low]
        let offset = max(0, range.location - cue.range.location)
        let word = cue.spokenWords.lastIndex(where: { $0 <= offset }) ?? 0
        let displayOffset: Int
        if cue.displayWords.isEmpty {
            displayOffset = 0
        } else {
            displayOffset = cue.displayWords[min(word, cue.displayWords.count - 1)]
        }

        voiceProgress = true
        if low != litCue {
            litCue = low
            light(cue.kind)
        }
        #if os(visionOS)
        // The Vision reader highlights whole verses, not individual words.
        // Publishing two observable meter changes for every spoken word made
        // the SwiftUI reader do unnecessary work and delayed its verse wash.
        // Keep the detailed meter only for end matter, where it drives follow-scroll.
        let isEndMatter: Bool
        switch cue.kind {
        case .end, .endLine: isEndMatter = true
        default: isEndMatter = false
        }
        if isEndMatter {
            meter.characterOffset = displayOffset
            let progress = min(1, max(0,
                Double(displayOffset) / Double(max(1, cue.displayLength))))
            meter.value = progress
        }
        #else
        meter.characterOffset = displayOffset
        let progress = min(1, max(0,
            Double(displayOffset) / Double(max(1, cue.displayLength))))
        // Keep the word-position feed current so line transitions do not lag.
        meter.value = progress
        scrollMeter.value = progress
        #endif
    }

    // AVSpeechSynthesizer calls delegates off the UI actor. Preserve every
    // word-range callback: dropping intermediate callbacks can make the
    // highlight jump into the middle of a verse (for example, to "magistrates").
    // Apply immediately when already on the main thread; otherwise enqueue each
    // callback in order instead of coalescing it to the latest word.
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       willSpeakRangeOfSpeechString characterRange: NSRange,
                                       utterance: AVSpeechUtterance) {
        // Apply synchronously when AVFoundation is already on the main
        // thread. Off-main callbacks use a single pending slot: enqueuing one
        // main-queue task per word lets SwiftUI layout/scroll work build a
        // backlog, making the highlight trail the spoken audio.
        if Thread.isMainThread {
            MainActor.assumeIsolated {
                guard self.utteranceID == ObjectIdentifier(utterance),
                      self.active else { return }
                self.apply(characterRange)
            }
            return
        }

        let shouldSchedule = callbackMailbox.offer(
            characterRange, utterance: ObjectIdentifier(utterance))
        guard shouldSchedule else {
            return
        }

        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            MainActor.assumeIsolated {
                guard let pending = self.callbackMailbox.take(),
                      self.utteranceID == pending.utterance,
                      self.active else { return }
                self.apply(pending.range)
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didStart utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self, self.utteranceID == ObjectIdentifier(utterance) else { return }
                self.note("Voice started")
                if self.pauseOnStart {
                    self.synthesizer.pauseSpeaking(at: .word)
                    self.paused = true
                    self.playing = false
                }
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didCancel utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self, self.utteranceID == ObjectIdentifier(utterance) else { return }
                self.note("Voice cancelled")
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self else { return }
                #if os(tvOS)
                if self.warmupUtteranceID == ObjectIdentifier(utterance) {
                    self.warmupUtteranceID = nil
                    self.speechEngineWarmed = true
                    let pending = self.pendingWarmupUtterance
                    self.pendingWarmupUtterance = nil
                    if let pending,
                       self.utteranceID == ObjectIdentifier(pending),
                       self.active {
                        // Let the first silent render fully drain before the
                        // audible utterance enters the same tvOS audio pipeline.
                        // Starting immediately from didFinish can overlap the
                        // speech engine's first-play output hand-off and leave
                        // a short click/garble at the first stanza boundary.
                        let request = self.generation
                        Task { @MainActor [weak self, pending] in
                            // Retain the queued narration until it is handed
                            // to AVSpeechSynthesizer. The controller clears its
                            // own pending reference above, so a weak capture
                            // could otherwise deallocate this utterance here.
                            try? await Task.sleep(nanoseconds: 300_000_000)
                            guard let self,
                                  self.generation == request,
                                  self.active,
                                  self.utteranceID == ObjectIdentifier(pending) else { return }
                            self.synthesizer.speak(pending)
                        }
                    }
                    return
                }
                #endif
                guard self.utteranceID == ObjectIdentifier(utterance),
                      self.active else { return }

                let finished = self.completion
                self.completion = nil
                self.note("Voice finished")
                self.utteranceID = nil
                self.cues.removeAll(keepingCapacity: false)
                self.current = nil
                self.spoken = nil
                self.meter.characterOffset = 0
                self.meter.value = 0
                self.scrollMeter.value = 0
                self.playing = false
                self.paused = false
                self.active = false
                finished?()
            }
        }
    }
}