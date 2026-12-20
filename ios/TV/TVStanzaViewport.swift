/// Resolve the docked Psalm 119 label from one snapshot of scroll geometry.
/// This function never moves focus, scrolls the page, or changes the speech cursor.
enum TVStanzaViewport {
    struct Frame {
        let top: Double
        let bottom: Double
    }

    static func pinnedStart(starts: [Int], frames: [Int: Frame],
                            pageHeight: Double, previous: Int?) -> Int? {
        guard !starts.isEmpty else { return nil }

        // Only verse bodies determine the first visible verse. The printed
        // heading is a separate row and must not be mistaken for a verse.
        // Explicitly typed, single-pass selection avoids the chained type inference.
        // Only numeric viewport coordinates are needed here.
        var crossingVerse: Int?
        var crossingTop: Double = -Double.infinity
        var visibleVerse: Int?
        var visibleTop: Double = Double.infinity

        for (number, frame) in frames {
            guard number > 0, frame.bottom > 0 else { continue }
            if pageHeight > 0 && frame.top >= pageHeight { continue }

            let top: Double = frame.top
            if top <= 0 && top > crossingTop {
                crossingTop = top
                crossingVerse = number
            }
            if top < visibleTop {
                visibleTop = top
                visibleVerse = number
            }
        }

        guard let topVerse: Int = crossingVerse ?? visibleVerse,
              let start: Int = starts.last(where: { $0 <= topVerse }),
              let heading: Frame = frames[-start] else {
            // A transient empty/incomplete layout must not bring ALEPH back.
            return previous
        }

        // Pin only when the actual printed heading has passed the top edge.
        // A small release tolerance avoids flicker from subpixel focus motion.
        let bottom = heading.bottom
        if previous == start { return bottom <= 2 ? start : nil }
        return bottom <= 0 ? start : nil
    }
}
