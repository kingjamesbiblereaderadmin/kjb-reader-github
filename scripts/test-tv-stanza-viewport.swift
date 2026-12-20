import Foundation

@main
struct TVStanzaViewportTests {
    static func main() throws {
        let path = "ios/Watch/KJBWatch/bible/PSA.json"
        let data = try Data(contentsOf: URL(fileURLWithPath: path))
        struct Verse: Decodable { let n: Int; let h: String? }
        let chapter = try JSONDecoder().decode([[Verse]].self, from: data)[118]
        let starts = chapter.filter { $0.h != nil }.map(\.n)
        precondition(starts == Array(stride(from: 1, through: 169, by: 8)))
        precondition(chapter.count == 176)

        let height: Double = 500
        func frame(_ top: Double, _ height: Double = 32) -> TVStanzaViewport.Frame {
            TVStanzaViewport.Frame(top: top, bottom: top + height)
        }
        func pin(_ frames: [Int: TVStanzaViewport.Frame], _ previous: Int? = nil) -> Int? {
            TVStanzaViewport.pinnedStart(starts: starts, frames: frames,
                                       pageHeight: height, previous: previous, permanentlyDocked: 1)
        }

        // ALEPH is already docked before any frame is measured, without
        // a printed row, and stays docked while its name is spoken.
        precondition(TVStanzaViewport.displayStart(playing: false, naming: false,
                     manual: nil, viewport: nil, initial: 1) == 1)
        precondition(TVStanzaViewport.displayStart(playing: true, naming: true,
                     manual: nil, viewport: nil, initial: 1, spokenDocked: 1) == 1)
        precondition(TVStanzaViewport.displayStart(playing: true, naming: false,
                     manual: nil, viewport: 1, initial: nil) == 1)
        precondition(!TVStanzaViewport.inlineHeadingVisible(verse: 1, permanentlyDocked: 1))
        for verse in 1...8 {
            precondition(TVStanzaViewport.pinnedStart(starts: starts, frames: [verse: frame(0)],
                         pageHeight: height, previous: nil, permanentlyDocked: 1) == 1)
        }
        for start in starts.dropFirst() {
            precondition(TVStanzaViewport.inlineHeadingVisible(verse: start, permanentlyDocked: 1))
            precondition(TVStanzaViewport.pinnedStart(starts: starts,
                         frames: [-start: frame(-32), start: frame(0)], pageHeight: height,
                         previous: 1, permanentlyDocked: 1) == start)
            precondition(TVStanzaViewport.displayStart(playing: true, naming: true,
                         manual: nil, viewport: start, initial: nil, spokenDocked: nil) == nil)
        }

        for start in starts {
            // New groups reset directly to their opener; crossing backwards
            // must land directly on the preceding group's last verse, not
            // animate from its opener. Same-group movement stays unchanged.
            precondition(TVStanzaViewport.manualTransition(previousStart: nil,
                         groupStart: start, verse: start) == .replaceAtOpener)
            if start > 1 {
                precondition(TVStanzaViewport.manualTransition(previousStart: start - 8,
                             groupStart: start, verse: start) == .replaceAtOpener)
                precondition(TVStanzaViewport.manualTransition(previousStart: start,
                             groupStart: start - 8, verse: start - 1) == .replaceAndLand(start - 1))
            }
            for verse in start...(start + 7) {
                precondition(TVStanzaViewport.manualTransition(previousStart: start,
                             groupStart: start, verse: verse) == .withinGroup)
                if verse != start {
                    precondition(TVStanzaViewport.manualTransition(previousStart: nil,
                                 groupStart: start, verse: verse) == .replaceAndLand(verse))
                }
                let group = TVStanzaViewport.groupRange(starts: starts, verse: verse, lastVerse: 176)
                precondition(group == start..<(start + 8))
                precondition(TVStanzaViewport.manualRowVisible(start: start, verse: verse, heading: false))
                precondition(!TVStanzaViewport.manualRowVisible(start: start, verse: start, heading: true))
                if start > 1 {
                    precondition(!TVStanzaViewport.manualRowVisible(start: start, verse: start - 1, heading: false))
                    // Moving backwards restores the preceding stanza's text;
                    // the stanza just left appears as a printed preview.
                    let back = start - 8
                    precondition(TVStanzaViewport.manualRowVisible(start: back, verse: start - 1, heading: false))
                    precondition(TVStanzaViewport.manualRowVisible(start: back, verse: start, heading: true))
                }
                if start < 169 {
                    precondition(TVStanzaViewport.manualRowVisible(start: start, verse: start + 8, heading: true))
                }
                precondition(TVStanzaViewport.manualStep(verse: verse, delta: 1, lastVerse: 176) == min(176, verse + 1))
                precondition(TVStanzaViewport.manualStep(verse: verse, delta: -1, lastVerse: 176) == max(1, verse - 1))
            }
            // Manual first-verse focus immediately pins and anchors every
            // stanza, even before the native viewport geometry catches up.
            let opener = TVStanzaViewport.manualSelection(starts: starts, verse: start)
            precondition(opener.start == start && opener.anchor == start)
            let stale: Int? = start == 1 ? nil : start - 8
            precondition(TVStanzaViewport.displayStart(playing: false, naming: false,
                         manual: start, viewport: stale) == start)
            precondition(TVStanzaViewport.displayStart(playing: false, naming: false,
                         manual: start, viewport: nil) == start)
            precondition(TVStanzaViewport.displayStart(playing: true, naming: false,
                         manual: start, viewport: stale) == stale)
            precondition(TVStanzaViewport.displayStart(playing: true, naming: true,
                         manual: start, viewport: start) == nil)
            for verse in (start + 1)...(start + 7) {
                let selection = TVStanzaViewport.manualSelection(starts: starts, verse: verse)
                precondition(selection.start == start && selection.anchor == nil)
            }
            // Native focus may reveal the now hidden heading above the
            // opener. Correct that gap without disturbing normal scrolling.
            precondition(TVStanzaViewport.manualGapCorrection(start: start, verse: start,
                         opener: frame(80), selected: frame(80), pageHeight: height) == start)
            precondition(TVStanzaViewport.manualGapCorrection(start: start, verse: start,
                         opener: frame(0), selected: frame(0), pageHeight: height) == nil)
            for verse in (start + 1)...(start + 7) {
                precondition(TVStanzaViewport.manualGapCorrection(start: start, verse: verse,
                             opener: frame(80), selected: frame(160), pageHeight: height) == start)
                precondition(TVStanzaViewport.manualGapCorrection(start: start, verse: verse,
                             opener: frame(-90), selected: frame(110), pageHeight: height) == nil)
                precondition(TVStanzaViewport.manualGapCorrection(start: start, verse: verse,
                             opener: frame(0), selected: frame(110), pageHeight: height) == nil)
                precondition(TVStanzaViewport.manualGapCorrection(start: start, verse: verse,
                             opener: frame(80), selected: frame(600), pageHeight: height) == verse)
            }
            // Later labels are inline while visible, including on reverse
            // scroll. The first group always stays docked.
            let visibleHeadingStart: Int? = start == 1 ? 1 : nil
            precondition(pin([-start: frame(4), start: frame(54)]) == visibleHeadingStart)
            precondition(pin([-start: frame(4), start: frame(54)], start) == visibleHeadingStart)
            // When the heading has left the viewport, pin even if verse one
            // of the stanza still has a paragraph/spacing gap above it.
            precondition(pin([-start: frame(-32), start: frame(18)]) == start)
            precondition(pin([-start: frame(-80), start: frame(0)]) == start)
            // Focus/animation jitter at the threshold and empty snapshots.
            precondition(pin([-start: frame(-31), start: frame(18)], start) == start)
            precondition(pin([:], start) == start)
            precondition(pin([start: frame(0)], start) == start)

            // Every one of the eight verse positions, forward and backward.
            for verse in Array(start...start+7) + Array((start...start+7).reversed()) {
                precondition(pin([-start: frame(-400), verse: frame(-1, 60)], start) == start)
            }
            // A genuine upward scroll past the printed heading releases it.
            precondition(pin([-start: frame(-25), start: frame(25)], start) == visibleHeadingStart)

            if start > 1 {
                let previous = start - 8
                // A next-stanza heading in view must not steal the strip from
                // the earlier verse which still intersects the viewport.
                let before: [Int: TVStanzaViewport.Frame] = [
                    -previous: frame(-600), start-1: frame(-12, 40),
                    -start: frame(48), start: frame(100)
                ]
                precondition(pin(before, previous) == previous)
                // Forward crossing and the same boundary in reverse.
                let crossed: [Int: TVStanzaViewport.Frame] = [
                    -previous: frame(-600), start-1: frame(-90),
                    -start: frame(-34), start: frame(16)
                ]
                precondition(pin(crossed, previous) == start)
                precondition(pin(before, start) == previous)
            }
        }
        precondition(TVStanzaViewport.pinnedStart(starts: [], frames: [:],
                     pageHeight: height, previous: 169) == nil)
        let ordinary = TVStanzaViewport.manualSelection(starts: [], verse: 1)
        precondition(ordinary.start == nil && ordinary.anchor == nil)
        print("Psalm 119: all 22 stanza boundaries and 176 verse positions passed (both directions).")
    }
}
