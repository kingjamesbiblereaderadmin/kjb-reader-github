import Foundation

/// Resolve the docked Psalm 119 label from one snapshot of scroll geometry.
/// This function never moves focus, scrolls the page, or changes the speech cursor.
enum TVStanzaViewport {
    static func pinnedStart(starts: [Int], frames: [Int: CGRect],
                            pageHeight: CGFloat, previous: Int?) -> Int? {
        guard !starts.isEmpty else { return nil }

        // Only verse bodies determine the first visible verse. The printed
        // heading is a separate row and must not be mistaken for a verse.
        let visible = frames.filter {
            $0.key > 0 && $0.value.maxY > 0
                && (pageHeight <= 0 || $0.value.minY < pageHeight)
        }
        let crossing = visible.filter { $0.value.minY <= 0 }
        let top = crossing.max(by: { $0.value.minY < $1.value.minY })?.key
            ?? visible.min(by: { $0.value.minY < $1.value.minY })?.key
        guard let top, let start = starts.last(where: { $0 <= top }),
              let heading = frames[-start] else {
            // A transient empty/incomplete layout must not bring ALEPH back.
            return previous
        }

        // Pin only when the actual printed heading has passed the top edge.
        // A small release tolerance avoids flicker from subpixel focus motion.
        let bottom = heading.maxY
        if previous == start { return bottom <= 2 ? start : nil }
        return bottom <= 0 ? start : nil
    }
}
