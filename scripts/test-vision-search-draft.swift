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
        // Dragging/resizing must keep the entire keyboard in the results
        // area. A resize preview and its committed position must match.
        let bounds = CGSize(width: 1200, height: 650)
        var placement = VisionKeyboardPlacement()
        let initial = placement.frame(in: bounds)
        precondition(initial.width == 880 && initial.height == 332)
        precondition(initial.minY == 8)
        let delta = CGSize(width: 100, height: 90)
        let moving = placement.preview(in: bounds, move: delta)
        placement.move(by: delta, in: bounds)
        precondition(placement.frame(in: bounds) == moving)
        precondition(moving.minY == initial.minY + 90)
        let growth = CGSize(width: 200, height: 150)
        let enlarged = placement.preview(in: bounds, resize: growth)
        placement.resize(by: growth, in: bounds)
        precondition(placement.frame(in: bounds) == enlarged)
        precondition(enlarged.width > initial.width && enlarged.height > initial.height)
        precondition(enlarged.maxX <= bounds.width - 8 && enlarged.maxY <= bounds.height - 8)
        placement.move(by: CGSize(width: -10000, height: 10000), in: bounds)
        let clamped = placement.frame(in: bounds)
        precondition(clamped.minX == 8 && clamped.maxY == bounds.height - 8)
        let small = placement.frame(in: CGSize(width: 650, height: 300))
        precondition(small.minX >= 8 && small.minY >= 8 && small.maxX <= 642 && small.maxY <= 292)
        placement.resize(by: CGSize(width: -10000, height: -10000), in: bounds)
        precondition(placement.frame(in: bounds).size == CGSize(width: 560, height: 280))
        print("Vision keyboard move, resize, bounds and compact window tests passed.")
        print("Vision search draft: typing, spaces, punctuation, deletion, clear, native edits and submission passed.")
    }
}
