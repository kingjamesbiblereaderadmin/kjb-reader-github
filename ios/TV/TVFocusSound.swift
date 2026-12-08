import SwiftUI
import UIKit
import ObjectiveC

/// tvOS plays a system click for every focus update, and the reader's page
/// moves focus each time the voice reaches a new verse, so that click sounded
/// over the reading.
///
/// The narration view host used to answer "no sound" for the whole app, but
/// hosting the root inside a second view host broke the focus engine and the
/// home screen stopped scrolling. SwiftUI owns the window's hosting controller,
/// so its answer is replaced at runtime instead: the same silence, with the
/// app's own root and its focus and scrolling left intact.
enum TVFocusSound {
    /// True while the voice is reading. The focus click is held back for as
    /// long as narration runs and comes back the moment it stops.
    static var silenced = false

    private static var installed = false
    private static var originalIMP: IMP?

    private typealias SoundAnswer =
        @convention(c) (AnyObject, Selector, UIFocusUpdateContext) -> UIFocusSoundIdentifier?

    /// The answer given in place of UIKit's own: no sound while the voice is
    /// on, otherwise whatever the view controller would have said.
    private static let answer: SoundAnswer = { object, selector, context in
        if TVFocusSound.silenced { return UIFocusSoundIdentifier.none }
        guard let original = TVFocusSound.originalIMP else { return nil }
        let inherited = unsafeBitCast(original, to: SoundAnswer.self)
        return inherited(object, selector, context)
    }

    static func installIfNeeded() {
        guard !installed else { return }
        guard let root = windowRootController() else { return }
        let selector = NSSelectorFromString("soundIdentifierForFocusUpdateInContext:")
        let host = type(of: root)
        guard class_getInstanceMethod(host, selector) != nil else { return }
        originalIMP = class_getMethodImplementation(host, selector)
        let replacement = unsafeBitCast(answer, to: IMP.self)
        // "@@:@" is the method's own signature: it takes one object (the focus
        // update context) and returns one object (the sound identifier).
        _ = class_replaceMethod(host, selector, replacement, "@@:")
        installed = true
    }

    private static func windowRootController() -> UIViewController? {
        let windows = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
        return (windows.first { $0.isKeyWindow } ?? windows.first)?.rootViewController
    }
}