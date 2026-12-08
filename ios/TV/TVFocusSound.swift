import SwiftUI
import UIKit
import ObjectiveC

/// tvOS plays a system click for every focus update, and the reader moves focus
/// as the voice reaches each verse, so that click sounded over the reading.
///
/// Two things were tried before this: hosting the whole app inside a second
/// view host (it silenced the click, but broke the focus engine so the home
/// screen stopped scrolling) and replacing the window's view controller answer
/// alone (the click stayed, because on tvOS the sound is answered by the view
/// that holds the focusable content, not by its view controller).
///
/// So the answer is replaced where it is actually given: the focus sound is
/// answered by views, and the classes that answer it are covered one by one —
/// the base view, the base view controller, and every class in the live view
/// hierarchy that answers for itself. Nothing about focus, scrolling or the
/// app's own root changes; only the sound is held back while the voice reads,
/// and it returns the moment reading stops.
enum TVFocusSound {
    /// Count focus sound decisions so a system click can be correlated with a speech cue.
    private(set) static var suppressedFocusUpdates = 0
    private(set) static var unsuppressedFocusUpdates = 0
    static var diagnosticSummary: String {
        "FOCUS SOUND: suppressed=\(suppressedFocusUpdates), allowed=\(unsuppressedFocusUpdates)"
    }

    /// True while the voice is reading.
    static var silenced = false {
        didSet {
            // Invalidate the previous sweep whether playback starts or stops.
            sweepGeneration &+= 1
            guard silenced else { return }

            // Make the counters describe this reading session, not hours of
            // ordinary remote navigation before Play was pressed.
            suppressedFocusUpdates = 0
            unsuppressedFocusUpdates = 0
            UserDefaults.standard.set(0, forKey: "voice.tvFocusSuppressed")
            UserDefaults.standard.set(0, forKey: "voice.tvFocusAllowed")

            coverVisibleViews()
            scheduleSweep(generation: sweepGeneration)
        }
    }

    /// SwiftUI can create new focusable view subclasses as verses change.
    /// Keep covering the live hierarchy throughout narration, not just once
    /// at startup and once 600 ms later.
    private static var sweepGeneration = 0

    private static func scheduleSweep(generation: Int) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
            guard silenced, generation == sweepGeneration else { return }
            coverVisibleViews()
            scheduleSweep(generation: generation)
        }
    }

    private static let selector = NSSelectorFromString("soundIdentifierForFocusUpdateInContext:")
    private typealias SoundAnswer =
        @convention(c) (AnyObject, Selector, UIFocusUpdateContext) -> UIFocusSoundIdentifier?

    /// The answer each covered class gave before it was covered.
    private static var originals: [ObjectIdentifier: IMP] = [:]
    /// Guards against a class's own answer calling up to a covered class and
    /// coming straight back here.
    private static var resolving = false

    private static let replacementIMP: IMP = unsafeBitCast(answer, to: IMP.self)

    private static let answer: SoundAnswer = { object, sel, context in
        if TVFocusSound.silenced {
            TVFocusSound.suppressedFocusUpdates += 1
            UserDefaults.standard.set(TVFocusSound.suppressedFocusUpdates, forKey: "voice.tvFocusSuppressed")
            return UIFocusSoundIdentifier.none
        }
        TVFocusSound.unsuppressedFocusUpdates += 1
        UserDefaults.standard.set(TVFocusSound.unsuppressedFocusUpdates, forKey: "voice.tvFocusAllowed")
        guard !TVFocusSound.resolving, let original = TVFocusSound.original(for: object) else {
            return nil
        }
        TVFocusSound.resolving = true
        defer { TVFocusSound.resolving = false }
        let inherited = unsafeBitCast(original, to: SoundAnswer.self)
        return inherited(object, sel, context)
    }

    private static func original(for object: AnyObject) -> IMP? {
        var cls: AnyClass? = object_getClass(object)
        while let current = cls {
            if let found = originals[ObjectIdentifier(current)] { return found }
            cls = class_getSuperclass(current)
        }
        return nil
    }

    /// Covers one class's answer, keeping the one it gave before. A class that
    /// only inherits the answer is silenced through the class that declares it,
    /// so nothing has to be covered twice.
    private static func cover(_ cls: AnyClass?) {
        guard let cls else { return }

        // UIFocusEnvironment declares this as an optional Objective-C method.
        // UIView/UIViewController do not necessarily have an implementation
        // for the runtime to replace. Install our fallback directly on those
        // base classes so every descendant inherits a real sound decision.
        guard let method = class_getInstanceMethod(cls, selector) else {
            _ = class_addMethod(cls, selector, replacementIMP, "@@:@")
            return
        }

        let implementation = method_getImplementation(method)
        // Already ours: this class inherits the installed fallback, or was
        // covered on an earlier pass. Do not replace it or lose its original.
        guard implementation != replacementIMP else { return }

        // If this class merely inherits the implementation, replace the
        // declaring class once. This preserves the original implementation
        // for subclasses that provide their own focus sound.
        var declaring = cls
        while let parent = class_getSuperclass(declaring),
              let inherited = class_getInstanceMethod(parent, selector),
              method_getImplementation(inherited) == implementation {
            declaring = parent
        }

        let key = ObjectIdentifier(declaring)
        guard originals[key] == nil else { return }
        originals[key] = implementation
        _ = class_replaceMethod(declaring, selector, replacementIMP, "@@:@")
    }

    static func installIfNeeded() {
        cover(UIView.self)
        cover(UIViewController.self)
        coverVisibleViews()
    }

    /// Covers every class in the live view hierarchy that answers for itself.
    static func coverVisibleViews() {
        guard Thread.isMainThread else {
            DispatchQueue.main.async { coverVisibleViews() }
            return
        }
        for window in windows {
            coverTree(window)
        }
    }

    private static func coverTree(_ view: UIView) {
        cover(type(of: view))
        for subview in view.subviews {
            coverTree(subview)
        }
    }

    private static var windows: [UIWindow] {
        UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
    }
}