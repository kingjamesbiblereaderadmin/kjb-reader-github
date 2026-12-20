/// Clamps the floating keyboard to the results area, keeping its controls
/// reachable even when the app window is resized.
struct VisionKeyboardPlacement {
    struct Size: Equatable {
        let width: Double
        let height: Double
        static let zero = Size(width: 0, height: 0)
    }
    struct Point: Equatable { let x: Double; let y: Double }
    struct Frame: Equatable {
        let origin: Point
        let size: Size
        var width: Double { size.width }
        var height: Double { size.height }
        var minX: Double { origin.x }
        var minY: Double { origin.y }
        var maxX: Double { minX + width }
        var maxY: Double { minY + height }
        var midX: Double { minX + width / 2 }
        var midY: Double { minY + height / 2 }
    }

    private var requestedSize = Size(width: 880, height: 332)
    private var requestedOrigin: Point?
    private let margin: Double = 8

    private func available(_ bounds: Size) -> Size {
        Size(width: max(0, bounds.width - margin * 2),
               height: max(0, bounds.height - margin * 2))
    }

    private func clampedSize(_ size: Size, in bounds: Size) -> Size {
        let area = available(bounds)
        return Size(width: min(area.width, max(560, size.width)),
                      height: min(area.height, max(280, size.height)))
    }

    private func clampedOrigin(_ origin: Point, size: Size, in bounds: Size) -> Point {
        Point(x: min(max(margin, origin.x), max(margin, bounds.width - margin - size.width)),
                y: min(max(margin, origin.y), max(margin, bounds.height - margin - size.height)))
    }

    func frame(in bounds: Size) -> Frame {
        let size = clampedSize(requestedSize, in: bounds)
        let origin = requestedOrigin ?? Point(x: (bounds.width - size.width) / 2, y: margin)
        return Frame(origin: clampedOrigin(origin, size: size, in: bounds), size: size)
    }

    func preview(in bounds: Size, move: Size = .zero, resize: Size = .zero) -> Frame {
        let base = frame(in: bounds)
        let size = clampedSize(Size(width: base.width + resize.width,
                                     height: base.height + resize.height), in: bounds)
        let origin = Point(x: base.minX + move.width, y: base.minY + move.height)
        return Frame(origin: clampedOrigin(origin, size: size, in: bounds), size: size)
    }

    mutating func move(by delta: Size, in bounds: Size) {
        requestedOrigin = preview(in: bounds, move: delta).origin
    }

    mutating func resize(by delta: Size, in bounds: Size) {
        let result = preview(in: bounds, resize: delta)
        requestedSize = result.size
        requestedOrigin = result.origin
    }
}
