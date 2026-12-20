import Foundation

@main
struct TVMenuHeaderTests {
    static func main() {
        let height: Double = 70
        func check(_ menu: Double, _ old: Double, _ new: Double,
                   _ expected: TVMenuSection?, _ offset: Double = 0) {
            let result = TVMenuHeaderViewport.docked(tops: [.menu: menu, .old: old, .new: new],
                                                     height: height)
            precondition(result?.section == expected)
            if expected != nil { precondition(result?.offset == offset) }
        }
        check(18, 380, 2000, nil)
        check(0, 362, 1982, .menu)
        check(-300, 62, 1682, .menu, -8)
        check(-361, 1, 1621, .menu, -69)
        check(-362, 0, 1620, .old)
        check(-900, -538, 1082, .old)
        check(-1950, -1588, 32, .old, -38)
        check(-1982, -1620, 0, .new)
        check(-2500, -2138, -518, .new)
        // Reverse scrolling uses the same boundary without a sticky state.
        check(-1982, -1620, 0, .new)
        check(-1950, -1588, 32, .old, -38)
        check(-362, 0, 1620, .old)
        check(-361, 1, 1621, .menu, -69)
        check(18, 380, 2000, nil)
        precondition(TVMenuHeaderViewport.docked(tops: [:], height: height) == nil)
        precondition(TVMenuHeaderViewport.docked(tops: [.menu: -1], height: 0) == nil)
        print("TV menu sticky headers: all three sections, both directions and push-off passed.")
    }
}
