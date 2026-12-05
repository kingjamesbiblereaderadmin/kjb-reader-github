import AVFoundation
import SwiftUI

/// Reads a chapter aloud with the watch's own voice, verse by verse, and tells
/// the reader which verse is being spoken so it can be highlighted. (The phone
/// app's recorded voice is far too large to carry on a watch.)
/// Owner 2026-12-05: the word-by-word position of the voice, kept apart from the
/// rest of the speech state so only the view that follows it redraws.
final class SpeechMeter: ObservableObject {
    @Published var value: Double = 0
}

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
        /// Owner 2026-12-05: a stanza or section heading, carrying the verse it
        /// opens, so the reader can light the stanza and the verse together.
        case heading(Int)
        /// Owner 2026-12-05: one line of a title page, numbered, so the page can
        /// follow the voice down its own lines instead of sitting still while it
        /// is read.
        case frontLine(Int)
        case verse(Int)
        /// One printed colophon line, highlighted independently as it is read.
        case endLine(Int)
        case end
    }
    @Published private(set) var active = false
    /// Owner 2026-12-05: true while the voice is on a stanza or section heading,
    /// so the stanza is the only thing lit and the verse under it waits its turn.
    var onHeading: Bool {
        if case .heading = spoken { return true }
        return false
    }
    /// Owner 2026-12-05: how far the voice is through the verse being spoken.
    /// It changes several times a second, so it lives in its own object: a reader
    /// that does not follow the voice inside a verse is never redrawn for it,
    /// which is what made every press on the headset feel slow while reading.
    let meter = SpeechMeter()

    private let synth = AVSpeechSynthesizer()
    /// One part of what is being read: the stretch of the utterance that carries
    /// it, and what it is, so the highlight can follow the voice inside a single
    /// utterance.
    private struct Segment {
        let range: NSRange
        let spoken: Spoken
        // Word positions in the spoken string are not always the same length as
        // the printed text (Watch pronunciation substitutions can expand names).
        // Keep a word-for-word map so the visible line wash follows the printed
        // word the voice is actually saying, rather than a mismatched character %
        let spokenWordStarts: [Int]
        let displayWordStarts: [Int]
        let displayLength: Int
    }

    private func wordStarts(in text: String) -> [Int] {
        let ns = text as NSString
        guard ns.length > 0,
              let regex = try? NSRegularExpression(pattern: #"\S+"#) else { return [] }
        return regex.matches(in: text, range: NSRange(location: 0, length: ns.length))
            .map { $0.range.location }
    }
    private var segments: [Segment] = []
    /// The words handed to the voice, and the furthest part lit so far, so the
    /// highlight only ever moves forward.
    private var spokenText = ""
    private var litIndex = 0
    private var lastUtterance: ObjectIdentifier?
    private var onFinished: (() -> Void)?
    private var generation = 0
    /// Owner 2026-12-05: whether the voice has reported that it began. The
    /// headset can take a second to start, and isSpeaking is false until it does,
    /// so the retry used to fire on a voice that was already on its way and
    /// queue a second reading behind it, which was heard as a long silence.
    private var voiceStarted = false
    /// A pause can arrive before the headset reports that speech has begun.
    private var pauseWhenStarted = false
    private var voiceProgress = false
    /// AVSpeechSynthesizer reports word ranges in order, but each callback is
    /// hopped onto MainActor separately. Ignore an older queued callback if a
    /// newer range has already been applied, so the highlight cannot fall behind.
    private var lastCallbackLocation = -1
    /// Limit Watch-only visual progress publications so word callbacks do not
    /// make SwiftUI redraw and relayout the reader for every spoken word.
    private var lastMeterSegmentIndex = -1
    private var lastMeterValue = 0.0
    /// Watch audio-session status, configured lazily on the first playback
    /// request so app startup and menu interaction never wait for audio setup.
    private var watchSessionStatus = "not configured"
    private var watchSessionConfigured = false
    /// Owner 2026-12-04: the last thing the voice did, kept where Settings can
    /// show it, so a silent watch can say why it is silent.
    @Published private(set) var lastEvent: String =
        UserDefaults.standard.string(forKey: "voice.lastEvent") ?? "none yet"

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
        #if os(watchOS) || os(visionOS)
        // Owner 2026-12-04: on the watch and in the headset, take the system's own
        // British voice. The quality-sorted pick can land on a premium voice that
        // was never downloaded, and a missing voice speaks nothing at all.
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

    /// Prefer Apple's compact/default British English voice. Do not select
    /// enhanced or premium catalogue voices on Watch.
    static func standardBritishVoice() -> AVSpeechSynthesisVoice? {
        let voices = AVSpeechSynthesisVoice.speechVoices()
        return voices.first {
            $0.language == "en-GB"
                && $0.quality == .default
                && !$0.voiceTraits.contains(.isNoveltyVoice)
        } ?? AVSpeechSynthesisVoice(language: "en-GB")
    }

    private func rate(_ speedAsked: Int) -> Float {
        // Owner 2026-12-05: a speed stored above six, from before the range was
        // narrowed, is read as six rather than running past the scale.
        #if os(visionOS)
        let speed = min(4, max(1, speedAsked))
        #else
        let speed = min(6, max(1, speedAsked))
        #endif
        // Owner 2026-12-05: 5 is the voice's own pace. A step down is gentle, a
        // step up is twice as wide, because the top of the range is where the
        // reading actually feels quick: 10 reaches the fastest the voice allows,
        // twice the normal pace, instead of the 1.5 times the old steps gave.
        let base = Double(AVSpeechUtteranceDefaultSpeechRate)
        // Owner 2026-12-05: every platform offers six steps, and they are spread
        // across the range the ten old steps covered: step 6 is the fastest the
        // voice allows, twice the normal pace, so the top of the scale is not a
        // step short of it and 5 stays close to the voice's own pace.
        // Owner 2026-12-05: an explicit table, because the arithmetic that spread
        // six steps across the old ten made step 5 fast enough to be called
        // blazing (0.8, against the voice's own 0.5). Step 4 keeps exactly the
        // pace the television already gives it, 5 is a step above that, and 6 is
        // still the fastest the voice allows.
        // Owner 2026-12-05: the pace is each app's own, not shared. Only the
        // television's third step was too slow, so only the television is a tenth
        // faster there; the watch and the headset keep 0.50 and are untouched.
        #if os(tvOS)
        let table: [Float] = [0.30, 0.40, 0.55, 0.60, 0.65, 1.00]
        #elseif os(visionOS)
        let table: [Float] = [0.25, 0.32, 0.40, 0.48]
        #else
        let table: [Float] = [0.30, 0.40, 0.50, 0.60, 0.65, 1.00]
        #endif
        let value = table[speed - 1]
        return Float(min(Double(AVSpeechUtteranceMaximumSpeechRate),
                         max(Double(AVSpeechUtteranceMinimumSpeechRate), Double(value))))
    }

    /// Owner 2026-12-04: the superscription, the section headings, the colophon
    /// and the closing markers are read as well, not just the numbered verses.
    func start(title: String, verses: [Verse], from verse: Int?, speed: Int,
               before: [String] = [], after: [String] = [], numberedFront: Bool = false,
               colophonLineCount: Int = 0,
               onFinished: @escaping () -> Void) {
        stop()
        generation += 1
        voiceStarted = false
        pauseWhenStarted = false
        voiceProgress = false
        lastCallbackLocation = -1
        lastMeterSegmentIndex = -1
        lastMeterValue = 0
        self.onFinished = onFinished
        var sessionInfo = "none"
        #if os(visionOS)
        // Let visionOS own the app session. Avoid route/category queries on the
        // main actor during the user's Play interaction.
        synth.usesApplicationAudioSession = false
        sessionInfo = "visionOS synthesizer-managed output"
        #elseif os(watchOS)
        let session = AVAudioSession.sharedInstance()
        do {
            // Re-assert and activate the playback session before every chapter
            // or title-page narration. A previous chapter may have allowed the
            // system to deactivate or change the audio route.
            // Spoken-audio mode gives watchOS the correct routing and audio
            // handling for narration rather than treating Bible reading as
            // generic media playback.
            try session.setCategory(.playback, mode: .spokenAudio, options: [])
            try session.setActive(true, options: [])
            watchSessionConfigured = true
            watchSessionStatus = "playback session active for this narration"
        } catch {
            watchSessionConfigured = false
            watchSessionStatus = "configuration error: \(error.localizedDescription)"
            note("cannot start narration: audio session activation failed — \(error.localizedDescription)")
            active = false
            playing = false
            paused = false
            segments = []
            return
        }
        let route = session.currentRoute.outputs.map { $0.portType.rawValue }.joined(separator: ",")
        sessionInfo = "\(session.category.rawValue) \(session.mode.rawValue) route \(route.isEmpty ? "none" : route) volume \(String(format: "%.2f", session.outputVolume)) \(watchSessionStatus)"
        #elseif os(tvOS)
        let session = AVAudioSession.sharedInstance()
        do {
            // Apple TV must have its playback session active before the first
            // utterance is submitted. Without this, the first verse can be
            // reported as started while the audio route is not yet ready.
            try session.setCategory(.playback, mode: .spokenAudio, options: [])
            try session.setActive(true, options: [])
        } catch {
            note("cannot start narration: tvOS audio-session activation failed — \(error.localizedDescription)")
            active = false
            playing = false
            paused = false
            segments = []
            return
        }
        let route = session.currentRoute.outputs.map { $0.portType.rawValue }.joined(separator: ",")
        sessionInfo = "\(session.category.rawValue) \(session.mode.rawValue) route \(route.isEmpty ? "none" : route) volume \(String(format: "%.2f", session.outputVolume)) playback session active"

        #elseif os(iOS)
        let session = AVAudioSession.sharedInstance()
        var trouble = "no error"
        do {
            try session.setCategory(.playback, mode: .spokenAudio, options: [])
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
        var parts: [(NSRange, Spoken, [Int], [Int], Int)] = []
        func add(_ piece: String, _ tag: Spoken, display displayPiece: String? = nil) {
            let trimmed = piece.trimmingCharacters(in: .whitespacesAndNewlines)
            let displayText = (displayPiece ?? piece).trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty else { return }
            // Owner 2026-12-04: the device voice gets the app's own
            // pronunciation corrections, the same ones the recorded clips are
            // built from, before it is handed the words.
            // Owner 2026-12-04: the voice is handed the words exactly as they
            // are printed. No respelling and no phonetic pins, so nothing stands
            // between the text and the device's own reading of it.
            // Owner 2026-12-05: on the watch, archaic words and Bible names get
            // the same corrections as the main app.
            #if os(watchOS) || os(tvOS)
            // Keep the app's pronunciation substitutions on both Watch and TV.
            let spoken = Pronunciation.matched(trimmed)
            #else
            let spoken = NSAttributedString(string: trimmed)
            #endif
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
            if let last = plain.last, !".!?;:\u{2026}".contains(last) {
                combined.append(NSAttributedString(string: "."))
                plain += "."
            }
            // Owner 2026-12-05: every verse, heading, colophon line and closing
            // marker is followed by a beat before the next one begins. Without it
            // the voice ran straight on into the next part while the wash still
            // sat on the last words of the one before, so the voice was heard
            // ahead of the light. The ellipsis is not spoken; it is the pause.
            // Owner 2026-12-05: the ellipsis is a long stall, and after every
            // verse it held the voice back longer than the light needed, which
            // was heard as an ellipsis at the end of each one. After a verse, a
            // colophon line or a closing marker the full stop above is the whole
            // beat; only a stanza name and a title-page line keep the long hold,
            // where the page waits on the name.
            switch tag {
            case .heading:
                // Give the stanza heading a deliberate beat before its opening
                // verse. The heading and verse remain in one utterance, so this
                // creates a pause without starting a second voice over the first.
                combined.append(NSAttributedString(string: " …"))
                plain += " …"
            case .frontLine:
                // Keep the title-page line hold.
                combined.append(NSAttributedString(string: " ."))
                plain += " ."
            default:
                break
            }
            let displayLength = (displayText as NSString).length
            parts.append((NSRange(location: location,
                                  length: (spokenPlain as NSString).length),
                          tag,
                          wordStarts(in: spokenPlain),
                          wordStarts(in: displayText),
                          displayLength))
        }
        if verse == nil || verse == 1 {
            add(title, .announcement)
            // Owner 2026-12-05: a title page numbers its lines, so the page can
            // scroll to the one being read.
            for (index, line) in before.enumerated() where !line.isEmpty {
                add(line, numberedFront ? .frontLine(index) : .front)
            }
        }
        for item in verses where item.n >= (verse ?? 1) {
            // Owner 2026-12-05: a stanza name is said as its own sentence and
            // then held. The hold is written into the words, not made by pausing
            // the voice: a pause mid-utterance made the voice start the name
            // again, which is what repeated ALEPH. An ellipsis is not spoken and
            // gives the reader the beat they need before the verse.
            if let heading = item.h { // The device voice spells "Vau" out letter by letter, so it is
            // handed the sound instead. The printed name is unchanged.
            add(heading.capitalized.replacingOccurrences(of: "Vau", with: "Vaw"),
                    .heading(item.n), display: heading.uppercased()) }
            add(item.t.plainVerse, .verse(item.n))
        }
        // Owner 2026-12-05: the reading always runs to the end of the chapter, so
        // the colophon and the closing marker belong to it however it began. They
        // were added only when the chapter started at no verse at all, and the
        // television always starts from the verse the remote rests on, so a book's
        // last words and its closing marker were never read there.
        for (index, line) in after.enumerated() where !line.isEmpty {
            add(line, index < colophonLineCount ? .endLine(index) : .end)
        }
        guard !parts.isEmpty else {
            note("nothing to say: \(verses.count) verses, \(before.count) front, title \(title.count) chars")
            return
        }
        // Owner 2026-12-04: nothing attributed is left to carry, so the
        // utterance is built from a plain string again, the way it was before the
        // pronunciation tags were tried. The watch stayed silent on the
        // attributed form while the voice still reported that it had started.
        // Owner 2026-12-05: watchOS can report that an attributed utterance
        // started while producing no audible speech. Use the same plain-text
        // utterance on every platform; verse/word highlighting continues to use
        // the separately retained segment ranges above.
        let utterance = AVSpeechUtterance(string: plain)
        utterance.rate = rate(speed)
        #if os(visionOS)
        // Use the voice selected by the user's visionOS system settings.
        // A nil voice lets AVSpeechSynthesizer choose the system default.
        utterance.voice = nil
        #elseif os(tvOS) || os(watchOS)
        // Use the standard installed British voice on TV and Watch. A catalogue
        // voice can still be warming up on the first request after launch.
        utterance.voice = SpeechController.standardBritishVoice()
        // Let the playback route and speech engine settle before the first
        // phoneme, preventing a clipped or distorted opening sound.
        utterance.preUtteranceDelay = 0.35
        #else
        utterance.voice = SpeechController.britishVoice()
        #endif
        utterance.postUtteranceDelay = 0.2
        segments = parts.map {
            Segment(range: $0.0, spoken: $0.1,
                    spokenWordStarts: $0.2, displayWordStarts: $0.3,
                    displayLength: $0.4)
        }
        spokenText = plain
        litIndex = 0
        meter.value = 0
        lastMeterSegmentIndex = -1
        lastMeterValue = 0
        // Prepare the opening item before the synthesizer is allowed to speak.
        // The delegate's first word-range callback can arrive after the audio
        // has already begun, which made the opening highlight appear late (and
        // made chapter-to-chapter starts feel inconsistent).
        if let first = segments.first {
            light(first.spoken)
        }
        lastUtterance = ObjectIdentifier(utterance)
        active = true
        playing = true
        paused = false
        note("asked the voice: \(parts.count) parts, \(combined.length) chars, voice \(utterance.voice?.name ?? "none"), rate \(String(format: "%.2f", utterance.rate)), session \(sessionInfo)")
        let plainChapter = plain
        let stamp = generation
        let keptRate = utterance.rate
        #if os(watchOS)
        // The session has now been synchronously activated for this narration;
        // submit the utterance only after that activation has succeeded.
        synth.speak(utterance)
        // The Watch can report that the first utterance is speaking even when
        // the audio route has not produced a single word. Do not use
        // isSpeaking/didStart as proof of audible output: word-range progress is
        // the reliable signal. If the opening remains silent, cancel that
        // stalled utterance and make one guarded retry through the system voice.
        // Changing lastUtterance before cancellation makes any late delegate
        // callback from the first attempt harmless.
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 2_800_000_000)
            guard self.generation == stamp, self.active, self.playing,
                  !self.paused, !self.voiceProgress,
                  self.lastUtterance == ObjectIdentifier(utterance) else { return }
            self.note("no audible word progress on first start; retrying once with the system voice")
            let retry = AVSpeechUtterance(string: plainChapter)
            retry.rate = keptRate
            retry.voice = nil
            retry.preUtteranceDelay = 0.2
            self.voiceStarted = false
            self.lastUtterance = ObjectIdentifier(retry)
            if self.synth.isSpeaking || self.synth.isPaused {
                self.synth.stopSpeaking(at: .immediate)
            }
            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.playback, mode: .spokenAudio, options: [])
                try session.setActive(true, options: [])
                self.watchSessionConfigured = true
                self.watchSessionStatus = "playback session reactivated for startup retry"
            } catch {
                self.note("system-voice retry session activation failed: \(error.localizedDescription)")
                return
            }
            self.synth.speak(retry)
        }
        #elseif os(visionOS)
        synth.speak(utterance)
        // didStart can arrive before audible output. Wait for word progress; if
        // none arrives, cancel the first utterance before trying the system voice.
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 2_200_000_000)
            guard self.generation == stamp, self.active, self.playing,
                  !self.paused, !self.voiceProgress else { return }
            self.note("no speech progress after startup; retrying with system voice")
            if self.synth.isSpeaking || self.synth.isPaused {
                self.synth.stopSpeaking(at: .immediate)
            }
            let retry = AVSpeechUtterance(string: plainChapter)
            retry.rate = keptRate
            retry.voice = nil
            self.voiceStarted = false
            self.lastUtterance = ObjectIdentifier(retry)
            self.synth.speak(retry)
        }
        #elseif os(tvOS)
        // Apple TV submits exactly one utterance per reading start. The former
        // timed fallback chain could submit the whole chapter again while the
        // first utterance was still starting, creating doubled/overlapping
        // speech and desynchronising the single active highlight.
        synth.speak(utterance)
        #else
        // Keep the existing iOS startup fallback unchanged; the delayed,
        // guarded retry above is specific to Apple TV's first-audio route.
        synth.speak(utterance)
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 900_000_000)
            guard self.generation == stamp, self.playing,
                  !self.synth.isSpeaking, !self.synth.isPaused,
                  !self.voiceStarted else { return }
            self.note("quiet after 0.9s, trying the plain voice")
            let retry = AVSpeechUtterance(string: plainChapter)
            retry.rate = keptRate
            retry.voice = AVSpeechSynthesisVoice(language: "en-GB")
            self.lastUtterance = ObjectIdentifier(retry)
            self.synth.speak(retry)
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 1_600_000_000)
                guard self.generation == stamp, self.playing,
                      !self.synth.isSpeaking, !self.synth.isPaused,
                      !self.voiceStarted else { return }
                self.note("still quiet, speaking with the system voice")
                let last = AVSpeechUtterance(string: plainChapter)
                last.rate = keptRate
                last.voice = nil
                self.lastUtterance = ObjectIdentifier(last)
                self.synth.speak(last)
            }
        }
        #endif
    }

    /// Owner 2026-12-04: read a page of text on its own, the way a title page
    /// is read before the book it opens.
    func read(lines: [String], speed: Int = 5, numbered: Bool = false,
              onFinished: @escaping () -> Void = {}) {
        let spoken = lines.filter { !$0.isEmpty }
        guard !spoken.isEmpty else { return }
        if numbered {
            // Owner 2026-12-05: every line of the page is read as a line of the
            // page, the first one included. Passing the first as the announcement
            // left it unlit and shifted every other line by one, so the page lit
            // the line above the one being said.
            start(title: "", verses: [], from: nil, speed: speed,
                  before: spoken, after: [], numberedFront: true,
                  onFinished: onFinished)
        } else {
            start(title: spoken[0], verses: [], from: nil, speed: speed,
                  before: Array(spoken.dropFirst()), after: [],
                  onFinished: onFinished)
        }
    }

    func toggle() {
        if synth.isPaused {
            pauseWhenStarted = false
            synth.continueSpeaking()
            paused = false
            playing = true
        } else if synth.isSpeaking {
            pauseWhenStarted = true
            synth.pauseSpeaking(at: .word)
            paused = true
            playing = false
        } else if active && playing {
            // Reflect Pause immediately during visionOS speech startup.
            pauseWhenStarted = true
            paused = true
            playing = false
        } else if active && paused {
            pauseWhenStarted = false
            paused = false
            playing = true
        }
    }

    /// Owner 2026-12-05: a title page hands the reading to the chapter it opens,
    /// and the page's own stop can land just after the chapter has begun, cutting
    /// it off after a few words. While a handover is open that stop is ignored.
    private var handoverUntil: Date?
    func beginHandover(seconds: TimeInterval = 2.5) {
        handoverUntil = Date().addingTimeInterval(seconds)
    }

    func stop() {
        if let until = handoverUntil, Date() < until {
            handoverUntil = nil
            note("ignored a stop: the page is handing the reading on")
            return
        }
        handoverUntil = nil
        generation += 1
        pauseWhenStarted = false
        onFinished = nil
        segments.removeAll()
        lastUtterance = nil
        lastCallbackLocation = -1
        lastMeterSegmentIndex = -1
        lastMeterValue = 0
        meter.value = 0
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
        // Keep Watch word callbacks in the order AVSpeechSynthesizer delivers
        // them. Creating an independent Task for every word allowed actor
        // scheduling to bunch callbacks together, so the voice could move ahead
        // while the highlight was still catching up.
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self,
                      ObjectIdentifier(utterance) == self.lastUtterance,
                      !self.segments.isEmpty else { return }
                self.applySpeechRange(characterRange)
            }
        }
    }

    /// Apply one ordered Watch word callback on the main actor.
    private func applySpeechRange(_ characterRange: NSRange) {
        // Ignore any late callback from a word already passed.
        guard characterRange.location >= lastCallbackLocation else { return }
        lastCallbackLocation = characterRange.location

        // Segments are appended in utterance order and never overlap. Find
        // the segment containing this word with a binary search; scanning every
        // verse for every Watch word callback made long chapters queue UI work
        // behind the voice and let the highlight visibly fall behind.
        let callbackEnd = NSMaxRange(characterRange)
        var low = 0
        var high = segments.count
        while low < high {
            let middle = low + (high - low) / 2
            if NSMaxRange(segments[middle].range) <= characterRange.location {
                low = middle + 1
            } else {
                high = middle
            }
        }

        let index: Int
        if low < segments.count {
            let candidate = segments[low]
            let overlapStart = max(candidate.range.location, characterRange.location)
            let overlapEnd = min(NSMaxRange(candidate.range), callbackEnd)
            if overlapEnd > overlapStart {
                index = low
            } else if candidate.range.location >= characterRange.location {
                // A callback wholly inside an inter-part pause belongs to the
                // next printed part, preparing its highlight before its first word.
                index = low
            } else {
                return
            }
        } else {
            return
        }

        // A late report for a part already left behind must never move the
        // highlight back up the page.
        guard index >= litIndex else { return }
        voiceProgress = true
        litIndex = index
        let segment = segments[index]

        // The Watch speaks pronunciation-corrected text while displaying the
        // original Bible text. Map the spoken word ordinal back to the matching
        // printed word so changed spellings do not make the highlight drift.
        let localOffset = max(0, characterRange.location - segment.range.location)
        let wordIndex = segment.spokenWordStarts.lastIndex(where: { $0 <= localOffset }) ?? 0
        let displayOffset: Int
        if segment.displayWordStarts.isEmpty {
            displayOffset = 0
        } else {
            displayOffset = segment.displayWordStarts[min(wordIndex, segment.displayWordStarts.count - 1)]
        }
        // Switch the active verse/heading before publishing its word
        // position. Otherwise SwiftUI can briefly apply the new segment's
        // progress to the previous verse's TextRenderer.
        light(segment.spoken)
        let progress = min(1, max(0,
            Double(displayOffset) / Double(max(1, segment.displayLength))))
        // Keep verse/heading changes immediate, but publish intra-line progress
        // only after a visible step. This avoids a SwiftUI update for every word
        // while preserving a smooth enough moving highlight on the small screen.
        if index != lastMeterSegmentIndex || abs(progress - lastMeterValue) >= 0.025 {
            lastMeterSegmentIndex = index
            lastMeterValue = progress
            meter.value = progress
        }
    }

    private func light(_ part: Spoken) {
        guard part != spoken else { return }
        spoken = part
        switch part {
        case .verse(let number), .heading(let number):
            current = number
        default:
            current = nil
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self, ObjectIdentifier(utterance) == self.lastUtterance else { return }
                self.voiceStarted = true
                self.note("voice started")
                if self.pauseWhenStarted {
                    self.synth.pauseSpeaking(at: .word)
                    self.paused = true
                    self.playing = false
                }
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self, ObjectIdentifier(utterance) == self.lastUtterance else { return }
                self.note("voice cancelled")
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self, ObjectIdentifier(utterance) == self.lastUtterance else { return }
                let done = self.onFinished
                self.onFinished = nil
                self.note("voice finished")
                self.segments.removeAll()
                self.current = nil
                self.spoken = nil
                self.meter.value = 0
                self.playing = false
                self.active = false
                done?()
            }
        }
    }
}
