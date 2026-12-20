/// Resolve the docked Psalm 119 label from one snapshot of scroll geometry.
/// This function never moves focus, scrolls the page, or changes the speech cursor.
enum TVStanzaViewport {
    struct Frame {
        let top: Double
        let bottom: Double
    }

    static func manualStep(verse: Int, delta: Int, lastVerse: Int) -> Int {
        min(max(1, verse + delta), lastVerse)
    }

    enum ManualTransition: Equatable {
        case withinGroup
        case replaceAtOpener
        // A replacement is already at its opener. Other landings need a
        // direct, non-animated scroll after the new viewport is mounted.
        case replaceAndLand(Int)
    }

    static func manualTransition(previousStart: Int?, groupStart: Int, verse: Int) -> ManualTransition {
        if previousStart == groupStart { return .withinGroup }
        return verse == groupStart ? .replaceAtOpener : .replaceAndLand(verse)
    }

    /// Earlier verses/labels must not reappear above the active opener.
    /// Later printed headings remain available as a preview. This policy is
    /// reversible simply by selecting an earlier stanza.
    static func manualRowVisible(start: Int, verse: Int, heading: Bool) -> Bool {
        heading ? verse > start : verse >= start
    }

    /// ALEPH is displayed in the strip, never as an inline duplicate.
    static func inlineHeadingVisible(verse: Int, permanentlyDocked: Int?) -> Bool {
        verse != permanentlyDocked
    }

    /// Resolve the selected eight-verse group during manual stanza browsing.
    static func groupRange(starts: [Int], verse: Int, lastVerse: Int) -> Range<Int>? {
        guard verse >= 1, verse <= lastVerse,
              let start = starts.last(where: { $0 <= verse }) else { return nil }
        let end = starts.first(where: { $0 > start }) ?? (lastVerse + 1)
        return start..<end
    }

    /// The selected verse chooses a stanza immediately. Only its opener
    /// can request a top anchor; later verses never re-scroll the opener.
    static func manualSelection(starts: [Int], verse: Int) -> (start: Int?, anchor: Int?) {
        guard let start = starts.last(where: { $0 <= verse }) else { return (nil, nil) }
        return (start, start == verse ? verse : nil)
    }

    /// Native focus sometimes scrolls the hidden printed heading back into
    /// view. Correct only that gap, not normal forward scrolling. If the
    /// selected verse cannot fit below the opener, anchor the selected verse.
    static func manualGapCorrection(start: Int, verse: Int, opener: Frame,
                                    selected: Frame, pageHeight: Double) -> Int? {
        guard pageHeight > 0 else { return nil }
        if verse == start {
            return opener.top > 3 || opener.top < -3 ? start : nil
        }
        guard opener.top > 3 else { return nil }
        return selected.bottom - opener.top <= pageHeight + 3 ? start : verse
    }

    /// Stale geometry cannot undo an intentional remote selection. Playback
    /// and fresh chapter entry instead use the viewport, as before.
    static func displayStart(playing: Bool, naming: Bool, manual: Int?, viewport: Int?,
                             initial: Int? = nil, spokenDocked: Int? = nil) -> Int? {
        if naming { return spokenDocked }
        if playing { return viewport ?? initial }
        return manual ?? viewport ?? initial
    }

    static func pinnedStart(starts: [Int], frames: [Int: Frame],
                            pageHeight: Double, previous: Int?,
                            permanentlyDocked: Int? = nil) -> Int? {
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
              let start: Int = starts.last(where: { $0 <= topVerse }) else {
            // A transient empty/incomplete layout must not bring ALEPH back.
            return previous
        }
        if start == permanentlyDocked { return start }
        guard let heading: Frame = frames[-start] else { return previous }

        // Pin only when the actual printed heading has passed the top edge.
        // A small release tolerance avoids flicker from subpixel focus motion.
        let bottom = heading.bottom
        if previous == start { return bottom <= 2 ? start : nil }
        return bottom <= 0 ? start : nil
    }
}
