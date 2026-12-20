/// The keyboard uses all four rows of the space beneath the search filters.
/// No manually persisted position or resize state can put controls offscreen.
struct VisionKeyboardLayout {
    let width: Double
    let height: Double
    let padding: Double = 16
    let spacing: Double = 8

    var keyHeight: Double { max(0, (height - 2 * padding - 3 * spacing) / 4) }
    var keyFont: Double { min(36, max(16, min(keyHeight * 0.46, width / 30))) }
    var actionFont: Double { min(28, max(14, min(keyHeight * 0.38, width / 35))) }
}
