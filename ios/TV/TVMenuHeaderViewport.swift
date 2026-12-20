/// Sticky section labels are purely a function of scroll geometry.
enum TVMenuSection: CaseIterable, Hashable {
    case menu, old, new

    var title: String {
        switch self {
        case .menu: return "MENU"
        case .old: return "OLD TESTAMENT"
        case .new: return "NEW TESTAMENT"
        }
    }
}

enum TVMenuHeaderViewport {
    struct Docked: Equatable {
        let section: TVMenuSection
        let offset: Double
    }

    static func docked(tops: [TVMenuSection: Double], height: Double) -> Docked? {
        guard height > 0 else { return nil }
        let sections = TVMenuSection.allCases
        guard let i = sections.lastIndex(where: { (tops[$0] ?? .infinity) <= 0 })
        else { return nil }
        let section = sections[i]
        // The next heading pushes the old one off without changing any
        // scroll row's position or asking the focus engine to scroll twice.
        let next = sections.dropFirst(i + 1).compactMap { tops[$0] }.first
        let offset = next.map { min(0, $0 - height) } ?? 0
        return Docked(section: section, offset: offset)
    }
}
