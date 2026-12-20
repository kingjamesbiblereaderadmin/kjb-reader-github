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
        // Avoid publishing and persisting diagnostic logs during narration.
        #else
        let prior = UserDefaults.standard.string(forKey: "voice.tvDiagnosticLog") ?? ""
        let lines = (prior.split(separator: "\n").map(String.init) + [entry]).suffix(40)
        diagnosticLog = lines.joined(separator: "\n")
        UserDefaults.standard.set(diagnosticLog, forKey: "voice.tvDiagnosticLog")
        #endif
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
        let femaleRanges: [NSRange]
    }

    private let callbackMailbox = SpeechCallbackMailbox()
    private let synthesizer = AVSpeechSynthesizer()
    private var cues: [Cue] = []
    private var utteranceID: ObjectIdentifier?
    #if os(tvOS) || os(watchOS)
    // Structural sections are submitted only after their highlight has been
    // published. Voice changes within a verse keep the same cue.
    private var sections: [(utterance: AVSpeechUtterance, base: Int)] = []
    private var sectionDelays: [TimeInterval] = []
    private var sectionIndex = 0
    #endif
    private var utteranceBases: [ObjectIdentifier: Int] = [:]
    #if os(visionOS)
    private var visionSegments: [AVSpeechUtterance] = []
    private lazy var visionReaderVoices = Self.readerVoices()
    private var visionWarmupAttempted = false
    private var visionStartUptime: TimeInterval?
    private var visionSubmittedID: ObjectIdentifier?
    private var visionStartedID: ObjectIdentifier?
    @Published private(set) var visionPlaybackError: String?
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
        #if os(visionOS)
        // Let AVFoundation manage the native speech audio route. Vision's
        // window/keyboard session must not compete with narration playback.
        synthesizer.usesApplicationAudioSession = false
        #endif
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
    /// Resolve the voice and pronunciation resources during the splash screen.
    /// Do not start a second synthesizer rendering buffers alongside the live
    /// audio engine: the voice service can still be busy when Play is pressed.
    func prepareVisionSpeech() async {
        guard !visionWarmupAttempted else { return }
        visionWarmupAttempted = true
        let started = ProcessInfo.processInfo.systemUptime
        _ = visionReaderVoices
        _ = Pronunciation.matched("Genesis Chapter one.")
        diagnostic("VISION SPEECH RESOURCES READY: seconds=\(ProcessInfo.processInfo.systemUptime - started)")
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

    private static func readerVoices() -> (narrator: AVSpeechSynthesisVoice?, woman: AVSpeechSynthesisVoice?) {
        let installed = AVSpeechSynthesisVoice.speechVoices().filter {
            $0.quality == .default && !$0.voiceTraits.contains(.isNoveltyVoice) &&
            ($0.language == "en" || $0.language.hasPrefix("en-"))
        }
        let system = AVSpeechSynthesisVoice(language: AVSpeechSynthesisVoice.currentLanguageCode())
        func preferred(_ voices: [AVSpeechSynthesisVoice]) -> AVSpeechSynthesisVoice? {
            voices.first { $0.language == "en-GB" }
                ?? voices.first { $0.identifier == system?.identifier }
                ?? voices.first { $0.language == system?.language }
                ?? voices.first
        }
        let narrator = preferred(installed.filter { $0.gender == .male }) ?? preferred(installed)
        let woman = preferred(installed.filter { $0.gender == .female })
        return (narrator, woman?.identifier == narrator?.identifier ? nil : woman)
    }

    private static func femaleRanges(_ kind: Spoken, shown: String, spoken: String) -> [NSRange] {
        guard case .verse = kind else { return [] }
        let key = String(decoding: shown.lowercased().utf8.filter { $0 >= 97 && $0 <= 122 }, as: UTF8.self)
        guard let row = speakerTable[key] else { return [] }
        let words = spoken.split(whereSeparator: { $0.isWhitespace })
        guard row.first == words.count else { return [] }
        var ranges: [NSRange] = []
        for i in stride(from: 1, to: row.count, by: 2) {
            let start = words[row[i]].startIndex
            let end = words[row[i + 1] - 1].endIndex
            ranges.append(NSRange(start..<end, in: spoken))
        }
        return ranges
    }

    // Generated by scripts/build-women-speech.mjs. Each row holds the
    // verse key, word count and half-open pairs of female word offsets.
    private static let speakerTable: [String: [Int]] = {
        // BEGIN WOMEN
        let data = """
        andthewomansaiduntotheserpentwemayeatofthefruitofthetreesofthegarden 19 7 19
        butofthefruitofthetreewhichisinthemidstofthegardengodhathsaidyeshallnoteatofitneithershallyetouchitlestyedie 32 0 32
        andthelordgodsaiduntothewomanwhatisthisthatthouhastdoneandthewomansaidtheserpentbeguiledmeandidideat 27 19 27
        andadamknewevehiswifeandsheconceivedandbarecainandsaidihavegottenamanfromthelord 22 14 22
        andadamknewhiswifeagainandshebareasonandcalledhisnamesethforgodsaidshehathappointedmeanotherseedinsteadofabelwhomcainslew 31 16 18 20 31
        andsaraisaiduntoabrambeholdnowthelordhathrestrainedmefrombearingipraytheegoinuntomymaiditmaybethatimayobtainchildrenbyherandabramhearkenedtothevoiceofsarai 40 5 32
        andsaraisaiduntoabrammywrongbeupontheeihavegivenmymaidintothybosomandwhenshesawthatshehadconceivediwasdespisedinhereyesthelordjudgebetweenmeandthee 39 5 39
        andhesaidhagarsaraismaidwhencecamestthouandwhitherwiltthougoandshesaidifleefromthefaceofmymistresssarai 26 17 26
        andshecalledthenameofthelordthatspakeuntoherthougodseestmeforshesaidhaveialsoherelookedafterhimthatseethme 29 12 16 19 29
        thereforesarahlaughedwithinherselfsayingafteriamwaxedoldshallihavepleasuremylordbeingoldalso 20 6 20
        thensarahdeniedsayingilaughednotforshewasafraidandhesaidnaybutthoudidstlaugh 19 4 7
        andthefirstbornsaiduntotheyoungerourfatherisoldandthereisnotamanintheearthtocomeinuntousafterthemannerofalltheearth 32 7 32
        comeletusmakeourfatherdrinkwineandwewillliewithhimthatwemaypreserveseedofourfather 22 0 22
        anditcametopassonthemorrowthatthefirstbornsaiduntotheyoungerbeholdilayyesternightwithmyfatherletusmakehimdrinkwinethisnightalsoandgothouinandliewithhimthatwemaypreserveseedofourfather 47 15 47
        andsarahsaidgodhathmademetolaughsothatallthathearwilllaughwithme 18 3 18
        andshesaidwhowouldhavesaiduntoabrahamthatsarahshouldhavegivenchildrensuckforihavebornhimasoninhisoldage 27 3 27
        whereforeshesaiduntoabrahamcastoutthisbondwomanandhersonforthesonofthisbondwomanshallnotbeheirwithmysonevenwithisaac 28 5 28
        andshesaiddrinkmylordandshehastedandletdownherpitcheruponherhandandgavehimdrink 21 3 6
        andwhenshehaddonegivinghimdrinkshesaidiwilldrawwaterforthycamelsalsountiltheyhavedonedrinking 23 10 23
        andshesaiduntohimiamthedaughterofbethuelthesonofmilcahwhichshebareuntonahor 20 5 20
        shesaidmoreoveruntohimwehavebothstrawandprovenderenoughandroomtolodgein 17 5 17
        andiaskedherandsaidwhosedaughterartthouandshesaidthedaughterofbethuelnahorssonwhommilcahbareuntohimandiputtheearringuponherfaceandthebraceletsuponherhands 38 13 24
        andtheycalledrebekahandsaiduntoherwiltthougowiththismanandshesaidiwillgo 20 17 20
        forshehadsaiduntotheservantwhatmanisthisthatwalkethinthefieldtomeetusandtheservanthadsaiditismymasterthereforeshetookavailandcoveredherself 36 7 19
        andthechildrenstruggledtogetherwithinherandshesaidifitbesowhyamithusandshewenttoinquireofthelord 26 10 18
        andrebekahspakeuntojacobhersonsayingbeholdiheardthyfatherspeakuntoesauthybrothersaying 19 8 19
        nowthereforemysonobeymyvoiceaccordingtothatwhichicommandthee 14 0 14
        gonowtotheflockandfetchmefromthencetwogoodkidsofthegoatsandiwillmakethemsavourymeatforthyfathersuchasheloveth 30 0 30
        andthoushaltbringittothyfatherthathemayeatandthathemayblesstheebeforehisdeath 21 0 21
        andhismothersaiduntohimuponmebethycursemysononlyobeymyvoiceandgofetchmethem 22 6 22
        andthesewordsofesauhereldersonweretoldtorebekahandshesentandcalledjacobheryoungersonandsaiduntohimbeholdthybrotheresauastouchingtheedothcomforthimselfpurposingtokillthee 39 25 39
        nowthereforemysonobeymyvoiceandarisefleethoutolabanmybrothertoharan 17 0 17
        andtarrywithhimafewdaysuntilthybrothersfuryturnaway 13 0 13
        untilthybrothersangerturnawayfromtheeandheforgetthatwhichthouhastdonetohimtheniwillsendandfetchtheefromthencewhyshouldibedeprivedalsoofyoubothinoneday 39 0 39
        andrebekahsaidtoisaaciamwearyofmylifebecauseofthedaughtersofhethifjacobtakeawifeofthedaughtersofhethsuchasthesewhichareofthedaughtersofthelandwhatgoodshallmylifedome 45 5 45
        andleahconceivedandbareasonandshecalledhisnamereubenforshesaidsurelythelordhathlookeduponmyafflictionnowthereforemyhusbandwillloveme 31 16 31
        andsheconceivedagainandbareasonandsaidbecausethelordhathheardthatiwashatedhehaththereforegivenmethissonalsoandshecalledhisnamesimeon 33 10 27
        andsheconceivedagainandbareasonandsaidnowthistimewillmyhusbandbejoineduntomebecauseihavebornhimthreesonsthereforewashisnamecalledlevi 33 10 27
        andsheconceivedagainandbareasonandshesaidnowwillipraisethelordthereforeshecalledhisnamejudahandleftbearing 26 11 17
        andshesaidbeholdmymaidbilhahgoinuntoherandsheshallbearuponmykneesthatimayalsohavechildrenbyher 26 3 26
        andrachelsaidgodhathjudgedmeandhathalsoheardmyvoiceandhathgivenmeasonthereforecalledshehisnamedan 25 3 19
        andrachelsaidwithgreatwrestlingshaveiwrestledwithmysisterandihaveprevailedandshecalledhisnamenaphtali 22 3 16
        andleahsaidatroopcomethandshecalledhisnamegad 12 3 6
        andleahsaidhappyamiforthedaughterswillcallmeblessedandshecalledhisnameasher 19 3 13
        andreubenwentinthedaysofwheatharvestandfoundmandrakesinthefieldandbroughtthemuntohismotherleahthenrachelsaidtoleahgivemeipraytheeofthysonsmandrakes 36 27 36
        andshesaiduntoherisitasmallmatterthatthouhasttakenmyhusbandandwouldestthoutakeawaymysonsmandrakesalsoandrachelsaidthereforeheshallliewiththeetonightforthysonsmandrakes 40 5 25 28 40
        andjacobcameoutofthefieldintheeveningandleahwentouttomeethimandsaidthoumustcomeinuntomeforsurelyihavehiredtheewithmysonsmandrakesandhelaywithherthatnight 42 19 35
        andleahsaidgodhathgivenmemyhirebecauseihavegivenmymaidentomyhusbandandshecalledhisnameissachar 24 3 18
        andleahsaidgodhathenduedmewithagooddowrynowwillmyhusbanddwellwithmebecauseihavebornhimsixsonsandshecalledhisnamezebulun 31 3 25
        andsheconceivedandbareasonandsaidgodhathtakenawaymyreproach 15 9 15
        andshecalledhisnamejosephandsaidthelordshalladdtomeanotherson 16 8 16
        andrachelandleahansweredandsaiduntohimisthereyetanyportionorinheritanceforusinourfathershouse 22 9 22
        arewenotcountedofhimstrangersforhehathsoldusandhathquitedevouredalsoourmoney 19 0 19
        forallthericheswhichgodhathtakenfromourfatherthatisoursandourchildrensnowthenwhatsoevergodhathsaiduntotheedo 26 0 26
        andshesaidtoherfatherletitnotdispleasemylordthaticannotriseupbeforetheeforthecustomofwomenisuponmeandhesearchedbutfoundnottheimages 35 6 27
        anditcametopasswhenshewasinhardlabourthatthemidwifesaiduntoherfearnotthoushalthavethissonalso 25 17 25
        andhesaidiwillsendtheeakidfromtheflockandshesaidwiltthougivemeapledgetillthousendit 25 15 25
        andhesaidwhatpledgeshalligivetheeandshesaidthysignetandthybraceletsandthystaffthatisinthinehandandhegaveitherandcameinuntoherandsheconceivedbyhim 40 12 25
        whenshewasbroughtforthshesenttoherfatherinlawsayingbythemanwhosetheseareamiwithchildandshesaiddiscernipraytheewhosearethesethesignetandbraceletsandstaff 39 13 23 26 39
        anditcametopassashedrewbackhishandthatbeholdhisbrothercameoutandshesaidhowhastthoubrokenforththisbreachbeupontheethereforehisnamewascalledpharez 36 20 30
        anditcametopassafterthesethingsthathismasterswifecasthereyesuponjosephandshesaidliewithme 23 20 23
        andshecaughthimbyhisgarmentsayingliewithmeandhelefthisgarmentinherhandandfledandgothimout 25 8 11
        thatshecalleduntothemenofherhouseandspakeuntothemsayingseehehathbroughtinanhebrewuntoustomockushecameinuntometoliewithmeandicriedwithaloudvoice 42 14 42
        anditcametopasswhenheheardthatiliftedupmyvoiceandcriedthathelefthisgarmentwithmeandfledandgothimout 29 0 29
        andshespakeuntohimaccordingtothesewordssayingthehebrewservantwhichthouhastbroughtuntouscameinuntometomockme 26 10 26
        anditcametopassasiliftedupmyvoiceandcriedthathelefthisgarmentwithmeandfledout 23 0 23
        andthemidwivessaiduntopharaohbecausethehebrewwomenarenotastheegyptianwomenfortheyarelivelyandaredeliverederethemidwivescomeinuntothem 30 6 30
        andwhenshehadopeneditshesawthechildandbeholdthebabeweptandshehadcompassiononhimandsaidthisisoneofthehebrewschildren 30 23 30
        thensaidhissistertopharaohsdaughtershalligoandcalltotheeanurseofthehebrewwomenthatshemaynursethechildforthee 28 7 28
        andpharaohsdaughtersaidtohergoandthemaidwentandcalledthechildsmother 16 6 7
        andpharaohsdaughtersaiduntohertakethischildawayandnurseitformeandiwillgivetheethywagesandthewomantookthechildandnursedit 31 6 22
        andthechildgrewandshebroughthimuntopharaohsdaughterandhebecamehersonandshecalledhisnamemosesandshesaidbecauseidrewhimoutofthewater 33 25 33
        thenzipporahtookasharpstoneandcutofftheforeskinofhersonandcastitathisfeetandsaidsurelyabloodyhusbandartthoutome 30 22 30
        sohelethimgothenshesaidabloodyhusbandthouartbecauseofthecircumcision 17 8 17
        andmiriamansweredthemsingyetothelordforhehathtriumphedgloriouslythehorseandhisriderhathhethrownintothesea 25 4 25
        ourfatherdiedinthewildernessandhewasnotinthecompanyofthemthatgatheredthemselvestogetheragainstthelordinthecompanyofkorahbutdiedinhisownsinandhadnosons 37 0 37
        whyshouldthenameofourfatherbedoneawayfromamonghisfamilybecausehehathnosongiveuntousthereforeapossessionamongthebrethrenofourfather 31 0 31
        andthewomantookthetwomenandhidthemandsaidthustherecamemenuntomebutiwistnotwhencetheywere 25 13 25
        anditcametopassaboutthetimeofshuttingofthegatewhenitwasdarkthatthemenwentoutwhitherthemenwentiwotnotpursueafterthemquicklyforyeshallovertakethem 38 0 38
        andshesaiduntothemeniknowthatthelordhathgivenyouthelandandthatyourterrorisfallenuponusandthatalltheinhabitantsofthelandfaintbecauseofyou 36 6 36
        forwehaveheardhowthelorddriedupthewateroftheredseaforyouwhenyecameoutofegyptandwhatyediduntothetwokingsoftheamoritesthatwereontheothersidejordansihonandogwhomyeutterlydestroyed 48 0 48
        andassoonaswehadheardthesethingsourheartsdidmeltneitherdidthereremainanymorecourageinanymanbecauseofyouforthelordyourgodheisgodinheavenaboveandinearthbeneath 41 0 41
        nowthereforeiprayyouswearuntomebythelordsinceihaveshewedyoukindnessthatyewillalsoshewkindnessuntomyfathershouseandgivemeatruetoken 33 0 33
        andthatyewillsavealivemyfatherandmymotherandmybrethrenandmysistersandallthattheyhaveanddeliverourlivesfromdeath 28 0 28
        andshesaiduntothemgetyoutothemountainlestthepursuersmeetyouandhideyourselvestherethreedaysuntilthepursuersbereturnedandafterwardmayyegoyourway 33 5 33
        andshesaidaccordinguntoyourwordssobeitandshesentthemawayandtheydepartedandsheboundthescarletlineinthewindow 27 3 10
        andshesaiduntohimgivemeablessingforthouhastgivenmeasouthlandgivemealsospringsofwaterandcalebgavehertheupperspringsandthenethersprings 34 5 23
        andshesaidiwillsurelygowiththeenotwithstandingthejourneythatthoutakestshallnotbeforthinehonourforthelordshallsellsiseraintothehandofawomananddeboraharoseandwentwithbaraktokedesh 42 3 33
        anddeborahsaiduntobarakupforthisisthedayinwhichthelordhathdeliveredsiseraintothinehandisnotthelordgoneoutbeforetheesobarakwentdownfrommounttaborandtenthousandmenafterhim 42 5 29
        andjaelwentouttomeetsiseraandsaiduntohimturninmylordturnintomefearnotandwhenhehadturnedinuntoherintothetentshecoveredhimwithamantle 38 11 21
        andbeholdasbarakpursuedsiserajaelcameouttomeethimandsaiduntohimcomeandiwillshewtheethemanwhomthouseekestandwhenhecameintohertentbeholdsiseralaydeadandthenailwasinhistemples 45 16 27
        themotherofsiseralookedoutatawindowandcriedthroughthelatticewhyishischariotsolongincomingwhytarrythewheelsofhischariots 29 14 29
        havetheynotspedhavetheynotdividedthepreytoeverymanadamselortwotosiseraapreyofdiverscoloursapreyofdiverscoloursofneedleworkofdiverscoloursofneedleworkonbothsidesmeetforthenecksofthemthattakethespoil 49 0 49
        andshesaiduntohimmyfatherifthouhastopenedthymouthuntothelorddotomeaccordingtothatwhichhathproceededoutofthymouthforasmuchasthelordhathtakenvengeancefortheeofthineenemiesevenofthechildrenofammon 47 5 47
        andshesaiduntoherfatherletthisthingbedoneformeletmealonetwomonthsthatimaygoupanddownuponthemountainsandbewailmyvirginityiandmyfellows 36 6 36
        thenthewomancameandtoldherhusbandsayingamanofgodcameuntomeandhiscountenancewaslikethecountenanceofanangelofgodveryterriblebutiaskedhimnotwhencehewasneithertoldhemehisname 44 9 44
        buthesaiduntomebeholdthoushaltconceiveandbearasonandnowdrinknowinenorstrongdrinkneithereatanyuncleanthingforthechildshallbeanazaritetogodfromthewombtothedayofhisdeath 44 0 5
        buthiswifesaiduntohimifthelordwerepleasedtokillushewouldnothavereceivedaburntofferingandameatofferingatourhandsneitherwouldhehaveshewedusallthesethingsnorwouldasatthistimehavetoldussuchthingsasthese 51 6 51
        andsamsonswifeweptbeforehimandsaidthoudostbuthatemeandlovestmenotthouhastputforthariddleuntothechildrenofmypeopleandhastnottolditmeandhesaiduntoherbeholdihavenottolditmyfathernormymotherandshallitellitthee 57 8 35
        anddelilahsaidtosamsontellmeipraytheewhereinthygreatstrengthliethandwherewiththoumightestbeboundtoafflictthee 24 5 24
        nowthereweremenlyinginwaitabidingwithherinthechamberandshesaiduntohimthephilistinesbeupontheesamsonandhebrakethewithsasathreadoftowisbrokenwhenittoucheththefiresohisstrengthwasnotknown 47 18 24
        anddelilahsaiduntosamsonbeholdthouhastmockedmeandtoldmeliesnowtellmeipraytheewherewiththoumightestbebound 25 5 25
        delilahthereforetooknewropesandboundhimtherewithandsaiduntohimthephilistinesbeupontheesamsonandtherewereliersinwaitabidinginthechamberandhebrakethemfromoffhisarmslikeathread 40 13 19
        anddelilahsaiduntosamsonhithertothouhastmockedmeandtoldmeliestellmewherewiththoumightestbeboundandhesaiduntoherifthouweavestthesevenlocksofmyheadwiththeweb 38 5 21
        andshesaiduntohimhowcanstthousayilovetheewhenthineheartisnotwithmethouhastmockedmethesethreetimesandhastnottoldmewhereinthygreatstrengthlieth 36 5 36
        andshesaidthephilistinesbeupontheesamsonandheawokeoutofhissleepandsaidiwillgooutasatothertimesbeforeandshakemyselfandhewistnotthatthelordwasdepartedfromhim 41 3 9
        andhesaiduntohismothertheelevenhundredshekelsofsilverthatweretakenfromtheeaboutwhichthoucursedstandspakestofalsoinmineearsbeholdthesilveriswithmeitookitandhismothersaidblessedbethouofthelordmyson 49 41 49
        andwhenhehadrestoredtheelevenhundredshekelsofsilvertohismotherhismothersaidihadwhollydedicatedthesilveruntothelordfrommyhandformysontomakeagravenimageandamoltenimagenowthereforeiwillrestoreituntothee 49 17 49
        andnaomisaiduntohertwodaughtersinlawgoreturneachtohermothershousethelorddealkindlywithyouasyehavedealtwiththedeadandwithme 32 9 32
        thelordgrantyouthatyemayfindresteachofyouinthehouseofherhusbandthenshekissedthemandtheylifteduptheirvoiceandwept 30 0 18
        andtheysaiduntohersurelywewillreturnwiththeeuntothypeople 14 5 14
        andnaomisaidturnagainmydaughterswhywillyegowithmearethereyetanymoresonsinmywombthattheymaybeyourhusbands 28 3 28
        turnagainmydaughtersgoyourwayforiamtoooldtohaveanhusbandifishouldsayihavehopeifishouldhaveanhusbandalsotonightandshouldalsobearsons 37 0 37
        wouldyetarryforthemtilltheyweregrownwouldyestayforthemfromhavinghusbandsnaymydaughtersforitgrievethmemuchforyoursakesthatthehandofthelordisgoneoutagainstme 39 0 39
        andshesaidbeholdthysisterinlawisgonebackuntoherpeopleanduntohergodsreturnthouafterthysisterinlaw 25 3 25
        andruthsaidintreatmenottoleavetheeortoreturnfromfollowingaftertheeforwhitherthougoestiwillgoandwherethoulodgestiwilllodgethypeopleshallbemypeopleandthygodmygod 41 3 41
        wherethoudiestwillidieandtherewillibeburiedthelorddosotomeandmorealsoifoughtbutdeathparttheeandme 29 0 29
        andshesaiduntothemcallmenotnaomicallmemaraforthealmightyhathdealtverybitterlywithme 21 5 21
        iwentoutfullandthelordhathbroughtmehomeagainemptywhythencallyemenaomiseeingthelordhathtestifiedagainstmeandthealmightyhathafflictedme 32 0 32
        andruththemoabitesssaiduntonaomiletmenowgotothefieldandgleanearsofcornafterhiminwhosesightishallfindgraceandshesaiduntohergomydaughter 36 7 28 33 36
        andshesaidiprayyouletmegleanandgatherafterthereapersamongthesheavessoshecameandhathcontinuedevenfromthemorninguntilnowthatshetarriedalittleinthehouse 37 3 17
        thenshefellonherfaceandbowedherselftothegroundandsaiduntohimwhyhaveifoundgraceinthineeyesthatthoushouldesttakeknowledgeofmeseeingiamastranger 36 16 36
        thenshesaidletmefindfavourinthysightmylordforthatthouhastcomfortedmeandforthatthouhastspokenfriendlyuntothinehandmaidthoughibenotlikeuntooneofthinehandmaidens 38 3 38
        andhermotherinlawsaiduntoherwherehastthougleanedtodayandwherewroughtestthoublessedbehethatdidtakeknowledgeoftheeandsheshewedhermotherinlawwithwhomshehadwroughtandsaidthemansnamewithwhomiwroughttodayisboaz 52 8 27 41 52
        andnaomisaiduntoherdaughterinlawblessedbeheofthelordwhohathnotleftoffhiskindnesstothelivingandtothedeadandnaomisaiduntoherthemanisnearofkinuntousoneofournextkinsmen 46 8 28 33 46
        andruththemoabitesssaidhesaiduntomealsothoushaltkeepfastbymyyoungmenuntiltheyhaveendedallmyharvest 25 5 10
        andnaomisaiduntoruthherdaughterinlawitisgoodmydaughterthatthougooutwithhismaidensthattheymeettheenotinanyotherfield 30 9 30
        thennaomihermotherinlawsaiduntohermydaughtershallinotseekrestfortheethatitmaybewellwiththee 25 9 25
        andnowisnotboazofourkindredwithwhosemaidensthouwastbeholdhewinnowethbarleytonightinthethreshingfloor 22 0 22
        washthyselfthereforeandanointtheeandputthyraimentupontheeandgettheedowntothefloorbutmakenotthyselfknownuntothemanuntilheshallhavedoneeatinganddrinking 35 0 35
        anditshallbewhenheliethdownthatthoushaltmarktheplacewhereheshalllieandthoushaltgoinanduncoverhisfeetandlaytheedownandhewilltelltheewhatthoushaltdo 40 0 40
        andshesaiduntoherallthatthousayestuntomeiwilldo 14 5 14
        andhesaidwhoartthouandsheanswerediamruththinehandmaidspreadthereforethyskirtoverthinehandmaidforthouartanearkinsman 27 9 27
        andwhenshecametohermotherinlawshesaidwhoartthoumydaughterandshetoldherallthatthemanhaddonetoher 28 11 16
        andshesaidthesesixmeasuresofbarleygavehemeforhesaidtomegonotemptyuntothymotherinlaw 24 3 16
        thensaidshesitstillmydaughteruntilthouknowhowthematterwillfallforthemanwillnotbeinrestuntilhehavefinishedthethingthisday 31 3 31
        andthewomensaiduntonaomiblessedbethelordwhichhathnotlefttheethisdaywithoutakinsmanthathisnamemaybefamousinisrael 28 6 28
        andheshallbeuntotheearestorerofthylifeandanourisherofthineoldageforthydaughterinlawwhichloveththeewhichisbettertotheethansevensonshathbornhim 37 0 37
        andthewomenherneighboursgaveitanamesayingthereisasonborntonaomiandtheycalledhisnameobedheisthefatherofjessethefatherofdavid 33 10 17
        andshevowedavowandsaidolordofhostsifthouwiltindeedlookontheafflictionofthinehandmaidandremembermeandnotforgetthinehandmaidbutwiltgiveuntothinehandmaidamanchildtheniwillgivehimuntothelordallthedaysofhislifeandthereshallnorasorcomeuponhishead 62 7 62
        andhannahansweredandsaidnomylordiamawomanofasorrowfulspiritihavedrunkneitherwinenorstrongdrinkbuthavepouredoutmysoulbeforethelord 33 5 33
        countnotthinehandmaidforadaughterofbelialforoutoftheabundanceofmycomplaintandgriefhaveispokenhitherto 23 0 23
        andshesaidletthinehandmaidfindgraceinthysightsothewomanwentherwayanddideatandhercountenancewasnomoresad 27 3 11
        buthannahwentnotupforshesaiduntoherhusbandiwillnotgoupuntilthechildbeweanedandtheniwillbringhimthathemayappearbeforethelordandthereabideforever 39 11 39
        andshesaidohmylordasthysoullivethmylordiamthewomanthatstoodbytheehereprayinguntothelord 25 3 25
        forthischildiprayedandthelordhathgivenmemypetitionwhichiaskedofhim 18 0 18
        thereforealsoihavelenthimtothelordaslongashelivethheshallbelenttothelordandheworshippedthelordthere 27 0 21
        andhannahprayedandsaidmyheartrejoicethinthelordminehornisexaltedinthelordmymouthisenlargedovermineenemiesbecauseirejoiceinthysalvation 31 5 31
        thereisnoneholyasthelordforthereisnonebesidetheeneitheristhereanyrocklikeourgod 21 0 21
        talknomoresoexceedingproudlyletnotarrogancycomeoutofyourmouthforthelordisagodofknowledgeandbyhimactionsareweighed 28 0 28
        thebowsofthemightymenarebrokenandtheythatstumbledaregirdedwithstrength 16 0 16
        theythatwerefullhavehiredoutthemselvesforbreadandtheythatwerehungryceasedsothatthebarrenhathbornsevenandshethathathmanychildreniswaxedfeeble 32 0 32
        thelordkillethandmakethalivehebringethdowntothegraveandbringethup 15 0 15
        thelordmakethpoorandmakethrichhebringethlowandliftethup 13 0 13
        heraisethupthepooroutofthedustandliftethupthebeggarfromthedunghilltosetthemamongprincesandtomaketheminheritthethroneofgloryforthepillarsoftheeartharethelordsandhehathsettheworlduponthem 48 0 48
        hewillkeepthefeetofhissaintsandthewickedshallbesilentindarknessforbystrengthshallnomanprevail 23 0 23
        theadversariesofthelordshallbebrokentopiecesoutofheavenshallhethunderuponthemthelordshalljudgetheendsoftheearthandheshallgivestrengthuntohiskingandexaltthehornofhisanointed 42 0 42
        andaboutthetimeofherdeaththewomenthatstoodbyhersaiduntoherfearnotforthouhastbornasonbutsheanswerednotneitherdidsheregardit 33 16 24
        andshenamedthechildichabodsayingthegloryisdepartedfromisraelbecausethearkofgodwastakenandbecauseofherfatherinlawandherhusband 30 7 13
        andshesaidthegloryisdepartedfromisraelforthearkofgodistaken 16 3 16
        andthewomenansweredoneanotherastheyplayedandsaidsaulhathslainhisthousandsanddavidhistenthousands 21 11 21
        saulalsosentmessengersuntodavidshousetowatchhimandtoslayhiminthemorningandmichaldavidswifetoldhimsayingifthousavenotthylifetonighttomorrowthoushaltbeslain 38 24 38
        andwhensaulsentmessengerstotakedavidshesaidheissick 13 10 13
        andsaulsaiduntomichalwhyhastthoudeceivedmesoandsentawaymineenemythatheisescapedandmichalansweredsaulhesaiduntomeletmegowhyshouldikillthee 36 24 28
        andshesaiduntoherservantsgoonbeforemebeholdicomeafteryoubutshetoldnotherhusbandnabal 22 6 15
        andfellathisfeetandsaiduponmemylorduponmeletthisiniquitybeandletthinehandmaidipraytheespeakinthineaudienceandhearthewordsofthinehandmaid 35 7 35
        letnotmylordipraytheeregardthismanofbelialevennabalforashisnameissoishenabalishisnameandfollyiswithhimbutithinehandmaidsawnottheyoungmenofmylordwhomthoudidstsend 47 0 47
        nowthereforemylordasthelordlivethandasthysoullivethseeingthelordhathwithholdentheefromcomingtoshedbloodandfromavengingthyselfwiththineownhandnowletthineenemiesandtheythatseekeviltomylordbeasnabal 47 0 47
        andnowthisblessingwhichthinehandmaidhathbroughtuntomylordletitevenbegivenuntotheyoungmenthatfollowmylord 25 0 25
        ipraytheeforgivethetrespassofthinehandmaidforthelordwillcertainlymakemylordasurehousebecausemylordfighteththebattlesofthelordandevilhathnotbeenfoundintheeallthydays 40 0 40
        yetamanisrisentopursuetheeandtoseekthysoulbutthesoulofmylordshallbeboundinthebundleoflifewiththelordthygodandthesoulsofthineenemiesthemshallheslingoutasoutofthemiddleofasling 51 0 51
        anditshallcometopasswhenthelordshallhavedonetomylordaccordingtoallthegoodthathehathspokenconcerningtheeandshallhaveappointedtheeruleroverisrael 34 0 34
        thatthisshallbenogriefuntotheenoroffenceofheartuntomylordeitherthatthouhastshedbloodcauselessorthatmylordhathavengedhimselfbutwhenthelordshallhavedealtwellwithmylordthenrememberthinehandmaid 44 0 44
        andshearoseandbowedherselfonherfacetotheearthandsaidbeholdletthinehandmaidbeaservanttowashthefeetoftheservantsofmylord 31 14 31
        andthewomansaiduntohimbeholdthouknowestwhatsaulhathdonehowhehathcutoffthosethathavefamiliarspiritsandthewizardsoutofthelandwhereforethenlayestthouasnareformylifetocausemetodie 44 6 44
        thensaidthewomanwhomshallibringupuntotheeandhesaidbringmeupsamuel 18 4 11
        andwhenthewomansawsamuelshecriedwithaloudvoiceandthewomanspaketosaulsayingwhyhastthoudeceivedmeforthouartsaul 28 19 28
        andthekingsaiduntoherbenotafraidforwhatsawestthouandthewomansaiduntosaulisawgodsascendingoutoftheearth 27 19 27
        andhesaiduntoherwhatformisheofandshesaidanoldmancomethupandheiscoveredwithamantleandsaulperceivedthatitwassamuelandhestoopedwithhisfacetothegroundandbowedhimself 44 13 25
        andthewomancameuntosaulandsawthathewassoretroubledandsaiduntohimbeholdthinehandmaidhathobeyedthyvoiceandihaveputmylifeinmyhandandhavehearkeneduntothywordswhichthouspakestuntome 44 17 44
        nowthereforeipraytheehearkenthoualsountothevoiceofthinehandmaidandletmesetamorselofbreadbeforetheeandeatthatthoumayesthavestrengthwhenthougoestonthyway 37 0 37
        thendavidreturnedtoblesshishouseholdandmichalthedaughterofsaulcameouttomeetdavidandsaidhowgloriouswasthekingofisraeltodaywhouncoveredhimselftodayintheeyesofthehandmaidsofhisservantsasoneofthevainfellowsshamelesslyuncoverethhimself 52 20 52
        andsheansweredhimnaymybrotherdonotforcemefornosuchthingoughttobedoneinisraeldonotthouthisfolly 26 4 26
        andiwhithershallicausemyshametogoandasfortheethoushaltbeasoneofthefoolsinisraelnowthereforeipraytheespeakuntothekingforhewillnotwithholdmefromthee 41 0 41
        andshesaiduntohimthereisnocausethisevilinsendingmeawayisgreaterthantheotherthatthoudidstuntomebuthewouldnothearkenuntoher 32 5 25
        andwhenthewomanoftekoahspaketothekingshefellonherfacetothegroundanddidobeisanceandsaidhelpoking 26 23 26
        andthekingsaiduntoherwhataileththeeandsheanswerediamindeedawidowwomanandminehusbandisdead 23 12 23
        andthyhandmaidhadtwosonsandtheytwostrovetogetherinthefieldandtherewasnonetopartthembuttheonesmotetheotherandslewhim 30 0 30
        andbeholdthewholefamilyisrisenagainstthinehandmaidandtheysaiddeliverhimthatsmotehisbrotherthatwemaykillhimforthelifeofhisbrotherwhomheslewandwewilldestroytheheiralsoandsotheyshallquenchmycoalwhichisleftandshallnotleavetomyhusbandneithernamenorremainderupontheearth 64 0 13 40 64
        andthewomanoftekoahsaiduntothekingmylordokingtheiniquitybeonmeandonmyfathershouseandthekingandhisthronebeguiltless 31 9 31
        thensaidsheipraytheeletthekingrememberthelordthygodthatthouwouldestnotsuffertherevengersofbloodtodestroyanymorelesttheydestroymysonandhesaidasthelordliveththereshallnotonehairofthysonfalltotheearth 51 3 32
        thenthewomansaidletthinehandmaidipraytheespeakoneworduntomylordthekingandhesaidsayon 23 4 18
        andthewomansaidwhereforethenhastthouthoughtsuchathingagainstthepeopleofgodforthekingdothspeakthisthingasonewhichisfaultyinthatthekingdothnotfetchhomeagainhisbanished 40 4 40
        forwemustneedsdieandareaswaterspiltonthegroundwhichcannotbegatheredupagainneitherdothgodrespectanypersonyetdothhedevisemeansthathisbanishedbenotexpelledfromhim 38 0 38
        nowthereforethatiamcometospeakofthisthinguntomylordthekingitisbecausethepeoplehavemademeafraidandthyhandmaidsaidiwillnowspeakuntothekingitmaybethatthekingwillperformtherequestofhishandmaid 49 0 49
        forthekingwillheartodeliverhishandmaidoutofthehandofthemanthatwoulddestroymeandmysontogetheroutoftheinheritanceofgod 30 0 30
        thenthinehandmaidsaidthewordofmylordthekingshallnowbecomfortableforasanangelofgodsoismylordthekingtodiscerngoodandbadthereforethelordthygodwillbewiththee 41 0 41
        thenthekingansweredandsaiduntothewomanhidenotfrommeipraytheethethingthatishallasktheeandthewomansaidletmylordthekingnowspeak 34 27 34
        andthekingsaidisnotthehandofjoabwiththeeinallthisandthewomanansweredandsaidasthysoullivethmylordthekingnonecanturntotherighthandortotheleftfromoughtthatmylordthekinghathspokenforthyservantjoabhebademeandheputallthesewordsinthemouthofthinehandmaid 68 21 68
        tofetchaboutthisformofspeechhaththyservantjoabdonethisthingandmylordiswiseaccordingtothewisdomofanangelofgodtoknowallthingsthatareintheearth 37 0 37
        andwhenabsalomsservantscametothewomantothehousetheysaidwhereisahimaazandjonathanandthewomansaiduntothemtheybegoneoverthebrookofwaterandwhentheyhadsoughtandcouldnotfindthemtheyreturnedtojerusalem 46 24 32
        thencriedawisewomanoutofthecityhearhearsayiprayyouuntojoabcomenearhitherthatimayspeakwiththee 26 9 26
        andwhenhewascomenearuntoherthewomansaidartthoujoabandheanswerediamhethenshesaiduntohimhearthewordsofthinehandmaidandheansweredidohear 37 11 14 25 31
        thenshespakesayingtheywerewonttospeakinoldtimesayingtheyshallsurelyaskcounselatabelandsotheyendedthematter 26 4 26
        iamoneofthemthatarepeaceableandfaithfulinisraelthouseekesttodestroyacityandamotherinisraelwhywiltthouswallowuptheinheritanceofthelord 33 0 33
        thematterisnotsobutamanofmountephraimshebathesonofbichribynamehathlifteduphishandagainstthekingevenagainstdaviddeliverhimonlyandiwilldepartfromthecityandthewomansaiduntojoabbeholdhisheadshallbethrowntotheeoverthewall 56 45 56
        andshesaiduntohimmylordthouswarestbythelordthygoduntothinehandmaidsayingassuredlysolomonthysonshallreignaftermeandheshallsituponmythrone 33 5 33
        andnowbeholdadonijahreignethandnowmylordthekingthouknowestitnot 15 0 15
        andhehathslainoxenandfatcattleandsheepinabundanceandhathcalledallthesonsofthekingandabiatharthepriestandjoabthecaptainofthehostbutsolomonthyservanthathhenotcalled 40 0 40
        andthoumylordokingtheeyesofallisraelareupontheethatthoushouldesttellthemwhoshallsitonthethroneofmylordthekingafterhim 32 0 32
        otherwiseitshallcometopasswhenmylordthekingshallsleepwithhisfathersthatiandmysonsolomonshallbecountedoffenders 26 0 26
        thenbathshebabowedwithherfacetotheearthanddidreverencetothekingandsaidletmylordkingdavidliveforever 25 17 25
        andadonijahthesonofhaggithcametobathshebathemotherofsolomonandshesaidcomestthoupeaceablyandhesaidpeaceably 23 16 19
        hesaidmoreoverihavesomewhattosayuntotheeandshesaidsayon 15 13 15
        andnowiaskonepetitionoftheedenymenotandshesaiduntohimsayon 18 16 18
        thenshesaididesireonesmallpetitionoftheeipraytheesaymenotnayandthekingsaiduntoheraskonmymotherforiwillnotsaytheenay 34 3 17
        andshesaidletabishagtheshunammitebegiventoadonijahthybrothertowife 15 3 15
        andtheonewomansaidomylordiandthiswomandwellinonehouseandiwasdeliveredofachildwithherinthehouse 28 5 28
        anditcametopassthethirddayafterthatiwasdeliveredthatthiswomanwasdeliveredalsoandweweretogethertherewasnostrangerwithusinthehousesavewetwointhehouse 38 0 38
        andthiswomanschilddiedinthenightbecausesheoverlaidit 12 0 12
        andshearoseatmidnightandtookmysonfrombesidemewhilethinehandmaidsleptandlaiditinherbosomandlaidherdeadchildinmybosom 30 0 30
        andwheniroseinthemorningtogivemychildsuckbeholditwasdeadbutwhenihadconsidereditinthemorningbeholditwasnotmysonwhichididbear 35 0 35
        andtheotherwomansaidnaybutthelivingismysonandthedeadisthysonandthissaidnobutthedeadisthysonandthelivingismysonthustheyspakebeforetheking 40 5 18 21 34
        thenspakethewomanwhosethelivingchildwasuntothekingforherbowelsyearneduponhersonandshesaidomylordgiveherthelivingchildandinnowiseslayitbuttheothersaidletitbeneitherminenorthinebutdivideit 50 22 36 40 50
        andshesaidtothekingitwasatruereportthatiheardinmineownlandofthyactsandofthywisdom 25 6 25
        howbeitibelievednotthewordsuntilicameandmineeyeshadseenitandbeholdthehalfwasnottoldmethywisdomandprosperityexceedeththefamewhichiheard 33 0 33
        happyarethymenhappyarethesethyservantswhichstandcontinuallybeforetheeandthathearthywisdom 19 0 19
        blessedbethelordthygodwhichdelightedintheetosettheeonthethroneofisraelbecausethelordlovedisraelforeverthereforemadehetheekingtodojudgmentandjustice 35 0 35
        andshesaidasthelordthygodlivethihavenotacakebutanhandfulofmealinabarrelandalittleoilinacruseandbeholdiamgatheringtwosticksthatimaygoinanddressitformeandmysonthatwemayeatitanddie 56 3 56
        andshesaiduntoelijahwhathaveitodowiththeeothoumanofgodartthoucomeuntometocallmysintoremembranceandtoslaymyson 33 5 33
        andthewomansaidtoelijahnowbythisiknowthatthouartamanofgodandthatthewordofthelordinthymouthistruth 30 6 30
        butjezebelhiswifecametohimandsaiduntohimwhyisthyspiritsosadthatthoueatestnobread 22 11 22
        andjezebelhiswifesaiduntohimdostthounowgovernthekingdomofisraelariseandeatbreadandletthineheartbemerryiwillgivetheethevineyardofnaboththejezreelite 35 7 35
        andshewroteintheletterssayingproclaimafastandsetnabothonhighamongthepeople 18 7 18
        andsettwomensonsofbelialbeforehimtobearwitnessagainsthimsayingthoudidstblasphemegodandthekingandthencarryhimoutandstonehimthathemaydie 34 0 15 22 34
        anditcametopasswhenjezebelheardthatnabothwasstonedandwasdeadthatjezebelsaidtoahabarisetakepossessionofthevineyardofnaboththejezreelitewhichherefusedtogivetheeformoneyfornabothisnotalivebutdead 45 20 45
        nowtherecriedacertainwomanofthewivesofthesonsoftheprophetsuntoelishasayingthyservantmyhusbandisdeadandthouknowestthatthyservantdidfearthelordandthecreditoriscometotakeuntohimmytwosonstobebondmen 49 18 49
        andelishasaiduntoherwhatshallidofortheetellmewhathastthouinthehouseandshesaidthinehandmaidhathnotanythinginthehousesaveapotofoil 36 22 36
        anditcametopasswhenthevesselswerefullthatshesaiduntohersonbringmeyetavesselandhesaiduntoherthereisnotavesselmoreandtheoilstayed 36 16 21
        andshesaiduntoherhusbandbeholdnowiperceivethatthisisanholymanofgodwhichpassethbyuscontinually 23 6 23
        letusmakealittlechamberipraytheeonthewallandletussetforhimthereabedandatableandastoolandacandlestickanditshallbewhenhecomethtousthatheshallturninthither 45 0 45
        andhesaiduntohimsaynowuntoherbeholdthouhastbeencarefulforuswithallthiscarewhatistobedonefortheewouldestthoubespokenfortothekingortothecaptainofthehostandsheansweredidwellamongmineownpeople 51 45 51
        andhesaidaboutthisseasonaccordingtothetimeoflifethoushaltembraceasonandshesaidnaymylordthoumanofgoddonotlieuntothinehandmaid 33 20 33
        andshecalleduntoherhusbandandsaidsendmeipraytheeoneoftheyoungmenandoneoftheassesthatimayruntothemanofgodandcomeagain 35 8 35
        andhesaidwhereforewiltthougotohimtodayitisneithernewmoonnorsabbathandshesaiditshallbewell 25 21 25
        thenshesaddledanassandsaidtoherservantdriveandgoforwardslacknotthyridingformeexceptibidthee 24 10 24
        runnowipraytheetomeetherandsayuntoherisitwellwiththeeisitwellwiththyhusbandisitwellwiththechildandsheanswereditiswell 35 32 35
        thenshesaiddididesireasonofmylorddidinotsaydonotdeceiveme 19 3 19
        andthemotherofthechildsaidasthelordlivethandasthysoullivethiwillnotleavetheeandhearoseandfollowedher 27 7 21
        andshesaiduntohermistresswouldgodmylordwerewiththeprophetthatisinsamariaforhewouldrecoverhimofhisleprosy 26 6 26
        andasthekingofisraelwaspassingbyuponthewalltherecriedawomanuntohimsayinghelpmylordoking 24 19 24
        andthekingsaiduntoherwhataileththeeandsheansweredthiswomansaiduntomegivethysonthatwemayeathimtodayandwewilleatmysontomorrow 35 12 35
        soweboiledmysonanddideathimandisaiduntoheronthenextdaygivethysonthatwemayeathimandshehathhidherson 32 0 32
        andasjehuenteredinatthegateshesaidhadzimripeacewhoslewhismaster 17 10 17
        andwhenshelookedbeholdthekingstoodbyapillarasthemannerwasandtheprincesandthetrumpetersbythekingandallthepeopleofthelandrejoicedandblewwithtrumpetsandathaliahrentherclothesandcriedtreasontreason 45 43 45
        andshesaiduntothemthussaiththelordgodofisraeltellthemanthatsentyoutome 20 5 12
        andshesaidtothekingitwasatruereportwhichiheardinmineownlandofthineactsandofthywisdom 25 6 25
        howbeitibelievednottheirwordsuntilicameandmineeyeshadseenitandbeholdtheonehalfofthegreatnessofthywisdomwasnottoldmeforthouexceedestthefamethatiheard 38 0 38
        happyarethymenandhappyarethesethyservantswhichstandcontinuallybeforetheeandhearthywisdom 19 0 19
        blessedbethelordthygodwhichdelightedintheetosettheeonhisthronetobekingforthelordthygodbecausethygodlovedisraeltoestablishthemforeverthereforemadehetheekingoverthemtodojudgmentandjustice 46 0 46
        andshelookedandbeholdthekingstoodathispillarattheenteringinandtheprincesandthetrumpetsbythekingandallthepeopleofthelandrejoicedandsoundedwithtrumpetsalsothesingerswithinstrumentsofmusickandsuchastaughttosingpraisethenathaliahrentherclothesandsaidtreasontreason 59 57 59
        andsheansweredthemthussaiththelordgodofisraeltellyethemanthatsentyoutome 20 4 11
        allthekingsservantsandthepeopleofthekingsprovincesdoknowthatwhosoeverwhethermanorwomanshallcomeuntothekingintotheinnercourtwhoisnotcalledthereisonelawofhistoputhimtodeathexceptsuchtowhomthekingshallholdoutthegoldensceptrethathemaylivebutihavenotbeencalledtocomeinuntothekingthesethirtydays 74 0 74
        gogathertogetherallthejewsthatarepresentinshushanandfastyeformeandneithereatnordrinkthreedaysnightordayialsoandmymaidenswillfastlikewiseandsowilligoinuntothekingwhichisnotaccordingtothelawandifiperishiperish 56 0 56
        andestheransweredifitseemgooduntothekingletthekingandhamancomethisdayuntothebanquetthatihavepreparedforhim 27 3 27
        thenansweredestherandsaidmypetitionandmyrequestis 11 5 11
        ifihavefoundfavourinthesightofthekingandifitpleasethekingtograntmypetitionandtoperformmyrequestletthekingandhamancometothebanquetthatishallprepareforthemandiwilldotomorrowasthekinghathsaid 52 0 52
        thenestherthequeenansweredandsaidifihavefoundfavourinthysightokingandifitpleasethekingletmylifebegivenmeatmypetitionandmypeopleatmyrequest 38 7 38
        forwearesoldiandmypeopletobedestroyedtobeslainandtoperishbutifwehadbeensoldforbondmenandbondwomenihadheldmytonguealthoughtheenemycouldnotcountervailthekingsdamage 41 0 41
        andesthersaidtheadversaryandenemyisthiswickedhamanthenhamanwasafraidbeforethekingandthequeen 21 3 11
        andsaidifitpleasethekingandifihavefoundfavourinhissightandthethingseemrightbeforethekingandibepleasinginhiseyesletitbewrittentoreversethelettersdevisedbyhamanthesonofhammedathatheagagitewhichhewrotetodestroythejewswhichareinallthekingsprovinces 62 2 62
        forhowcanienduretoseetheevilthatshallcomeuntomypeopleorhowcanienduretoseethedestructionofmykindred 27 0 27
        thensaidestherifitpleasethekingletitbegrantedtothejewswhichareinshushantodotomorrowalsoaccordinguntothisdaysdecreeandlethamanstensonsbehangeduponthegallows 39 3 39
        thensaidhiswifeuntohimdostthoustillretainthineintegritycursegodanddie 16 6 16
        whatmysonandwhatthesonofmywombandwhatthesonofmyvows 17 0 17
        givenotthystrengthuntowomennorthywaystothatwhichdestroyethkings 14 0 14
        itisnotforkingsolemuelitisnotforkingstodrinkwinenorforprincesstrongdrink 20 0 20
        lesttheydrinkandforgetthelawandpervertthejudgmentofanyoftheafflicted 16 0 16
        givestrongdrinkuntohimthatisreadytoperishandwineuntothosethatbeofheavyhearts 19 0 19
        lethimdrinkandforgethispovertyandrememberhismiserynomore 13 0 13
        openthymouthforthedumbinthecauseofallsuchasareappointedtodestruction 17 0 17
        openthymouthjudgerighteouslyandpleadthecauseofthepoorandneedy 14 0 14
        lethimkissmewiththekissesofhismouthforthyloveisbetterthanwine 17 0 17
        becauseofthesavourofthygoodointmentsthynameisasointmentpouredforththereforedothevirginslovethee 21 0 21
        drawmewewillrunaftertheethekinghathbroughtmeintohischamberswewillbegladandrejoiceintheewewillrememberthylovemorethanwinetheuprightlovethee 35 0 35
        iamblackbutcomelyoyedaughtersofjerusalemasthetentsofkedarasthecurtainsofsolomon 20 0 20
        looknotuponmebecauseiamblackbecausethesunhathlookeduponmemymotherschildrenwereangrywithmetheymademethekeeperofthevineyardsbutmineownvineyardhaveinotkept 38 0 38
        tellmeothouwhommysoullovethwherethoufeedestwherethoumakestthyflocktorestatnoonforwhyshouldibeasonethatturnethasidebytheflocksofthycompanions 36 0 36
        whilethekingsittethathistablemyspikenardsendethforththesmellthereof 14 0 14
        abundleofmyrrhismywellbeloveduntomeheshalllieallnightbetwixtmybreasts 17 0 17
        mybelovedisuntomeasaclusterofcamphireinthevineyardsofengedi 15 0 15
        beholdthouartfairmybelovedyeapleasantalsoourbedisgreen 13 0 13
        thebeamsofourhousearecedarandourraftersoffir 12 0 12
        astheappletreeamongthetreesofthewoodsoismybelovedamongthesonsisatdownunderhisshadowwithgreatdelightandhisfruitwassweettomytaste 34 0 34
        hebroughtmetothebanquetinghouseandhisbannerovermewaslove 14 0 14
        staymewithflagonscomfortmewithapplesforiamsickoflove 14 0 14
        hislefthandisundermyheadandhisrighthanddothembraceme 14 0 14
        ichargeyouoyedaughtersofjerusalembytheroesandbythehindsofthefieldthatyestirnotupnorawakemylovetillheplease 30 0 30
        thevoiceofmybelovedbeholdhecomethleapinguponthemountainsskippinguponthehills 16 0 16
        mybelovedislikearoeorayounghartbeholdhestandethbehindourwallhelookethforthatthewindowsshewinghimselfthroughthelattice 27 0 27
        mybelovedspakeandsaiduntomeriseupmylovemyfaironeandcomeaway 17 0 7
        mybelovedismineandiamhishefeedethamongthelilies 13 0 13
        untilthedaybreakandtheshadowsfleeawayturnmybelovedandbethoulikearoeorayounghartuponthemountainsofbether 27 0 27
        bynightonmybedisoughthimwhommysoullovethisoughthimbutifoundhimnot 20 0 20
        iwillrisenowandgoaboutthecityinthestreetsandinthebroadwaysiwillseekhimwhommysoullovethisoughthimbutifoundhimnot 33 0 33
        thewatchmenthatgoaboutthecityfoundmetowhomisaidsawyehimwhommysoulloveth 20 0 20
        itwasbutalittlethatipassedfromthembutifoundhimwhommysoullovethiheldhimandwouldnotlethimgountilihadbroughthimintomymothershouseandintothechamberofherthatconceivedme 45 0 45
        whoisthisthatcomethoutofthewildernesslikepillarsofsmokeperfumedwithmyrrhandfrankincensewithallpowdersofthemerchant 24 0 24
        beholdhisbedwhichissolomonsthreescorevaliantmenareaboutitofthevaliantofisrael 17 0 17
        theyallholdswordsbeingexpertinwareverymanhathhissworduponhisthighbecauseoffearinthenight 22 0 22
        kingsolomonmadehimselfachariotofthewoodoflebanon 11 0 11
        hemadethepillarsthereofofsilverthebottomthereofofgoldthecoveringofitofpurplethemidstthereofbeingpavedwithloveforthedaughtersofjerusalem 30 0 30
        goforthoyedaughtersofzionandbeholdkingsolomonwiththecrownwherewithhismothercrownedhiminthedayofhisespousalsandinthedayofthegladnessofhisheart 35 0 35
        awakeonorthwindandcomethousouthblowuponmygardenthatthespicesthereofmayflowoutletmybelovedcomeintohisgardenandeathispleasantfruits 31 0 31
        isleepbutmyheartwakethitisthevoiceofmybelovedthatknockethsayingopentomemysistermylovemydovemyundefiledformyheadisfilledwithdewandmylockswiththedropsofthenight 43 0 16
        ihaveputoffmycoathowshalliputitonihavewashedmyfeethowshallidefilethem 22 0 22
        mybelovedputinhishandbytheholeofthedoorandmybowelsweremovedforhim 19 0 19
        iroseuptoopentomybelovedandmyhandsdroppedwithmyrrhandmyfingerswithsweetsmellingmyrrhuponthehandlesofthelock 27 0 27
        iopenedtomybelovedbutmybelovedhadwithdrawnhimselfandwasgonemysoulfailedwhenhespakeisoughthimbuticouldnotfindhimicalledhimbuthegavemenoanswer 38 0 38
        thewatchmenthatwentaboutthecityfoundmetheysmotemetheywoundedmethekeepersofthewallstookawaymyveilfromme 26 0 26
        ichargeyouodaughtersofjerusalemifyefindmybelovedthatyetellhimthatiamsickoflove 22 0 22
        whatisthybelovedmorethananotherbelovedothoufairestamongwomenwhatisthybelovedmorethananotherbelovedthatthoudostsochargeus 27 0 27
        mybelovediswhiteandruddythechiefestamongtenthousand 11 0 11
        hisheadisasthemostfinegoldhislocksarebushyandblackasaraven 17 0 17
        hiseyesareastheeyesofdovesbytheriversofwaterswashedwithmilkandfitlyset 19 0 19
        hischeeksareasabedofspicesassweetflowershislipslikeliliesdroppingsweetsmellingmyrrh 19 0 19
        hishandsareasgoldringssetwiththeberylhisbellyisasbrightivoryoverlaidwithsapphires 19 0 19
        hislegsareaspillarsofmarblesetuponsocketsoffinegoldhiscountenanceisaslebanonexcellentasthecedars 22 0 22
        hismouthismostsweetyeaheisaltogetherlovelythisismybelovedandthisismyfriendodaughtersofjerusalem 23 0 23
        whitheristhybelovedgoneothoufairestamongwomenwhitheristhybelovedturnedasidethatwemayseekhimwiththee 23 0 23
        mybelovedisgonedownintohisgardentothebedsofspicestofeedinthegardensandtogatherlilies 22 0 22
        iammybelovedsandmybelovedisminehefeedethamongthelilies 14 0 14
        returnreturnoshulamitereturnreturnthatwemaylookupontheewhatwillyeseeintheshulamiteasitwerethecompanyoftwoarmies 27 12 19
        iammybelovedsandhisdesireistowardme 10 0 10
        comemybelovedletusgoforthintothefieldletuslodgeinthevillages 16 0 16
        letusgetupearlytothevineyardsletusseeifthevineflourishwhetherthetendergrapeappearandthepomegranatesbudforththerewilligivetheemyloves 32 0 32
        themandrakesgiveasmellandatourgatesareallmannerofpleasantfruitsnewandoldwhichihavelaidupfortheeomybeloved 28 0 28
        othatthouwertasmybrotherthatsuckedthebreastsofmymotherwhenishouldfindtheewithoutiwouldkisstheeyeaishouldnotbedespised 30 0 30
        iwouldleadtheeandbringtheeintomymothershousewhowouldinstructmeiwouldcausetheetodrinkofspicedwineofthejuiceofmypomegranate 30 0 30
        hislefthandshouldbeundermyheadandhisrighthandshouldembraceme 15 0 15
        ichargeyouodaughtersofjerusalemthatyestirnotupnorawakemyloveuntilheplease 19 0 19
        setmeasasealuponthineheartasasealuponthinearmforloveisstrongasdeathjealousyiscruelasthegravethecoalsthereofarecoalsoffirewhichhathamostvehementflame 39 0 39
        manywaterscannotquenchloveneithercanthefloodsdrownitifamanwouldgiveallthesubstanceofhishouseforloveitwouldutterlybecontemned 29 0 29
        iamawallandmybreastsliketowersthenwasiinhiseyesasonethatfoundfavour 20 0 20
        solomonhadavineyardatbaalhamonheletoutthevineyarduntokeeperseveryoneforthefruitthereofwastobringathousandpiecesofsilver 27 0 27
        myvineyardwhichismineisbeforemethouosolomonmusthaveathousandandthosethatkeepthefruitthereoftwohundred 24 0 24
        makehastemybelovedandbethouliketoaroeortoayounghartuponthemountainsofspices 21 0 21
        forshesaidwithinherselfifimaybuttouchhisgarmentishallbewhole 16 5 16
        andbeholdawomanofcanaancameoutofthesamecoastsandcrieduntohimsayinghavemercyonmeolordthousonofdavidmydaughterisgrievouslyvexedwithadevil 35 17 35
        thencamesheandworshippedhimsayinglordhelpme 10 7 10
        andshesaidtruthlordyetthedogseatofthecrumbswhichfallfromtheirmasterstable 18 3 18
        andhesaiduntoherwhatwiltthoushesaithuntohimgrantthatthesemytwosonsmaysittheoneonthyrighthandandtheotherontheleftinthykingdom 35 12 35
        andthefoolishsaiduntothewisegiveusofyouroilforourlampsaregoneout 18 7 18
        butthewiseansweredsayingnotsolesttherebenotenoughforusandyoubutgoyerathertothemthatsellandbuyforyourselves 28 5 28
        afterwardcamealsotheothervirginssayinglordlordopentous 12 7 12
        nowpetersatwithoutinthepalaceandadamselcameuntohimsayingthoualsowastwithjesusofgalilee 21 14 21
        andwhenhewasgoneoutintotheporchanothermaidsawhimandsaiduntothemthatweretherethisfellowwasalsowithjesusofnazareth 28 20 28
        whenhewassetdownonthejudgmentseathiswifesentuntohimsayinghavethounothingtodowiththatjustmanforihavesufferedmanythingsthisdayinadreambecauseofhim 38 15 38
        forshesaidifimaytouchbuthisclothesishallbewhole 14 3 14
        andshewentforthandsaiduntohermotherwhatshalliaskandshesaidtheheadofjohnthebaptist 22 9 13 16 22
        andshecameinstraightwaywithhasteuntothekingandaskedsayingiwillthatthougivemebyandbyinachargertheheadofjohnthebaptist 31 13 31
        andsheansweredandsaiduntohimyeslordyetthedogsunderthetableeatofthechildrenscrumbs 20 7 20
        andwhenshesawpeterwarminghimselfshelookeduponhimandsaidandthoualsowastwithjesusofnazareth 21 13 21
        andamaidsawhimagainandbegantosaytothemthatstoodbythisisoneofthem 20 15 20
        andtheysaidamongthemselveswhoshallrollusawaythestonefromthedoorofthesepulchre 18 5 18
        thushaththelorddealtwithmeinthedayswhereinhelookedonmetotakeawaymyreproachamongmen 22 0 22
        thensaidmaryuntotheangelhowshallthisbeseeingiknownotaman 16 6 16
        andmarysaidbeholdthehandmaidofthelordbeituntomeaccordingtothywordandtheangeldepartedfromher 23 3 17
        andshespakeoutwithaloudvoiceandsaidblessedartthouamongwomenandblessedisthefruitofthywomb 23 10 23
        andwhenceisthistomethatthemotherofmylordshouldcometome 16 0 16
        forloassoonasthevoiceofthysalutationsoundedinmineearsthebabeleapedinmywombforjoy 22 0 22
        andblessedisshethatbelievedforthereshallbeaperformanceofthosethingswhichweretoldherfromthelord 22 0 22
        andmarysaidmysouldothmagnifythelord 9 3 9
        andmyspirithathrejoicedingodmysaviour 9 0 9
        forhehathregardedthelowestateofhishandmaidenforbeholdfromhenceforthallgenerationsshallcallmeblessed 20 0 20
        forhethatismightyhathdonetomegreatthingsandholyishisname 16 0 16
        andhismercyisonthemthatfearhimfromgenerationtogeneration 13 0 13
        hehathshewedstrengthwithhisarmhehathscatteredtheproudintheimaginationoftheirhearts 18 0 18
        hehathputdownthemightyfromtheirseatsandexaltedthemoflowdegree 15 0 15
        hehathfilledthehungrywithgoodthingsandtherichhehathsentemptyaway 16 0 16
        hehathholpenhisservantisraelinremembranceofhismercy 11 0 11
        ashespaketoourfatherstoabrahamandtohisseedforever 14 0 14
        andhismotheransweredandsaidnotsobutheshallbecalledjohn 14 6 14
        andwhentheysawhimtheywereamazedandhismothersaiduntohimsonwhyhastthouthusdealtwithusbeholdthyfatherandihavesoughttheesorrowing 31 14 31
        anditcametopassashespakethesethingsacertainwomanofthecompanylifteduphervoiceandsaiduntohimblessedisthewombthatbaretheeandthepapswhichthouhastsucked 38 24 38
        andtherewasawidowinthatcityandshecameuntohimsayingavengemeofmineadversary 19 14 19
        butacertainmaidbeheldhimashesatbythefireandearnestlylookeduponhimandsaidthismanwasalsowithhim 25 19 25
        andwhentheywantedwinethemotherofjesussaithuntohimtheyhavenowine 16 12 16
        hismothersaithuntotheservantswhatsoeverhesaithuntoyoudoit 13 6 13
        thensaiththewomanofsamariauntohimhowisitthatthoubeingajewaskestdrinkofmewhichamawomanofsamariaforthejewshavenodealingswiththesamaritans 35 8 26
        thewomansaithuntohimsirthouhastnothingtodrawwithandthewellisdeepfromwhencethenhastthouthatlivingwater 25 5 25
        artthougreaterthanourfatherjacobwhichgaveusthewellanddrankthereofhimselfandhischildrenandhiscattle 22 0 22
        thewomansaithuntohimsirgivemethiswaterthatithirstnotneithercomehithertodraw 19 5 19
        thewomanansweredandsaidihavenohusbandjesussaiduntoherthouhastwellsaidihavenohusband 21 5 9
        thewomansaithuntohimsiriperceivethatthouartaprophet 13 5 13
        ourfathersworshippedinthismountainandyesaythatinjerusalemistheplacewheremenoughttoworship 20 0 20
        thewomansaithuntohimiknowthatmessiascomethwhichiscalledchristwhenheiscomehewilltellusallthings 24 5 24
        comeseeamanwhichtoldmeallthingsthateverididisnotthisthechrist 18 0 18
        shesaidnomanlordandjesussaiduntoherneitherdoicondemntheegoandsinnomore 20 2 5
        thensaidmarthauntojesuslordifthouhadstbeenheremybrotherhadnotdied 16 5 16
        butiknowthatevennowwhatsoeverthouwiltaskofgodgodwillgiveitthee 17 0 17
        marthasaithuntohimiknowthatheshallriseagainintheresurrectionatthelastday 18 4 18
        shesaithuntohimyealordibelievethatthouartthechristthesonofgodwhichshouldcomeintotheworld 23 4 23
        andwhenshehadsosaidshewentherwayandcalledmaryhersistersecretlysayingthemasteriscomeandcallethforthee 25 17 25
        thenwhenmarywascomewherejesuswasandsawhimshefelldownathisfeetsayinguntohimlordifthouhadstbeenheremybrotherhadnotdied 31 20 31
        jesussaidtakeyeawaythestonemarthathesisterofhimthatwasdeadsaithuntohimlordbythistimehestinkethforhehathbeendeadfourdays 31 18 31
        thensaiththedamselthatkeptthedooruntopeterartnotthoualsooneofthismansdiscipleshesaithiamnot 24 10 19
        thensherunnethandcomethtosimonpeterandtotheotherdisciplewhomjesuslovedandsaithuntothemtheyhavetakenawaythelordoutofthesepulchreandweknownotwheretheyhavelaidhim 39 20 39
        andtheysayuntoherwomanwhyweepestthoushesaithuntothembecausetheyhavetakenawaymylordandiknownotwheretheyhavelaidhim 29 13 29
        jesussaithuntoherwomanwhyweepestthouwhomseekestthoushesupposinghimtobethegardenersaithuntohimsirifthouhavebornehimhencetellmewherethouhastlaidhimandiwilltakehimaway 41 21 41
        jesussaithuntohermarysheturnedherselfandsaithuntohimrabboniwhichistosaymaster 18 12 13
        andpeteranswereduntohertellmewhetheryesoldthelandforsomuchandshesaidyeaforsomuch 22 18 22
        andwhenshewasbaptizedandherhouseholdshebesoughtussayingifyehavejudgedmetobefaithfultothelordcomeintomyhouseandabidethereandsheconstrainedus 34 12 30
        thesamefollowedpaulandusandcriedsayingthesemenaretheservantsofthemosthighgodwhichshewuntousthewayofsalvation 27 9 27
        """
        // END WOMEN
        var table: [String: [Int]] = [:]
        for line in data.split(separator: "\n") {
            let fields = line.split(separator: " ")
            table[String(fields[0])] = fields.dropFirst().compactMap { Int($0) }
        }
        return table
    }()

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
            // All native targets use the same p10 preparation and pin the
            // prepared ranges once when constructing the utterance.
            let corrected = Pronunciation.narrationText(trimmed)
                .replacingOccurrences(of: "\u{00B6}", with: " ")
                .split(whereSeparator: { $0.isWhitespace })
                .joined(separator: " ")
            #elseif os(watchOS)
            let corrected = Pronunciation.narrationText(trimmed)
            #else
            let corrected = Pronunciation.narrationText(trimmed)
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
                spokenText: spoken,
                femaleRanges: Self.femaleRanges(kind, shown: shown, spoken: spoken)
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
        visionPlaybackError = nil
        visionSubmittedID = nil
        visionStartedID = nil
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
        #endif
        #if os(tvOS) || os(watchOS) || os(visionOS)
        #if os(visionOS)
        let voices = visionReaderVoices
        let paragraphStarts = Set(verses.filter { $0.startsParagraph }.map(\.n))
        #else
        let voices = Self.readerVoices()
        #endif
        var pieces: [(utterance: AVSpeechUtterance, base: Int)] = []
        var pieceDelays: [TimeInterval] = []
        for (index, cue) in plan.1.enumerated() {
            #if os(visionOS)
            let string = cue.spokenText
            let timingKind: VisionPlaybackTiming.Kind
            switch cue.kind {
            case .frontLine:
                timingKind = .titleLine
            case .verse(let number):
                if paragraphStarts.contains(number) {
                    timingKind = .paragraph
                } else if index > 0 {
                    switch plan.1[index - 1].kind {
                    case .heading, .announcement, .front: timingKind = .structural
                    default: timingKind = .verse
                    }
                } else {
                    timingKind = .verse
                }
            default:
                timingKind = .structural
            }
            #else
            let end = index + 1 < starts.count ? starts[index + 1] : source.length
            let string = source.substring(with: NSRange(location: starts[index], length: end - starts[index]))
            #endif
            // Pin contextual IPA before splitting a mixed-speaker verse.
            let pinned = numberedFront ? NSAttributedString(string: string) : Pronunciation.pinPrepared(string)
            var cursor = 0
            func addPiece(until end: Int, voice: AVSpeechSynthesisVoice?) {
                guard end > cursor else { return }
                let range = NSRange(location: cursor, length: end - cursor)
                let segment = AVSpeechUtterance(attributedString: pinned.attributedSubstring(from: range))
                segment.voice = voice
                segment.rate = speechRate(speed)
                #if os(visionOS)
                // One short lead gives the highlight a frame before audio.
                // No timer is added on top of this utterance delay.
                let timing = VisionPlaybackTiming.delays(for: timingKind,
                    firstPiece: cursor == 0, lastPiece: end == pinned.length)
                segment.preUtteranceDelay = timing.pre
                segment.postUtteranceDelay = timing.post
                #else
                segment.preUtteranceDelay = 0
                segment.postUtteranceDelay = index + 1 == starts.count && end == pinned.length ? 0.15 : 0
                pieceDelays.append(cursor == 0 ? (index == 0 ? 0.30 : pauses[index - 1]) : 0)
                #endif
                pieces.append((segment, cue.range.location + cursor))
                cursor = end
            }
            if let woman = voices.woman, pinned.string == string {
                for range in cue.femaleRanges {
                    addPiece(until: range.location, voice: voices.narrator)
                    let end = NSMaxRange(range)
                    addPiece(until: end == cue.range.length ? pinned.length : end, voice: woman)
                }
            }
            addPiece(until: pinned.length, voice: voices.narrator)
        }
        #else
        let pinned = numberedFront ? NSAttributedString(string: plan.0) : Pronunciation.pinPrepared(plan.0)
        let single = AVSpeechUtterance(attributedString: pinned)
        single.voice = Self.standardBritishVoice()
        single.rate = speechRate(speed)
        single.postUtteranceDelay = 0.15
        let pieces = [(utterance: single, base: 0)]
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
            self.light(plan.1[0].kind)
            self.note("Starting reading: \(plan.1.count) cues, \(plan.0.count) characters, \(pieces.count) speech segment(s), voice \(finalUtterance.voice?.name ?? "system"), rate \(String(format: "%.2f", finalUtterance.rate))")
            #if os(tvOS)
            self.diagnostic("TV SPEECH QUEUED: chars=\((plan.0 as NSString).length); cues=\(plan.1.count); segments=\(pieces.count); rate=\(String(format: "%.2f", finalUtterance.rate)); audio=\(self.audioSnapshot())")
            #endif
            #if os(visionOS)
            self.visionSegments = pieces.map { $0.utterance }
            self.litCue = 0
            self.speakVisionSegment(0, request: request)
            #elseif os(tvOS) || os(watchOS)
            self.sections = pieces
            self.sectionDelays = pieceDelays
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
              let cueIndex = cues.firstIndex(where: { NSLocationInRange(sections[index].base, $0.range) }) else { return }
        sectionIndex = index
        if sections[index].base == cues[cueIndex].range.location {
            litCue = cueIndex
            lastCallbackLocation = sections[index].base
            light(cues[cueIndex].kind)
            meter.characterOffset = 0
            meter.value = 0
            scrollMeter.value = 0
        }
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
            // Let SwiftUI publish the new cue, then submit immediately.
            // AVSpeech's single short pre-delay supplies the visual lead.
            await Task.yield()
            guard let self, self.generation == request, self.active else { return }
            while self.paused {
                try? await Task.sleep(nanoseconds: 20_000_000)
                guard self.generation == request, self.active else { return }
            }
            guard self.visionSegments.indices.contains(index) else {
                self.failVisionPlayback("Speech could not be queued. Press Play to try again.")
                return
            }
            let utterance = self.visionSegments[index]
            let id = ObjectIdentifier(utterance)
            self.visionSubmittedID = id
            self.visionStartedID = nil
            self.synthesizer.speak(utterance)
            // A missing start callback must never leave the UI stuck on Pause.
            // Do not queue a duplicate utterance if the voice service is slow.
            try? await Task.sleep(nanoseconds: 5_000_000_000)
            guard self.generation == request, self.active, !self.paused,
                  self.visionSubmittedID == id, self.visionStartedID != id,
                  !self.synthesizer.isSpeaking else { return }
            self.failVisionPlayback("Speech did not start. Press Play to try again.")
        }
    }

    private func failVisionPlayback(_ message: String) {
        diagnostic("VISION PLAYBACK FAILED: \(message)")
        stopPlayback(clearHandover: true, reason: message)
        visionPlaybackError = message
    }
    #endif

    #if os(visionOS)
    /// Navigation must never toggle a paused reader back into playback.
    func pauseForVisionMenu() {
        guard active || synthesizer.isSpeaking else { return }
        pauseOnStart = true
        paused = true
        playing = false
        if synthesizer.isSpeaking && !synthesizer.isPaused {
            synthesizer.pauseSpeaking(at: .immediate)
        }
    }
    #endif

    func toggle() {
        #if os(visionOS)
        // Logical pause state is authoritative while a segment is being
        // prepared or an AVFoundation pause is still in flight.
        guard active else { return }
        if paused {
            pauseOnStart = false
            paused = false
            playing = true
            if synthesizer.isPaused { synthesizer.continueSpeaking() }
        } else {
            pauseOnStart = true
            paused = true
            playing = false
            if synthesizer.isSpeaking && !synthesizer.isPaused {
                synthesizer.pauseSpeaking(at: .immediate)
            }
        }
        return
        #else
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
        #endif
    }

    func beginHandover(seconds: TimeInterval = 2.5) {
        handoverDeadline = Date().addingTimeInterval(seconds)
    }

    func stop() {
        #if os(visionOS)
        visionPlaybackError = nil
        #endif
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
        #elseif os(visionOS)
        visionSegments.removeAll()
        visionSubmittedID = nil
        visionStartedID = nil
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
        if meter.characterOffset != displayOffset {
            meter.characterOffset = displayOffset
            meter.value = min(1, max(0, Double(displayOffset) / Double(max(1, cue.displayLength))))
        }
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
        let id = ObjectIdentifier(utterance)
        if Thread.isMainThread {
            MainActor.assumeIsolated {
                guard self.utteranceBases[id] != nil, self.active else { return }
                self.apply(characterRange,
                           base: self.utteranceBases[id] ?? 0)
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
        #if !os(visionOS)
        print("[KJB AUDIO DIAGNOSTICS] delegate didStart callback; utterance=\(id); synthesizer=\(ObjectIdentifier(synthesizer))")
        #endif
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self else { return }
                #if !os(visionOS)
                self.diagnostic("DELEGATE DID START")
                #endif
                guard self.utteranceBases[id] != nil else { return }
                #if os(visionOS)
                self.visionStartedID = id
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
        let id = ObjectIdentifier(utterance)
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self, self.utteranceBases[id] != nil else { return }
                #if os(visionOS)
                if self.active && !self.paused {
                    self.synthesizer.continueSpeaking()
                }
                #endif
                self.note("SYNTH DID PAUSE; cueIndex=\(self.litCue); isSpeaking=\(self.synthesizer.isSpeaking); isPaused=\(self.synthesizer.isPaused)")
                #if os(tvOS)
                self.diagnostic("AUDIO AT SYNTH PAUSE: \(self.audioSnapshot())")
                #endif
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didContinue utterance: AVSpeechUtterance) {
        let id = ObjectIdentifier(utterance)
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self, self.utteranceBases[id] != nil else { return }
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
                guard self.utteranceBases[id] != nil else {
                    self.diagnostic("CANCEL CALLBACK IS STALE/UNOWNED")
                    return
                }
                self.note("SYNTH DID CANCEL; active=\(self.active); cueIndex=\(self.litCue); isSpeaking=\(self.synthesizer.isSpeaking)")
                #if os(visionOS)
                if self.active {
                    self.failVisionPlayback("Speech was interrupted. Press Play to try again.")
                }
                #endif
                #if os(tvOS)
                self.diagnostic("AUDIO AT SYNTH CANCEL: \(self.audioSnapshot())")
                #endif
            }
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didFinish utterance: AVSpeechUtterance) {
        let id = ObjectIdentifier(utterance)
        #if !os(visionOS)
        print("[KJB AUDIO DIAGNOSTICS] delegate didFinish callback; utterance=\(id); synthesizer=\(ObjectIdentifier(synthesizer))")
        #endif
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self else { return }
                #if !os(visionOS)
                self.diagnostic("DELEGATE DID FINISH")
                #endif
                #if os(tvOS)
                #endif
                #if os(tvOS) || os(watchOS)
                guard self.active, self.sections.indices.contains(self.sectionIndex),
                      ObjectIdentifier(self.sections[self.sectionIndex].utterance) == id else { return }
                if self.sectionIndex + 1 < self.sections.count {
                    self.utteranceBases.removeValue(forKey: id)
                    let next = self.sectionIndex + 1
                    if self.sectionDelays[next] == 0 {
                        self.presentSection(next, request: self.generation)
                        return
                    }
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
                // Only the currently submitted segment may advance playback;
                // a stale or duplicate completion must not schedule it twice.
                guard self.active, self.visionSubmittedID == id,
                      self.utteranceBases[id] != nil else { return }
                if let index = self.visionSegments.firstIndex(where: { ObjectIdentifier($0) == id }),
                   index + 1 < self.visionSegments.count {
                    let next = self.visionSegments[index + 1]
                    guard let base = self.utteranceBases[ObjectIdentifier(next)],
                          let cue = self.cues.firstIndex(where: { NSLocationInRange(base, $0.range) }) else {
                        self.failVisionPlayback("Speech could not continue to the next line. Press Play to try again.")
                        return
                    }
                    self.utteranceBases.removeValue(forKey: id)
                    self.visionSubmittedID = nil
                    self.visionStartedID = nil
                    let sameVerse = self.cues[cue].range.location != base
                    if !sameVerse {
                        self.litCue = cue
                        self.meter.characterOffset = 0
                        self.meter.value = 0
                        self.light(self.cues[cue].kind)
                    }
                    self.speakVisionSegment(index + 1, request: self.generation)
                    return
                }
                #endif
                guard self.utteranceID == id,
                      self.active else { return }

                let finished = self.completion
                self.completion = nil
                self.note("SYNTH DID FINISH; active=\(self.active); cueIndex=\(self.litCue)")
                #if os(tvOS)
                self.diagnostic("AUDIO AT SYNTH FINISH: \(self.audioSnapshot())")
                #endif
                self.utteranceID = nil
                self.utteranceBases.removeAll()
                #if os(visionOS)
                self.visionSegments.removeAll()
                self.visionSubmittedID = nil
                self.visionStartedID = nil
                #endif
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