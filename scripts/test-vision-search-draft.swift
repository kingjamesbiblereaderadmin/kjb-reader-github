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
        // Switching to the native field edits the same draft.
        draft.query = "  Psalm 119:1 "
        precondition(draft.submittedQuery == "Psalm 119:1")
        draft.clear()
        draft.append(" ")
        precondition(!draft.canSubmit)
        draft.clear()
        draft.append("e\u{301}")
        draft.deleteLast()
        precondition(draft.query.isEmpty)
        print("Vision search draft: typing, spaces, punctuation, deletion, clear, native edits and submission passed.")
    }
}
