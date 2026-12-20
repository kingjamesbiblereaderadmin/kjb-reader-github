/// Deliberate visionOS-only pauses. The scheduler does not add a second
/// sleep; AVSpeech's pre-delay gives the already-published cue a frame.
enum VisionPlaybackTiming {
    enum Kind { case verse, paragraph, structural, titleLine }

    struct Delays {
        let pre: Double
        let post: Double
    }

    static func delays(for kind: Kind, firstPiece: Bool, lastPiece: Bool) -> Delays {
        let lead: Double
        let tail: Double
        switch kind {
        case .verse: lead = 0.06; tail = 0.03
        case .paragraph: lead = 0.18; tail = 0.03
        case .structural: lead = 0.12; tail = 0.04
        case .titleLine: lead = 0.06; tail = 0
        }
        return Delays(pre: firstPiece ? lead : 0, post: lastPiece ? tail : 0)
    }
}
