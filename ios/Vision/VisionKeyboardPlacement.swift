import Foundation

/// Clamps the floating keyboard to the results area, keeping its controls
/// reachable even when the app window is resized.
struct VisionKeyboardPlacement {
    private var requestedSize = CGSize(width: 880, height: 332)
    private var requestedOrigin: CGPoint?
    private let margin: CGFloat = 8

    private func available(_ bounds: CGSize) -> CGSize {
        CGSize(width: max(0, bounds.width - margin * 2),
               height: max(0, bounds.height - margin * 2))
    }

    private func clampedSize(_ size: CGSize, in bounds: CGSize) -> CGSize {
        let area = available(bounds)
        return CGSize(width: min(area.width, max(560, size.width)),
                      height: min(area.height, max(280, size.height)))
    }

    private func clampedOrigin(_ origin: CGPoint, size: CGSize, in bounds: CGSize) -> CGPoint {
        CGPoint(x: min(max(margin, origin.x), max(margin, bounds.width - margin - size.width)),
                y: min(max(margin, origin.y), max(margin, bounds.height - margin - size.height)))
    }

    func frame(in bounds: CGSize) -> CGRect {
        let size = clampedSize(requestedSize, in: bounds)
        let origin = requestedOrigin ?? CGPoint(x: (bounds.width - size.width) / 2, y: margin)
        return CGRect(origin: clampedOrigin(origin, size: size, in: bounds), size: size)
    }

    func preview(in bounds: CGSize, move: CGSize = .zero, resize: CGSize = .zero) -> CGRect {
        let base = frame(in: bounds)
        let size = clampedSize(CGSize(width: base.width + resize.width,
                                     height: base.height + resize.height), in: bounds)
        let origin = CGPoint(x: base.minX + move.width, y: base.minY + move.height)
        return CGRect(origin: clampedOrigin(origin, size: size, in: bounds), size: size)
    }

    mutating func move(by delta: CGSize, in bounds: CGSize) {
        requestedOrigin = preview(in: bounds, move: delta).origin
    }

    mutating func resize(by delta: CGSize, in bounds: CGSize) {
        let result = preview(in: bounds, resize: delta)
        requestedSize = result.size
        requestedOrigin = result.origin
    }
}
