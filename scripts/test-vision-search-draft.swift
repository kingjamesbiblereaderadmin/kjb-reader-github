import Foundation

@main
struct VisionSearchDraftTests {
    static func main() {
        let draft = VisionSearchDraft()
        precondition(!draft.canSubmit)
        draft.deleteLast()
        precondition(draft.query == "")
        for key in ["G", "o", "d", " ", "s", "a", "i", "d"] { draft.append(key) }
        precondition(draft.query == "God said" && draft.canSubmit)
        draft.append(" ")
        precondition(draft.submittedQuery == "God said")
        precondition(draft.query == "God said ")
        draft.deleteLast()
        draft.append("’")
        draft.append("s")
        precondition(draft.query == "God said’s")
        draft.deleteLast()
        draft.deleteLast()
        precondition(draft.query == "God said")
        // A programmatic draft change and subsequent reset use the same model.
        draft.query = "  Psalm 119:1 "
        precondition(draft.submittedQuery == "Psalm 119:1")
        draft.clear()
        draft.append(" ")
        precondition(!draft.canSubmit)
        draft.clear()
        draft.append("e\u{301}")
        draft.deleteLast()
        precondition(draft.query.isEmpty)
        // All four keyboard rows occupy the results area at each window size.
        for bounds in [(650.0, 300.0), (1000.0, 500.0), (1400.0, 750.0)] {
            let layout = VisionKeyboardLayout(width: bounds.0, height: bounds.1)
            precondition(layout.keyHeight * 4 + layout.padding * 2 + layout.spacing * 3 == bounds.1)
            precondition(layout.keyFont >= 16 && layout.actionFont >= 14)
        }
        let compact = VisionKeyboardLayout(width: 650, height: 300)
        let large = VisionKeyboardLayout(width: 1400, height: 750)
        precondition(large.keyHeight > compact.keyHeight && large.keyFont > compact.keyFont)
        print("Vision fixed keyboard scales to the full results area.")
        let normal = VisionPlaybackTiming.delays(for: .verse, firstPiece: true, lastPiece: true)
        precondition(normal.pre == 0.12 && normal.post == 0.03)
        let paragraph = VisionPlaybackTiming.delays(for: .paragraph, firstPiece: true, lastPiece: true)
        precondition(paragraph.pre > normal.pre)
        let structural = VisionPlaybackTiming.delays(for: .structural, firstPiece: true, lastPiece: true)
        precondition(structural.pre > normal.pre)
        let title = VisionPlaybackTiming.delays(for: .titleLine, firstPiece: true, lastPiece: true)
        precondition(title.pre == 0.12 && title.post == 0)
        let middle = VisionPlaybackTiming.delays(for: .verse, firstPiece: false, lastPiece: false)
        precondition(middle.pre == 0 && middle.post == 0)
        // A printed pilcrow must never shift speech by one word. The
        // displayed positions remain correct with italic and Unicode text.
        let displayed = VisionPlaybackTiming.displayVerse("¶  [In] the beginning")
        precondition(displayed == "¶ In the beginning")
        let displayedStarts = VisionPlaybackTiming.wordStarts(displayed)
        precondition(displayedStarts == [2, 5, 9])
        precondition(VisionPlaybackTiming.wordStarts("In the beginning") == [0, 3, 7])
        precondition(VisionPlaybackTiming.wordStarts("e\u{301} and") == [0, 3])
        // The fallback changes voices/routes only before genuine word
        // progress; no retry may repeat an already-spoken verse.
        typealias Attempt = VisionPlaybackTiming.AudioAttempt
        precondition(Attempt.first(applicationReady: true) == .applicationPreferred)
        precondition(Attempt.first(applicationReady: false) == .systemDefault)
        precondition(Attempt.applicationPreferred.usesApplicationSession)
        precondition(Attempt.applicationPreferred.selectsPreferredVoice)
        precondition(Attempt.applicationPreferred.fallback(afterWordProgress: false) == .applicationDefault)
        precondition(Attempt.applicationDefault.usesApplicationSession)
        precondition(!Attempt.applicationDefault.selectsPreferredVoice)
        precondition(Attempt.applicationDefault.fallback(afterWordProgress: false) == .systemDefault)
        precondition(!Attempt.systemDefault.usesApplicationSession)
        precondition(Attempt.systemDefault.fallback(afterWordProgress: false) == nil)
        for attempt in [Attempt.applicationPreferred, .applicationDefault, .systemDefault] {
            precondition(attempt.timeoutTicks > 0)
            precondition(attempt.fallback(afterWordProgress: true) == nil)
        }
        precondition(VisionPlaybackTiming.stalledTimeoutTicks > Attempt.systemDefault.timeoutTicks)
        precondition(!VisionPlaybackTiming.acceptsCompletion(wordProgress: false, didStart: false, elapsed: 5))
        precondition(!VisionPlaybackTiming.acceptsCompletion(wordProgress: false, didStart: true, elapsed: 0.01))
        precondition(VisionPlaybackTiming.acceptsCompletion(wordProgress: false, didStart: true, elapsed: 0.25))
        precondition(VisionPlaybackTiming.acceptsCompletion(wordProgress: true, didStart: false, elapsed: 0.01))
        print("Vision audio route fallback and silent completion checks passed.")
        print("Vision speech timing and printed-word mapping passed.")
        print("Vision search draft: typing, spaces, punctuation, deletion, clear, programmatic edits and submission passed.")
    }
}
