import Foundation

/// Deliberate visionOS-only pauses. The scheduler publishes the cue, then
/// waits for its lead before handing speech to the system.
enum VisionPlaybackTiming {
    enum Kind { case verse, paragraph, structural, titleLine }

    /// Try the same cue using the app's playback route first, then the
    /// default voice on that route, and finally the system-managed route.
    /// Keep the successful configuration for subsequent cues.
    enum AudioAttempt: Equatable {
        case applicationPreferred, applicationDefault, systemDefault

        static func first(applicationReady: Bool) -> Self {
            applicationReady ? .applicationPreferred : .systemDefault
        }

        var usesApplicationSession: Bool { self != .systemDefault }
        var selectsPreferredVoice: Bool { self == .applicationPreferred }
        var timeoutTicks: Int { self == .systemDefault ? 50 : 40 }
        var label: String {
            switch self {
            case .applicationPreferred: return "app route / preferred voice"
            case .applicationDefault: return "app route / default voice"
            case .systemDefault: return "system route / default voice"
            }
        }

        func fallback(afterWordProgress: Bool) -> Self? {
            guard !afterWordProgress else { return nil }
            switch self {
            case .applicationPreferred: return .applicationDefault
            case .applicationDefault: return .systemDefault
            case .systemDefault: return nil
            }
        }
    }

    /// A completion arriving without a start or word event is not evidence
    /// that the speech was delivered. A very short completion with a start
    /// but no word event can also indicate a rejected/no-op utterance.
    static let stalledTimeoutTicks = 80

    static func acceptsCompletion(wordProgress: Bool, didStart: Bool, elapsed: TimeInterval) -> Bool {
        wordProgress || (didStart && elapsed >= 0.15)
    }

    // Match actual spoken words rather than stand-alone pilcrows/punctuation.
    // The returned offsets are in UTF-16 as required by AVSpeechSynthesizer.
    private static let words = try? NSRegularExpression(pattern: #"[\p{L}\p{N}]\S*"#)

    static func wordStarts(_ text: String) -> [Int] {
        let length = (text as NSString).length
        guard length > 0, let regex = words else { return [] }
        return regex.matches(in: text, range: NSRange(location: 0, length: length))
            .map { $0.range.location }
    }

    // Mirror the visible verse formatter: pilcrow spacing, italic markers
    // removed, but the printed paragraph marker retained for offset mapping.
    static func displayVerse(_ raw: String) -> String {
        var text = raw
        if text.contains("\u{00B6}") {
            text = text.replacingOccurrences(of: "\u{00B6}", with: "\u{00B6} ")
            while text.contains("  ") { text = text.replacingOccurrences(of: "  ", with: " ") }
            text = text.trimmingCharacters(in: .whitespaces)
        }
        return text.replacingOccurrences(of: "[", with: "").replacingOccurrences(of: "]", with: "")
    }

    struct Delays {
        let pre: Double
        let post: Double
    }

    static func delays(for kind: Kind, firstPiece: Bool, lastPiece: Bool) -> Delays {
        let lead: Double
        let tail: Double
        switch kind {
        case .verse: lead = 0.12; tail = 0.03
        case .paragraph: lead = 0.20; tail = 0.03
        case .structural: lead = 0.16; tail = 0.04
        case .titleLine: lead = 0.12; tail = 0
        }
        return Delays(pre: firstPiece ? lead : 0, post: lastPiece ? tail : 0)
    }
}
