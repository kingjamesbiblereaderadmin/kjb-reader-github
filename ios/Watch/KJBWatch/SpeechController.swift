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

    /// Discard word-range callbacks from the previous utterance on a fresh start.
    func reset() {
        lock.lock()
        defer { lock.unlock() }
        latest = nil
        scheduled = false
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
    /// Synchronous platform hooks avoid a focus-sound race around first playback.
    var onWillStart: (() -> Void)?
    var onDidStop: (() -> Void)?
    @Published private(set) var lastEvent: String =
        UserDefaults.standard.string(forKey: "voice.lastEvent") ?? "none yet"
    @Published private(set) var diagnosticLog: String =
        UserDefaults.standard.string(forKey: "voice.tvDiagnosticLog") ?? "No diagnostic events yet"

    private func diagnostic(_ message: String) {
        #if os(tvOS)
        // Keep the shareable TV log focused on the stanza-to-verse boundary.
        let useful = message.hasPrefix("CUE ENTER:") ||
            message.hasPrefix("DELEGATE DID START") ||
            message.hasPrefix("DELEGATE DID FINISH") ||
            message.hasPrefix("DELEGATE DID CANCEL") ||
            message.hasPrefix("AUDIO INTERRUPTION") ||
            message.hasPrefix("AUDIO ROUTE CHANGE") ||
            message.hasPrefix("AUDIO MEDIA SERVICES RESET") ||
            message.hasPrefix("TV AUDIO ACTIVATION") ||
            message.hasPrefix("TV AUDIO ACTIVE") ||
            message.hasPrefix("TV AUDIO ACTIVATION FAILED") ||
            message.hasPrefix("TV SPEECH QUEUED") ||
            message.hasPrefix("TV AUDIO PREWARM") ||
            message.hasPrefix("TV AUDIO PREPARE") ||
            message.hasPrefix("AVFOUNDATION SUBMIT") ||
            message.hasPrefix("START REQUEST") ||
            message.hasPrefix("FRESH START RESET") ||
            message.hasPrefix("STOP PLAYBACK ENTER") ||
            message.hasPrefix("NO AV STOP SENT")
        guard useful else { return }
        #endif
        let stamp = String(format: "%.3f", Date().timeIntervalSince1970)
        let entry = "\(stamp)  \(message)"
        print("[KJB AUDIO DIAGNOSTICS] \(entry)")
        #if os(visionOS)
        return // Avoid publishing and persisting diagnostic logs during narration.
        #endif
        let prior = UserDefaults.standard.string(forKey: "voice.tvDiagnosticLog") ?? ""
        let lines = (prior.split(separator: "\n").map(String.init) + [entry]).suffix(40)
        diagnosticLog = lines.joined(separator: "\n")
        UserDefaults.standard.set(diagnosticLog, forKey: "voice.tvDiagnosticLog")
    }

    #if os(tvOS)
    /// Emit exact queued text and every Unicode scalar, including invisible marks.
    private func diagnosticText(_ label: String, _ value: String) {
        guard UserDefaults.standard.bool(forKey: "tvTraceSpeechText") else { return }
        diagnostic("\(label) TEXT BEGIN; utf16=\((value as NSString).length); scalars=\(value.unicodeScalars.count)")
        let scalars = Array(value.unicodeScalars)
        for start in stride(from: 0, to: scalars.count, by: 32) {
            let end = min(start + 32, scalars.count)
            let details = scalars[start..<end].enumerated().map { offset, scalar in
                let index = start + offset
                let printable = String(scalar)
                    .replacingOccurrences(of: "\n", with: "<LF>")
                    .replacingOccurrences(of: "\r", with: "<CR>")
                    .replacingOccurrences(of: "\t", with: "<TAB>")
                return "\(index)=\(printable.debugDescription)[U+\(String(scalar.value, radix: 16, uppercase: true))]"
            }.joined(separator: " | ")
            diagnostic("\(label) CHARS \(start)-\(end - 1): \(details)")
        }
        diagnostic("\(label) TEXT END")
    }
    #endif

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
        let spokenText: String
    }

    nonisolated(unsafe) private let callbackMailbox = SpeechCallbackMailbox()
    private let synthesizer = AVSpeechSynthesizer()
    private var cues: [Cue] = []
    private var utteranceID: ObjectIdentifier?
    #if os(tvOS) || os(watchOS)
    // Structural sections are submitted only after their highlight has been
    // published. Ordinary consecutive verses share one continuous utterance.
    private var sections: [(utterance: AVSpeechUtterance, base: Int)] = []
    private var sectionDelays: [TimeInterval] = []
    private var sectionIndex = 0
    #endif
    private var utteranceBases: [ObjectIdentifier: Int] = [:]
    #if os(visionOS)
    private var visionSegments: [AVSpeechUtterance] = []
    private lazy var visionSystemVoice: AVSpeechSynthesisVoice? = Self.britishVoice()
    private var visionWarmupAttempted = false
    private var visionWarmupFinished = false
    private var visionStartUptime: TimeInterval?
    #endif
    private func owns(_ utterance: AVSpeechUtterance) -> Bool {
        utteranceBases[ObjectIdentifier(utterance)] != nil
    }
    private var generation: UInt64 = 0
    private var completion: (() -> Void)?
    private var litCue = -1
    private var lastCallbackLocation = -1
    #if os(tvOS)
    private var lastCallbackUptime: TimeInterval?
    #endif
    private var pauseOnStart = false
    private var handoverDeadline: Date?
    private var voiceProgress = false
    #if os(tvOS)
    private var audioDiagnosticObservers: [NSObjectProtocol] = []
    /// Serialises audio-session changes and lets the app open the playback route
    /// before the first spoken utterance, rather than during its first syllable.
    private let tvAudioSessionQueue = DispatchQueue(label: "KJB.TV.AudioSession", qos: .userInitiated)
    private var tvAudioSessionPrepared = false
    private var tvAudioSessionPreparationInFlight = false

    /// Records the tvOS audio route and format without changing playback.
    private func audioSnapshot() -> String {
        let session = AVAudioSession.sharedInstance()
        let outputs = session.currentRoute.outputs.map {
            "\($0.portType.rawValue):\($0.portName)"
        }.joined(separator: ",")
        return "category=\(session.category.rawValue); mode=\(session.mode.rawValue); rate=\(Int(session.sampleRate)); channels=\(session.outputNumberOfChannels); outputs=[\(outputs)]"
    }

    private func installAudioDiagnostics() {
        guard audioDiagnosticObservers.isEmpty else { return }
        let center = NotificationCenter.default
        audioDiagnosticObservers.append(center.addObserver(
            forName: AVAudioSession.routeChangeNotification,
            object: AVAudioSession.sharedInstance(), queue: .main
        ) { [weak self] notification in
            let raw = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
            let reason = raw.flatMap { AVAudioSession.RouteChangeReason(rawValue: $0) }
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.diagnostic("AUDIO ROUTE CHANGE: reason=\(reason.map { String(describing: $0) } ?? "unknown"); \(self.audioSnapshot())")
            }
        })
        audioDiagnosticObservers.append(center.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: AVAudioSession.sharedInstance(), queue: .main
        ) { [weak self] notification in
            let raw = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
            let type = raw.flatMap { AVAudioSession.InterruptionType(rawValue: $0) }
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.diagnostic("AUDIO INTERRUPTION: type=\(type.map { String(describing: $0) } ?? "unknown"); \(self.audioSnapshot())")
            }
        })
        audioDiagnosticObservers.append(center.addObserver(
            forName: AVAudioSession.mediaServicesWereResetNotification,
            object: nil, queue: .main
        ) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.diagnostic("AUDIO MEDIA SERVICES RESET: \(self.audioSnapshot())")
            }
        })
    }
    #endif

    override init() {
        super.init()
        synthesizer.delegate = self
        #if os(tvOS)
        diagnostic("CONTROLLER INIT; synthesizer=\(ObjectIdentifier(synthesizer)); controller=\(ObjectIdentifier(self))")
        #endif
    }

    private func note(_ message: String) {
        #if os(visionOS)
        return
        #endif
        lastEvent = message
        UserDefaults.standard.set(message, forKey: "voice.lastEvent")
        #if os(tvOS)
        diagnostic(message)
        #endif
    }

    /// Opens the audio route as the app starts, rather than at the instant the
    /// voice begins. On tvOS the first press of Play used to arrive together
    /// with the session's own route and format switch, which is what the owner
    /// heard as a pause or a strange sound after the book name.
    func prepareAudio() {
        #if os(watchOS) || os(iOS)
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .spokenAudio, options: [])
        try? session.setActive(true)
        #endif
        #if os(tvOS)
        installAudioDiagnostics()
        guard !tvAudioSessionPrepared, !tvAudioSessionPreparationInFlight else {
            diagnostic("AUDIO PREPARE SKIPPED: prepared=\(tvAudioSessionPrepared); inFlight=\(tvAudioSessionPreparationInFlight)")
            return
        }
        tvAudioSessionPreparationInFlight = true
        diagnostic("TV AUDIO PREWARM BEGIN: \(audioSnapshot())")
        // Move the SoloAmbient -> Playback route change to app startup, well
        // before the user presses Play. Keep all tvOS session mutations on one
        // serial queue so a very early Play request cannot race this prewarm.
        tvAudioSessionQueue.async { [weak self] in
            var preparationError: String?
            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.playback, mode: .default, options: [])
                try session.setActive(true)
            } catch {
                preparationError = error.localizedDescription
            }
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.tvAudioSessionPreparationInFlight = false
                if let preparationError {
                    self.tvAudioSessionPrepared = false
                    self.diagnostic("TV AUDIO PREWARM FAILED: \(preparationError); \(self.audioSnapshot())")
                } else {
                    self.tvAudioSessionPrepared = true
                    self.diagnostic("TV AUDIO PREWARM COMPLETE: \(self.audioSnapshot())")
                }
            }
        }
        #endif
    }

    #if os(tvOS)
    #endif

    #if os(visionOS)
    /// Prepare the bundled pronunciation tables and the same system voice used
    /// for reading while the startup screen is visible. Render to discarded
    /// buffers, never to the speaker or the live narration synthesizer.
    func prepareVisionSpeech() async {
        guard !visionWarmupAttempted else { return }
        visionWarmupAttempted = true
        let started = ProcessInfo.processInfo.systemUptime
        let warmup = AVSpeechSynthesizer()
        let sample = AVSpeechUtterance(attributedString: Pronunciation.matched("Genesis Chapter one."))
        sample.voice = visionSystemVoice
        sample.rate = speechRate(2)
        warmup.write(sample, toBufferCallback: { [weak self] buffer in
            guard let pcm = buffer as? AVAudioPCMBuffer, pcm.frameLength == 0 else { return }
            Task { @MainActor [weak self] in
                self?.visionWarmupFinished = true
            }
        })
        // Never trap the app on Loading if the voice service is unavailable.
        while !visionWarmupFinished,
              ProcessInfo.processInfo.systemUptime - started < 3,
              !Task.isCancelled {
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
        if !visionWarmupFinished {
            warmup.stopSpeaking(at: .immediate)
        }
        diagnostic("VISION SPEECH PREWARM: completed=\(visionWarmupFinished); seconds=\(ProcessInfo.processInfo.systemUptime - started)")
    }
    #endif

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
        let table: [Float] = [0.40, 0.45, 0.50, 0.55]
        return min(AVSpeechUtteranceMaximumSpeechRate,
                   max(AVSpeechUtteranceMinimumSpeechRate, table[speed - 1]))
        #elseif os(tvOS)
        // Four simple Apple TV speed choices: Slow, Normal, Fast and Faster.
        // This tvOS-only table leaves Watch, iOS and visionOS unchanged.
        let speed = min(4, max(1, requested))
        let table: [Float] = [0.40, 0.50, 0.55, 0.60]
        return min(AVSpeechUtteranceMaximumSpeechRate,
                   max(AVSpeechUtteranceMinimumSpeechRate, table[speed - 1]))
        #elseif os(watchOS)
        let table: [Float] = [0.30, 0.40, 0.50, 0.60]
        return table[min(4, max(1, requested)) - 1]
        #else
        let speed = min(6, max(1, requested))
        let table: [Float] = [0.30, 0.40, 0.50, 0.60, 0.65, 1.00]
        return min(AVSpeechUtteranceMaximumSpeechRate,
                   max(AVSpeechUtteranceMinimumSpeechRate, table[speed - 1]))
        #endif
    }

    /// UTF-16 offsets are required for AVSpeechSynthesizer callback ranges.
    private func wordStarts(_ text: String) -> [Int] {
        #if os(watchOS)
        // Match spoken tokens in both strings. A printed ¶ or standalone
        // punctuation occupies space but must not advance the word index.
        let pattern = #"[\p{L}\p{N}]\S*"#
        #else
        let pattern = #"\S+"#
        #endif
        let length = (text as NSString).length
        guard length > 0,
              let regex = try? NSRegularExpression(pattern: pattern) else { return [] }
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

            #if os(tvOS)
            diagnostic("PLAN CUE SOURCE; kind=\(kind); raw=\(source.debugDescription); display=\(shown.debugDescription); containsPilcrow=\(source.contains("\u{00B6}"))")
            #endif

            #if os(tvOS)
            // Keep the printed pilcrow as a layout/paragraph marker only.
            // Passing U+00B6 directly to AVSpeech can produce a stray spoken
            // fragment at a verse boundary (the short "sh/zh" sound).
            // Replace it with whitespace so adjacent words remain separated;
            // the verse punctuation below supplies the audible paragraph pause.
            // Natural keeps the context and explicit respelling pass, but
            // avoids synthetic suffix breaks and per-word phonetic overrides.
            let corrected = Pronunciation.narrationText(trimmed)
                .replacingOccurrences(of: "\u{00B6}", with: " ")
                .split(whereSeparator: { $0.isWhitespace })
                .joined(separator: " ")
            #elseif os(watchOS)
            let corrected = Pronunciation.narrationText(trimmed)
            #else
            let corrected = Pronunciation.matched(trimmed).string
            #endif
            guard !corrected.isEmpty else { return }
            #if os(tvOS)
            diagnosticText("CUE \(kind) NORMALIZED", corrected)
            // TEMPORARY TEST: pass normalized words through unchanged.
            // This bypasses the letter-by-letter diagnostic spelling path.
            let spoken = numberedFront ? trimmed : corrected
            let mappedDisplayWords = displayWordStarts(shown)
            diagnosticText("CUE \(kind) SPOKEN (NORMALIZED PASSTHROUGH)", spoken)
            #else
            let spoken = numberedFront ? trimmed : corrected
            let mappedDisplayWords = displayWordStarts(shown)
            #endif

            if !text.isEmpty { text += " " }
            let location = (text as NSString).length
            text += spoken
            result.append(Cue(
                range: NSRange(location: location, length: (spoken as NSString).length),
                kind: kind,
                spokenWords: wordStarts(spoken),
                displayWords: mappedDisplayWords,
                displayLength: shown.count,
                spokenText: spoken
            ))

            // Punctuation provides natural prosody and deliberate stanza/page
            // breathing room without stopping/restarting the speech engine.
            let final = text.last ?? " "
            switch kind {
            case .heading, .frontLine:
                #if os(tvOS)
                // Do not use an ellipsis after Psalm stanza headings.
                // AVSpeech can produce an audible sibilant/breath-like fragment
                // at this boundary (notably after "Aleph"). A full stop plus
                // line break gives a clean pause without restarting speech.
                if !".!?;:…".contains(final) {
                    text += ".\n"
                } else {
                    text += "\n"
                }
                #elseif os(watchOS)
                // Printed title lines already have individual cues. Avoid
                // inserting an audible ellipsis at each visual line break.
                if case .heading = kind, !".!?;:…".contains(final) { text += "." }
                #else
                if !".!?;:…".contains(final) { text += " …" }
                #endif
            default:
                #if os(tvOS)
                switch kind {
                case .announcement, .front, .endLine, .end:
                    if kind == .announcement || kind == .front {
                        if !".!?;:…".contains(final) { text += "." }
                        text += "\n"
                    }
                default:
                    if stanzaBoundary {
                        // End the sentence before the next stanza. Do not
                        // soften a final period into a comma.
                        if ",;:".contains(final) { text.removeLast() }
                        if !".!?…".contains(final) { text += "." }
                        text += "\n"
                    } else if !".!?;:…".contains(final) {
                        // A line break after each verse gives tvOS speech a
                        // deliberate breath before the next verse, without
                        // splitting the continuous utterance or restarting audio.
                        text += ".\n"
                    } else {
                        text += "\n"
                    }
                }
                #else
                if !".!?;:…".contains(final) { text += "." }
                #endif
            }
        }

        if verse == nil || verse == 1 {
            // Restore the normal spoken book/chapter title and introductory
            // front matter on Apple TV as well as the other platforms.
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
        #if os(tvOS)
        diagnosticText("COMPLETE SPEECH PLAN", text)
        diagnostic("PLAN CUE SUMMARY: " + result.enumerated().map { index, cue in
            "\(index):\(cue.kind) range=\(cue.range.location)+\(cue.range.length) text=\(cue.spokenText.debugDescription)"
        }.joined(separator: " || "))
        #endif
        return (text, result)
    }

    func start(title: String, verses: [Verse], from verse: Int?, speed: Int,
               before: [String] = [], after: [String] = [],
               numberedFront: Bool = false, colophonLineCount: Int = 0,
               onFinished: @escaping () -> Void) {
        #if os(visionOS)
        visionStartUptime = ProcessInfo.processInfo.systemUptime
        #endif
        // Invalidate the previous playback synchronously before constructing a
        // new plan. Late callbacks can no longer affect the new chapter.
        #if os(tvOS)
        diagnostic("START REQUEST; title=\(title); fromVerse=\(verse.map(String.init) ?? "beginning"); active=\(active); speaking=\(synthesizer.isSpeaking); paused=\(synthesizer.isPaused); previousUtterances=\(utteranceBases.count)")
        #endif
        // A fresh Play must not run the full Stop lifecycle. In particular,
        // stopPlayback invokes onDidStop and tears down the TV narration host
        // even when AVSpeechSynthesizer is already idle. Only cancel when an
        // earlier utterance or active playback actually exists.
        let replacingPlayback = active || synthesizer.isSpeaking || synthesizer.isPaused ||
            !utteranceBases.isEmpty
        if replacingPlayback {
            stopPlayback(clearHandover: false, reason: "new start replaced previous playback")
        } else {
            completion = nil
            utteranceID = nil
            utteranceBases.removeAll(keepingCapacity: true)
            cues.removeAll(keepingCapacity: true)
            litCue = -1
            lastCallbackLocation = -1
            playing = false
            paused = false
            active = false
        }
        callbackMailbox.reset()
        #if os(tvOS)
        diagnostic("FRESH START RESET COMPLETE; callbacks=cleared; pauseOnStart=\(pauseOnStart)")
        #endif
        generation &+= 1
        let request = generation
        completion = onFinished
        pauseOnStart = false
        voiceProgress = false
        lastCallbackLocation = -1
        #if os(tvOS)
        lastCallbackUptime = nil
        #endif
        litCue = -1
        meter.characterOffset = 0
        meter.value = 0
        scrollMeter.value = 0


        #if os(watchOS) || os(iOS)
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .spokenAudio, options: [])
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

        #if os(visionOS)
        let visionVoice = visionSystemVoice
        #endif
        func makeUtterance(_ string: String) -> AVSpeechUtterance {
            let made = AVSpeechUtterance(attributedString: numberedFront ? NSAttributedString(string: string) : Pronunciation.pinPrepared(string))
            made.rate = speechRate(speed)
            #if os(visionOS)
            made.voice = visionVoice
            #elseif os(watchOS)
            made.voice = Self.standardBritishVoice() ?? Self.watchVoice()
            #elseif os(tvOS)
            #if targetEnvironment(simulator)
            made.voice = Self.britishVoice()
            #else
            made.voice = Self.standardBritishVoice()
            #endif
            #else
            made.voice = Self.standardBritishVoice()
            #endif
            #if os(watchOS)
            made.preUtteranceDelay = 0.25
            #endif
            made.postUtteranceDelay = 0.15
            return made
        }

        #if os(tvOS)
        diagnosticText("AVFOUNDATION INPUT", plan.0)
        diagnostic("AVFOUNDATION SUBMIT; rate=\(speechRate(speed)); voice=en-GB-preferred; stanzaPause=0.85")
        #endif
        #if os(tvOS) || os(watchOS)
        // Give every cue its own utterance so IPA word-range callbacks cannot
        // advance the verse before AVFoundation reports speech completion.
        let source = plan.0 as NSString
        var starts = [0]
        var pauses: [TimeInterval] = []
        for index in plan.1.indices.dropFirst() {
            let cue = plan.1[index]
            let delay: TimeInterval
            switch cue.kind {
            case .heading, .front, .endLine, .end: delay = 0.85
            case .frontLine: delay = 0.35
            case .verse:
                switch plan.1[index - 1].kind {
                case .front: delay = 0.75
                case .announcement: delay = 0.55
                default: delay = 0.18
                }
            case .announcement: delay = 0.18
            }
            starts.append(cue.range.location)
            pauses.append(delay)
        }
        let pieces: [(utterance: AVSpeechUtterance, base: Int)] = starts.enumerated().map { index, start in
            let hasNext = index + 1 < starts.count
            let end = hasNext ? starts[index + 1] : source.length
            let segment = makeUtterance(source.substring(with: NSRange(location: start, length: end - start)))
            // Apply the inter-section pause after lighting the incoming cue.
            segment.preUtteranceDelay = 0
            if hasNext { segment.postUtteranceDelay = 0 }
            return (segment, start)
        }
        #elseif os(visionOS)
        let pieces: [(utterance: AVSpeechUtterance, base: Int)] = plan.1.map { cue in
            let segment = makeUtterance(cue.spokenText)
            segment.preUtteranceDelay = 0.18
            segment.postUtteranceDelay = 0.12
            return (segment, cue.range.location)
        }
        #else
        let pieces: [(utterance: AVSpeechUtterance, base: Int)] = [(makeUtterance(plan.0), 0)]
        #endif
        guard let finalUtterance = pieces.last?.utterance else {
            note("Nothing to speak: no valid speech segments")
            completion = nil
            return
        }
        let queueSpeech: @MainActor () -> Void = { [weak self] in
            guard let self, self.generation == request else { return }
            self.cues = plan.1
            self.utteranceID = ObjectIdentifier(finalUtterance)
            self.utteranceBases = Dictionary(uniqueKeysWithValues: pieces.map { (ObjectIdentifier($0.utterance), $0.base) })
            #if os(tvOS)
            // Diagnostic isolation: silence tvOS focus-transition sounds before
            // the synthesizer is asked to produce its first audio frame.
            TVFocusSound.silenced = true
            TVFocusSound.coverVisibleViews()
            self.onWillStart?()
            #endif
            self.active = true
            self.playing = true
            self.paused = false
            #if !os(visionOS)
            self.light(plan.1[0].kind)
            #endif
            self.note("Starting reading: \(plan.1.count) cues, \(plan.0.count) characters, \(pieces.count) speech segment(s), voice \(finalUtterance.voice?.name ?? "system"), rate \(String(format: "%.2f", finalUtterance.rate))")
            #if os(tvOS)
            self.diagnostic("TV SPEECH QUEUED: chars=\((plan.0 as NSString).length); cues=\(plan.1.count); segments=\(pieces.count); rate=\(String(format: "%.2f", finalUtterance.rate)); audio=\(self.audioSnapshot())")
            #endif
            #if os(visionOS)
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: 50_000_000)
                guard let self, self.generation == request, self.active else { return }
                self.visionSegments = pieces.map { $0.utterance }
                self.light(plan.1[0].kind)
                self.speakVisionSegment(0, request: request)
            }
            #elseif os(tvOS) || os(watchOS)
            self.sections = pieces
            self.sectionDelays = [0.30] + pauses
            self.presentSection(0, request: request)
            #else
            for piece in pieces { self.synthesizer.speak(piece.utterance) }
            #endif
        }

        #if os(tvOS)
        if tvAudioSessionPrepared {
            // The route is already active before speech begins. Do not repeat
            // category/activation calls at the first utterance boundary.
            diagnostic("TV AUDIO PREWARM REUSED: \(audioSnapshot())")
            queueSpeech()
        } else {
            // Fallback for a Play press that arrives before app-start prewarm
            // completes, or if the audio session was reset by the system.
            diagnostic("TV AUDIO ACTIVATION BEGIN: \(audioSnapshot())")
            tvAudioSessionQueue.async { [weak self] in
                var configurationError: String?
                do {
                    let session = AVAudioSession.sharedInstance()
                    try session.setCategory(.playback, mode: .default, options: [])
                    try session.setActive(true)
                } catch {
                    configurationError = error.localizedDescription
                }
                Task { @MainActor [weak self] in
                    guard let self, self.generation == request else { return }
                    if let configurationError {
                        self.tvAudioSessionPrepared = false
                        self.note("Audio session could not be prepared: \(configurationError)")
                        self.diagnostic("TV AUDIO CONFIGURATION/ACTIVATION FAILED: \(configurationError)")
                        self.completion = nil
                        return
                    }
                    self.tvAudioSessionPrepared = true
                    self.diagnostic("TV AUDIO ACTIVE: \(self.audioSnapshot())")
                    queueSpeech()
                }
            }
        }
        #else
        queueSpeech()
        #endif
        // A request token guards the startup state if Stop or a new chapter
        // arrives before AVSpeechSynthesizer sends its first delegate callback.
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 500_000_000)
            guard let self, self.generation == request,
                  self.active, self.utteranceID == ObjectIdentifier(finalUtterance) else { return }
            #if os(tvOS)
            self.note("Narration request accepted by the Apple TV speech engine")
            #elseif !os(visionOS)
            self.note("Narration request accepted by the Watch speech engine")
            #endif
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

    #if os(tvOS) || os(watchOS)
    private func presentSection(_ index: Int, request: UInt64) {
        guard generation == request, active, sections.indices.contains(index),
              sectionDelays.indices.contains(index),
              let cueIndex = cues.firstIndex(where: { $0.range.location == sections[index].base }) else { return }
        sectionIndex = index
        litCue = cueIndex
        lastCallbackLocation = sections[index].base
        light(cues[cueIndex].kind)
        meter.characterOffset = 0
        meter.value = 0
        scrollMeter.value = 0
        let wait = UInt64(sectionDelays[index] * 1_000_000_000)
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: wait)
            guard let self else { return }
            while self.generation == request && self.active && self.paused {
                try? await Task.sleep(nanoseconds: 50_000_000)
            }
            guard self.generation == request, self.active, self.sectionIndex == index,
                  self.sections.indices.contains(index) else { return }
            self.synthesizer.speak(self.sections[index].utterance)
        }
    }
    #endif

    #if os(visionOS)
    private func speakVisionSegment(_ index: Int, request: UInt64) {
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 120_000_000)
            guard let self, self.generation == request, self.active else { return }
            while self.paused {
                try? await Task.sleep(nanoseconds: 50_000_000)
                guard self.generation == request, self.active else { return }
            }
            guard self.visionSegments.indices.contains(index) else { return }
            self.synthesizer.speak(self.visionSegments[index])
        }
    }
    #endif

    func toggle() {
        #if os(tvOS)
        let caller = Thread.callStackSymbols.dropFirst(1).prefix(10).joined(separator: " <- ")
        #endif
        if synthesizer.isPaused {
            #if os(tvOS)
            diagnostic("USER REQUEST: RESUME; cueIndex=\(litCue); caller=\(caller); audio=\(audioSnapshot())")
            #endif
            pauseOnStart = false
            synthesizer.continueSpeaking()
            paused = false
            playing = true
        } else if synthesizer.isSpeaking {
            #if os(tvOS)
            diagnostic("USER REQUEST: PAUSE; cueIndex=\(litCue); caller=\(caller); audio=\(audioSnapshot())")
            #endif
            pauseOnStart = true
            synthesizer.pauseSpeaking(at: .word)
            paused = true
            playing = false
        } else if active && playing {
            #if os(tvOS)
            diagnostic("USER REQUEST: PAUSE DURING WARM-UP; cueIndex=\(litCue); caller=\(caller); audio=\(audioSnapshot())")
            #endif
            // Pause is reflected immediately even while the voice warms up.
            pauseOnStart = true
            paused = true
            playing = false
        } else if active && paused {
            #if os(tvOS)
            diagnostic("USER REQUEST: RESUME DURING WARM-UP; cueIndex=\(litCue); caller=\(caller); audio=\(audioSnapshot())")
            #endif
            pauseOnStart = false
            paused = false
            playing = true
        }
    }

    func beginHandover(seconds: TimeInterval = 2.5) {
        handoverDeadline = Date().addingTimeInterval(seconds)
    }

    func stop() {
        #if os(tvOS)
        let caller = Thread.callStackSymbols.dropFirst(1).prefix(6).joined(separator: " <- ")
        diagnostic("STOP API CALLED; cueIndex=\(litCue); active=\(active); speaking=\(synthesizer.isSpeaking); paused=\(synthesizer.isPaused); caller=\(caller); audio=\(audioSnapshot())")
        #endif
        if let deadline = handoverDeadline, Date() < deadline {
            handoverDeadline = nil
            note("Stop deferred during title-page handover")
            return
        }
        stopPlayback(clearHandover: true, reason: "explicit stop()")
    }

    private func stopPlayback(clearHandover: Bool, reason: String) {
        #if os(tvOS)
        diagnostic("STOP PLAYBACK ENTER; reason=\(reason); active=\(active); speaking=\(synthesizer.isSpeaking); paused=\(synthesizer.isPaused); queued=\(utteranceBases.count); utterance=\(utteranceID.map { String(describing: $0) } ?? "none"); generation=\(generation)")
        #endif
        generation &+= 1
        callbackMailbox.reset()
        #if os(tvOS)
        diagnostic("FRESH STOP STATE CLEARED; callbackMailbox=empty; generation=\(generation)")
        #endif
        if clearHandover { handoverDeadline = nil }
        completion = nil
        pauseOnStart = false
        utteranceID = nil
        #if os(tvOS) || os(watchOS)
        sections.removeAll()
        sectionDelays.removeAll()
        #endif
        let hadQueuedSpeech = !utteranceBases.isEmpty
        utteranceBases.removeAll()
        cues.removeAll(keepingCapacity: false)
        litCue = -1
        lastCallbackLocation = -1
        meter.value = 0
        meter.characterOffset = 0
        if hadQueuedSpeech || synthesizer.isSpeaking || synthesizer.isPaused {
            #if os(tvOS)
            diagnostic("CALLING AV stopSpeaking(.immediate); hadQueued=\(hadQueuedSpeech); speaking=\(synthesizer.isSpeaking); paused=\(synthesizer.isPaused)")
            #endif
            synthesizer.stopSpeaking(at: .immediate)
        } else {
            #if os(tvOS)
            diagnostic("NO AV STOP SENT; synthesizer already idle")
            #endif
        }
        playing = false
        paused = false
        active = false
        #if os(tvOS)
        TVFocusSound.silenced = false
        onDidStop?()
        #endif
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

    private func apply(_ rawRange: NSRange, base: Int = 0) {
        let range = NSRange(location: rawRange.location + base, length: rawRange.length)
        guard range.location >= lastCallbackLocation else {
            return
        }
        #if os(tvOS)
        let callbackUptime = ProcessInfo.processInfo.systemUptime
        let callbackGap = lastCallbackUptime.map {
            String(format: "%.1fms", (callbackUptime - $0) * 1000)
        } ?? "first"
        lastCallbackUptime = callbackUptime
        #endif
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
        #if os(tvOS) || os(watchOS) || os(visionOS)
        // Only completion-driven section transitions may change the active cue.
        guard low == litCue || litCue == -1 else { return }
        #endif
        let cue = cues[low]
        let offset = max(0, range.location - cue.range.location)
        let word = cue.spokenWords.lastIndex(where: { $0 <= offset }) ?? 0
        #if os(watchOS)
        // Lead the wrapped-line transition by one word within the same
        // verse only. Never anticipate the next verse or skip a cue's start.
        let displayWord: Int
        if case .verse = cue.kind, low == litCue, word > 0 {
            displayWord = word + 1
        } else {
            displayWord = word
        }
        #else
        let displayWord = word
        #endif
        let displayOffset: Int
        if cue.displayWords.isEmpty {
            displayOffset = 0
        } else {
            displayOffset = cue.displayWords[min(displayWord, cue.displayWords.count - 1)]
        }

        voiceProgress = true
        if low != litCue {
            litCue = low
            light(cue.kind)
            #if os(tvOS)
            let label: String
            switch cue.kind {
            case .announcement: label = "BOOK/CHAPTER ANNOUNCEMENT"
            case .front: label = "FRONT MATTER"
            case .heading(let n): label = "STANZA HEADING verse \(n)"
            case .frontLine(let n): label = "FRONT LINE \(n + 1)"
            case .verse(let n): label = "VERSE \(n)"
            case .endLine(let n): label = "SUBSCRIPT/COLOPHON LINE \(n + 1)"
            case .end: label = "END MATTER"
            }
            let cueText = cue.spokenText
                .replacingOccurrences(of: "\n", with: " ")
                .replacingOccurrences(of: "\r", with: " ")
            diagnostic("CUE ENTER: \(label); text=\"\(cueText)\"; gap=\(callbackGap)")
            #endif
        }
        #if os(visionOS)
        meter.characterOffset = displayOffset
        meter.value = min(1, max(0, Double(displayOffset) / Double(max(1, cue.displayLength))))
        #else
        meter.characterOffset = displayOffset
        let progress = min(1, max(0,
            Double(displayOffset) / Double(max(1, cue.displayLength))))
        // Highlighting may lead by one word on Watch, but scrolling must not.
        // Use the actual spoken word for viewport movement so the preceding
        // line is not pulled away while it is still being read.
        meter.value = progress
        #if os(watchOS)
        let spokenOffset = cue.displayWords.isEmpty ? 0
            : cue.displayWords[min(word, cue.displayWords.count - 1)]
        scrollMeter.value = min(1, max(0,
            Double(spokenOffset) / Double(max(1, cue.displayLength))))
        #else
        scrollMeter.value = progress
        #endif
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
                guard self.owns(utterance), self.active else { return }
                self.apply(characterRange,
                           base: self.utteranceBases[ObjectIdentifier(utterance)] ?? 0)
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
                      self.utteranceBases[pending.utterance] != nil,
                      self.active else { return }
                self.apply(pending.range,
                           base: self.utteranceBases[pending.utterance] ?? 0)
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didStart utterance: AVSpeechUtterance) {
        let id = ObjectIdentifier(utterance)
        print("[KJB AUDIO DIAGNOSTICS] delegate didStart callback; utterance=\(id); synthesizer=\(ObjectIdentifier(synthesizer))")
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.diagnostic("DELEGATE DID START")
                guard self.owns(utterance) else { return }
                #if os(visionOS)
                if let started = self.visionStartUptime {
                    self.visionStartUptime = nil
                    self.diagnostic("VISION PLAY TO SPEECH START: seconds=\(ProcessInfo.processInfo.systemUptime - started)")
                }
                #endif
                self.note("SYNTH DID START; isSpeaking=\(self.synthesizer.isSpeaking); isPaused=\(self.synthesizer.isPaused)")
                #if os(tvOS)
                self.diagnostic("AUDIO AT SYNTH START: \(self.audioSnapshot())")
                #endif
                if self.pauseOnStart {
                    self.synthesizer.pauseSpeaking(at: .word)
                    self.paused = true
                    self.playing = false
                }
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didPause utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self, self.owns(utterance) else { return }
                self.note("SYNTH DID PAUSE; cueIndex=\(self.litCue); isSpeaking=\(self.synthesizer.isSpeaking); isPaused=\(self.synthesizer.isPaused)")
                #if os(tvOS)
                self.diagnostic("AUDIO AT SYNTH PAUSE: \(self.audioSnapshot())")
                #endif
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didContinue utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self, self.owns(utterance) else { return }
                self.note("SYNTH DID CONTINUE; cueIndex=\(self.litCue); isSpeaking=\(self.synthesizer.isSpeaking); isPaused=\(self.synthesizer.isPaused)")
                #if os(tvOS)
                self.diagnostic("AUDIO AT SYNTH CONTINUE: \(self.audioSnapshot())")
                #endif
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didCancel utterance: AVSpeechUtterance) {
        let id = ObjectIdentifier(utterance)
        print("[KJB AUDIO DIAGNOSTICS] delegate didCancel callback; utterance=\(id); synthesizer=\(ObjectIdentifier(synthesizer))")
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.diagnostic("DELEGATE DID CANCEL")
                #if os(tvOS)
                #endif
                guard self.owns(utterance) else {
                    self.diagnostic("CANCEL CALLBACK IS STALE/UNOWNED")
                    return
                }
                self.note("SYNTH DID CANCEL; active=\(self.active); cueIndex=\(self.litCue); isSpeaking=\(self.synthesizer.isSpeaking)")
                #if os(tvOS)
                self.diagnostic("AUDIO AT SYNTH CANCEL: \(self.audioSnapshot())")
                #endif
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didFinish utterance: AVSpeechUtterance) {
        let id = ObjectIdentifier(utterance)
        print("[KJB AUDIO DIAGNOSTICS] delegate didFinish callback; utterance=\(id); synthesizer=\(ObjectIdentifier(synthesizer))")
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.diagnostic("DELEGATE DID FINISH")
                #if os(tvOS)
                #endif
                #if os(tvOS) || os(watchOS)
                guard self.active, self.sections.indices.contains(self.sectionIndex),
                      self.sections[self.sectionIndex].utterance === utterance else { return }
                if self.sectionIndex + 1 < self.sections.count {
                    self.utteranceBases.removeValue(forKey: ObjectIdentifier(utterance))
                    let next = self.sectionIndex + 1
                    let request = self.generation
                    Task { @MainActor [weak self] in
                        try? await Task.sleep(nanoseconds: 100_000_000)
                        guard let self, self.generation == request, self.active else { return }
                        self.presentSection(next, request: request)
                    }
                    return
                }
                self.sections.removeAll()
                self.sectionDelays.removeAll()
                #endif
                #if os(visionOS)
                if self.active, let base = self.utteranceBases[ObjectIdentifier(utterance)],
                   let index = self.cues.firstIndex(where: { $0.range.location == base }),
                   index + 1 < self.cues.count {
                    self.litCue = index + 1
                    self.meter.characterOffset = 0
                    self.meter.value = 0
                    self.light(self.cues[index + 1].kind)
                    self.speakVisionSegment(index + 1, request: self.generation)
                    return
                }
                #endif
                guard self.utteranceID == ObjectIdentifier(utterance),
                      self.active else { return }

                let finished = self.completion
                self.completion = nil
                self.note("SYNTH DID FINISH; active=\(self.active); cueIndex=\(self.litCue)")
                #if os(tvOS)
                self.diagnostic("AUDIO AT SYNTH FINISH: \(self.audioSnapshot())")
                #endif
                self.utteranceID = nil
                self.utteranceBases.removeAll()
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