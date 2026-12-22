import Foundation

/// Deliberate visionOS-only pauses. The scheduler publishes the cue, then
/// waits for its lead before handing speech to the system.
enum VisionPlaybackTiming {
    enum Kind { case verse, paragraph, structural, titleLine }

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
