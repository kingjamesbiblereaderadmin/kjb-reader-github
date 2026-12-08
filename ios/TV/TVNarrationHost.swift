import SwiftUI
import UIKit

/// Speech-follow updates can move tvOS focus when a verse row changes from
/// ordinary text to its speaking layout. Those system clicks are not speech
/// audio, so warming or restarting AVSpeechSynthesizer cannot silence them.
struct TVNarrationHost<Content: View>: UIViewControllerRepresentable {
    let speech: SpeechController
    private let content: Content

    init(speech: SpeechController, @ViewBuilder content: () -> Content) {
        self.speech = speech
        self.content = content()
    }

    func makeUIViewController(context: Context) -> TVNarrationController<Content> {
        let controller = TVNarrationController(rootView: content)
        controller.speech = speech
        return controller
    }

    func updateUIViewController(_ controller: TVNarrationController<Content>, context: Context) {
        controller.speech = speech
        controller.rootView = content
    }
}

final class TVNarrationController<Content: View>: UIHostingController<Content> {
    weak var speech: SpeechController?

    override func soundIdentifierForFocusUpdate(in context: UIFocusUpdateContext) -> UIFocusSoundIdentifier? {
        if speech?.active == true {
            // Explicit UIKit value, not Optional.none (which requests fallback).
            return UIFocusSoundIdentifier.none
        }
        return super.soundIdentifierForFocusUpdate(in: context)
    }
}
