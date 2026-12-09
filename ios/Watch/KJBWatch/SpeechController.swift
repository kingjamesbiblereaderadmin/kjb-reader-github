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
        let stamp = String(format: "%.3f", Date().timeIntervalSince1970)
        let entry = "\(stamp)  \(message)"
        // Xcode: every audio event is written directly to the debug console.
        print("[KJB AUDIO DIAGNOSTICS] \(entry)")
        let prior = UserDefaults.standard.string(forKey: "voice.tvDiagnosticLog") ?? ""
        let lines = (prior.split(separator: "\n").map(String.init) + [entry]).suffix(320)
        diagnosticLog = lines.joined(separator: "\n")
        UserDefaults.standard.set(diagnosticLog, forKey: "voice.tvDiagnosticLog")
    }

    #if os(tvOS)
    /// Emit exact queued text and every Unicode scalar, including invisible marks.
    private func diagnosticText(_ label: String, _ value: String) {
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
    /// The current reading is one continuous utterance, mapped to its starting
    /// offset in the full plan. Keeping a single utterance avoids audio gaps and
    /// transition artefacts between announcements, headings and verses.
    private var utteranceBases: [ObjectIdentifier: Int] = [:]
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
    /// The silent render must finish before the first audible utterance begins.
    private let warmUpSynthesizer = AVSpeechSynthesizer()
    private var enginePrimed = false
    private var enginePriming = false
    private var pendingStart: (() -> Void)?
    private var audioDiagnosticObservers: [NSObjectProtocol] = []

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
        #if os(watchOS) || os(iOS) || os(tvOS)
        let session = AVAudioSession.sharedInstance()
        #if os(tvOS)
        try? session.setCategory(.playback, mode: .default, options: [])
        #else
        try? session.setCategory(.playback, mode: .spokenAudio, options: [])
        #endif
        try? session.setActive(true)
        #endif
        #if os(tvOS)
        installAudioDiagnostics()
        diagnostic("AUDIO PREPARED: \(audioSnapshot())")
        primeEngine()
        #endif
    }

    #if os(tvOS)
    /// Render a short utterance silently and mark the engine ready only when
    /// AVFoundation sends its terminal, zero-length PCM buffer.
    private func primeEngine() {
        guard !enginePrimed, !enginePriming else { return }
        enginePriming = true
        note("SILENT SPEECH ENGINE WARM-UP STARTED")
        let warm = AVSpeechUtterance(string: "One. Two. Three. Four.")
        warm.voice = Self.standardBritishVoice()
        warm.rate = speechRate(5)
        warmUpSynthesizer.write(warm) { [weak self] buffer in
            guard let pcm = buffer as? AVAudioPCMBuffer, pcm.frameLength == 0 else { return }
            Task { @MainActor [weak self] in
                guard let self, self.enginePriming else { return }
                // write() renders into a buffer and never opens the audio
                // output. The stray sound only happens on the very first
                // utterance spoken by the real synthesizer, so warm that one
                // too: speak a silent utterance through it and wait for it.
                self.warmOutputPath()
            }
        }
    }

    private var warmUtteranceID: ObjectIdentifier?

    /// Speaks one volume-0 utterance through the real synthesizer so its output
    /// path is already running before the first audible chapter begins.
    private func warmOutputPath() {
        guard warmUtteranceID == nil else { return }
        let silent = AVSpeechUtterance(string: "Amen.")
        silent.voice = Self.standardBritishVoice()
        silent.rate = speechRate(8)
        silent.volume = 0
        silent.preUtteranceDelay = 0
        silent.postUtteranceDelay = 0
        warmUtteranceID = ObjectIdentifier(silent)
        note("SILENT OUTPUT WARM-UP STARTED")
        synthesizer.speak(silent)
        // Never let Play wait on the warm-up for long.
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 3_000_000_000)
            self?.finishWarmUp()
        }
    }

    private func finishWarmUp() {
        guard enginePriming else { return }
        enginePriming = false
        enginePrimed = true
        warmUtteranceID = nil
        note("SILENT SPEECH ENGINE WARM-UP COMPLETE")
        let pending = pendingStart
        pendingStart = nil
        pending?()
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
        let table: [Float] = [0.25, 0.32, 0.40, 0.48]
        return min(AVSpeechUtteranceMaximumSpeechRate,
                   max(AVSpeechUtteranceMinimumSpeechRate, table[speed - 1]))
        #elseif os(tvOS)
        // TEMPORARY DIAGNOSTIC BUILD: force the slowest supported test rate
        // so individual word pronunciation can be inspected without changing
        // the continuous-utterance or cue-boundary implementation.
        _ = requested
        return max(AVSpeechUtteranceMinimumSpeechRate,
                   min(AVSpeechUtteranceMaximumSpeechRate, 0.15))
        #else
        let speed = min(6, max(1, requested))
        let table: [Float] = [0.30, 0.40, 0.50, 0.60, 0.65, 1.00]
        return min(AVSpeechUtteranceMaximumSpeechRate,
                   max(AVSpeechUtteranceMinimumSpeechRate, table[speed - 1]))
        #endif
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

    #if os(tvOS)
    /// TEMPORARY DIAGNOSTIC: spell every spoken word one letter at a time.
    /// The printed text is untouched; each spoken letter maps back to its
    /// original displayed word so the reader highlight remains on that word.
    private func spellOutForDiagnostic(_ source: String, display: String) -> (String, [Int]) {
        let names: [Character: String] = [
            "a":"ay", "b":"bee", "c":"see", "d":"dee", "e":"ee",
            "f":"ef", "g":"jee", "h":"aitch", "i":"eye", "j":"jay",
            "k":"kay", "l":"el", "m":"em", "n":"en", "o":"oh",
            "p":"pee", "q":"cue", "r":"ar", "s":"ess", "t":"tee",
            "u":"you", "v":"vee", "w":"double you", "x":"ex",
            "y":"why", "z":"zee"
        ]
        let sourceNS = source as NSString
        let full = NSRange(location: 0, length: sourceNS.length)
        guard let regex = try? NSRegularExpression(pattern: "[A-Za-z]+") else {
            return (source, displayWordStarts(display))
        }
        let displayStarts = displayWordStarts(display)
        var output = ""
        var mappedStarts: [Int] = []
        var cursor = 0
        var wordIndex = 0
        for match in regex.matches(in: source, range: full) {
            let separator = sourceNS.substring(with: NSRange(location: cursor, length: match.range.location - cursor))
            output += separator
            let word = sourceNS.substring(with: match.range)
            let displayStart = displayStarts.isEmpty ? 0 : displayStarts[min(wordIndex, displayStarts.count - 1)]
            for (letterIndex, letter) in word.lowercased().enumerated() {
                if !output.isEmpty && output.last?.isWhitespace == false { output += ", " }
                else if !output.isEmpty && !output.hasSuffix(" ") { output += " " }
                let spokenLetter = names[letter] ?? String(letter)
                mappedStarts.append(displayStart)
                if spokenLetter.contains(" ") { mappedStarts.append(displayStart) }
                output += spokenLetter
            }
            cursor = NSMaxRange(match.range)
            wordIndex += 1
        }
        if cursor < sourceNS.length {
            output += sourceNS.substring(from: cursor)
        }
        return (output, mappedStarts)
    }
    #endif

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
            diagnostic("PLAN CUE SOURCE; kind=\(kind); raw=\(source.debugDescription); display=\(shown.debugDescription); containsPilcrow=\(source.contains("\\u{00B6}"))")
            #endif

            #if os(watchOS) || os(tvOS)
            let corrected = Pronunciation.matched(trimmed).string
            #else
            let corrected = trimmed
            #endif
            guard !corrected.isEmpty else { return }
            #if os(tvOS)
            diagnosticText("CUE \(kind) NORMALIZED", corrected)
            let diagnosticSpeech = spellOutForDiagnostic(corrected, display: shown)
            let spoken = diagnosticSpeech.0
            let mappedDisplayWords = diagnosticSpeech.1
            diagnosticText("CUE \(kind) SPOKEN LETTERS", diagnosticSpeech.0)
            #else
            let spoken = corrected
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
                // Keep the complete heading/subscript audible before the next
                // cue. An ellipsis creates a measured prosodic pause without
                // ending or restarting the continuous AVSpeechUtterance.
                if !".!?;:…".contains(final) {
                    text += " …"
                }
                #else
                if !".!?;:…".contains(final) { text += " …" }
                #endif
            default:
                #if os(tvOS)
                switch kind {
                case .announcement, .front, .endLine, .end:
                    // Give book/chapter announcements and introductory
                    // superscriptions room to finish before the next cue.
                    // Ellipsis is a pause within the same utterance, not an
                    // audio-engine stop/start. Colophon/end cues retain their
                    // natural continuation unless they are the final text.
                    if kind == .announcement || kind == .front {
                        // Keep the clean full-stop boundary (an ellipsis caused
                        // an unwanted transition sound), then use a line break for
                        // a slightly longer breath before the first stanza/subscript.
                        if !".!?;:…".contains(final) { text += ".\\n" }
                    }
                default:
                    if stanzaBoundary {
                        // Keep the final verse of a Psalm 119 stanza connected
                        // to the following stanza heading.
                        if final == "." {
                            text.removeLast()
                            text += ","
                        } else if !".!?;:,".contains(final) {
                            text += ","
                        }
                    } else if !".!?;:…".contains(final) {
                        text += "."
                    }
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
        // Invalidate the previous playback synchronously before constructing a
        // new plan. Late callbacks can no longer affect the new chapter.
        #if os(tvOS)
        diagnostic("START REQUEST; title=\(title); fromVerse=\(verse.map(String.init) ?? "beginning"); active=\(active); speaking=\(synthesizer.isSpeaking); paused=\(synthesizer.isPaused); previousUtterances=\(utteranceBases.count)")
        #endif
        stopPlayback(clearHandover: false, reason: "new start replaced previous playback")
        callbackMailbox.reset()
        #if os(tvOS)
        diagnostic("FRESH START RESET COMPLETE; callbacks=cleared; pendingStart=\(pendingStart == nil ? "nil" : "present"); pauseOnStart=\(pauseOnStart)")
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

        #if os(tvOS)
        if !enginePrimed {
            pendingStart = { [weak self] in
                guard let self, self.generation == request else { return }
                self.start(title: title, verses: verses, from: verse, speed: speed,
                           before: before, after: after,
                           numberedFront: numberedFront,
                           colophonLineCount: colophonLineCount,
                           onFinished: onFinished)
            }
            note("WAITING FOR SILENT SPEECH ENGINE WARM-UP")
            primeEngine()
            return
        }
        #endif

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

        func makeUtterance(_ string: String) -> AVSpeechUtterance {
            let made = AVSpeechUtterance(string: string)
            made.rate = speechRate(speed)
            #if os(visionOS)
            made.voice = nil
            #elseif os(watchOS)
            made.voice = Self.watchVoice()
            #else
            made.voice = Self.standardBritishVoice()
            #endif
            #if os(watchOS)
            made.preUtteranceDelay = 0.25
            #endif
            made.postUtteranceDelay = 0.15
            return made
        }

        // Speak the complete plan in one AVSpeechUtterance on every platform.
        // Book/chapter announcements, subscripts, stanza headings and verses
        // remain separate progress cues, but no longer stop/restart audio at
        // their boundaries. Punctuation in makePlan supplies natural phrasing.
        #if os(tvOS)
        diagnosticText("AVFOUNDATION INPUT", plan.0)
        diagnostic("AVFOUNDATION SUBMIT; rate=\(speechRate(speed)); voice=\(Self.standardBritishVoice()?.identifier ?? "system-default"); postDelay=0.15")
        #endif
        let utterance = makeUtterance(plan.0)
        let pieces: [(utterance: AVSpeechUtterance, base: Int)] = [(utterance, 0)]
        cues = plan.1
        utteranceID = ObjectIdentifier(utterance)
        utteranceBases = Dictionary(uniqueKeysWithValues: pieces.map { (ObjectIdentifier($0.utterance), $0.base) })
        #if os(tvOS)
        onWillStart?()
        #endif
        active = true
        playing = true
        paused = false
        light(cues[0].kind)
        note("Starting continuous reading: \(cues.count) cues, \(plan.0.count) characters, voice \(utterance.voice?.name ?? "system"), rate \(String(format: "%.2f", utterance.rate))")

        // The synthesizer owns one continuous utterance for the entire reading.
        // Cue callbacks still identify announcements, headings and individual
        // verses, without queuing separate speech segments at those boundaries.
        #if os(tvOS)
        diagnostic("SPEAK REQUEST: chars=\((plan.0 as NSString).length); cues=\(plan.1.count); rate=\(String(format: "%.2f", utterance.rate)); voice=\(utterance.voice?.name ?? "system"); preDelay=\(utterance.preUtteranceDelay); postDelay=\(utterance.postUtteranceDelay)")
        diagnostic("AUDIO AT SPEAK REQUEST: \(audioSnapshot())")
        #endif
        for piece in pieces { synthesizer.speak(piece.utterance) }
        // A request token guards the startup state if Stop or a new chapter
        // arrives before AVSpeechSynthesizer sends its first delegate callback.
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 500_000_000)
            guard let self, self.generation == request,
                  self.active, self.utteranceID == ObjectIdentifier(utterance) else { return }
            #if os(tvOS)
            self.note("Narration request accepted by the Apple TV speech engine")
            #else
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
        pendingStart = nil
        diagnostic("FRESH STOP STATE CLEARED; pendingStart=nil; callbackMailbox=empty; generation=\(generation)")
        #endif
        if clearHandover { handoverDeadline = nil }
        completion = nil
        pauseOnStart = false
        utteranceID = nil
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
            diagnostic("CUE ENTER: \(label); text=\"\(cueText)\"; callbackOffset=\(range.location); cueRange=\(cue.range.location)..<\(NSMaxRange(cue.range)); cueIndex=\(low); callbackGap=\(callbackGap); uptime=\(String(format: "%.3f", callbackUptime)); audio=\(audioSnapshot())")
            #endif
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
                self.diagnostic("DELEGATE DID START; utterance=\(id); owned=\(self.owns(utterance)); activeID=\(self.utteranceID.map { String(describing: $0) } ?? "none"); speaking=\(self.synthesizer.isSpeaking); paused=\(self.synthesizer.isPaused)")
                guard self.owns(utterance) else { return }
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
                self.diagnostic("DELEGATE DID CANCEL; utterance=\(id); owned=\(self.owns(utterance)); activeID=\(self.utteranceID.map { String(describing: $0) } ?? "none"); active=\(self.active); speaking=\(self.synthesizer.isSpeaking); paused=\(self.synthesizer.isPaused); generation=\(self.generation)")
                #if os(tvOS)
                if self.warmUtteranceID == id {
                    self.diagnostic("WARM-UP UTTERANCE CANCELLED")
                    self.finishWarmUp()
                    return
                }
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
                self.diagnostic("DELEGATE DID FINISH; utterance=\(id); activeID=\(self.utteranceID.map { String(describing: $0) } ?? "none"); owned=\(self.owns(utterance)); active=\(self.active); speaking=\(self.synthesizer.isSpeaking); paused=\(self.synthesizer.isPaused)")
                #if os(tvOS)
                if self.warmUtteranceID == ObjectIdentifier(utterance) {
                    self.finishWarmUp()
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