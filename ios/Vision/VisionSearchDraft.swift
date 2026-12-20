import Combine
import Foundation

/// Only the field and keyboard observe this draft. Submitting a search is a
/// separate action, so a key press does not publish result-list changes.
final class VisionSearchDraft: ObservableObject {
    @Published var query = ""

    var submittedQuery: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }
    var canSubmit: Bool { !submittedQuery.isEmpty }

    func append(_ key: String) { query.append(contentsOf: key) }
    func deleteLast() { if !query.isEmpty { query.removeLast() } }
    func clear() { query = "" }
}
