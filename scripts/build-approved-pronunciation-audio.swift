#!/usr/bin/env swift
// Render the active, pinned listener-approved IPA rules on a macOS runner.
import AVFoundation
import CryptoKit
import Foundation

struct Rule: Decodable {
    let word: String
    let ipa: String
    let before: String
    let after: String
}
struct CanonicalBundle: Decodable {
    let revision: String
    let approvedRules: [Rule]
}
struct Baseline: Decodable {
    let revision: String
    let bundleSha256: String
}

func fail(_ message: String) -> Never {
    fputs("ERROR: \(message)\n", stderr)
    exit(1)
}
func csv(_ value: String) -> String {
    "\"" + value.replacingOccurrences(of: "\"", with: "\"\"") + "\""
}
func safeName(_ value: String) -> String {
    let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_"))
    return value.lowercased().unicodeScalars.map { allowed.contains($0) ? String($0) : "-" }.joined()
}

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let bundleURL = root.appendingPathComponent("ios/Watch/KJBWatch/bible/pronunciation.json")
let otherBundleURL = root.appendingPathComponent("ios/App/App/bible/pronunciation.json")
let baselineURL = root.appendingPathComponent("reports/pronunciation-audit/canonical-pronunciation-baseline.json")
let bundleData = try Data(contentsOf: bundleURL)
let otherBundleData = try Data(contentsOf: otherBundleURL)
let baseline = try JSONDecoder().decode(Baseline.self, from: Data(contentsOf: baselineURL))
let hash = SHA256.hash(data: bundleData).map { String(format: "%02x", $0) }.joined()
guard bundleData == otherBundleData, hash == baseline.bundleSha256 else {
    fail("Native pronunciation bundles do not match the pinned canonical source.")
}
let bundle = try JSONDecoder().decode(CanonicalBundle.self, from: bundleData)
guard bundle.revision == baseline.revision else { fail("Canonical revision mismatch.") }
let approved = bundle.approvedRules
guard !approved.isEmpty, approved.allSatisfy({
    !$0.word.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty &&
    !$0.ipa.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
}) else { fail("Canonical bundle has missing or empty approved IPA rules.") }
let output = root.appendingPathComponent("approved-pronunciation-audio")
try? FileManager.default.removeItem(at: output)
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)

guard let voice = AVSpeechSynthesisVoice(language: "en-GB") else {
    fail("No UK English macOS voice is available.")
}
// Do not import the broad legacy IPA dictionary or archived/retired entries.
// Keep ordered contextual rules separately, even when their words repeat.

print("Voice: \(voice.name) [\(voice.language)]")
print("Canonical revision: \(bundle.revision)")
print("Approved IPA rules: \(approved.count)")
var manifest = "index,name,ipa,before_regex,after_regex,review_status,canonical_revision,voice,locale,file\n"
var failures: [String] = []

for (index, entry) in approved.enumerated() {
    let name = entry.word
    let attributed = NSMutableAttributedString(string: name)
    attributed.addAttribute(
        NSAttributedString.Key(AVSpeechSynthesisIPANotationAttribute),
        value: entry.ipa,
        range: NSRange(location: 0, length: (name as NSString).length)
    )
    let utterance = AVSpeechUtterance(attributedString: attributed)
    utterance.voice = voice
    utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.82

    let filename = String(format: "%03d-%@.caf", index + 1, safeName(name))
    let destination = output.appendingPathComponent(filename)
    let synthesizer = AVSpeechSynthesizer()
    let done = DispatchSemaphore(value: 0)
    let lock = NSLock()
    var audioFile: AVAudioFile?
    var errorText: String?
    var signalled = false

    synthesizer.write(utterance) { buffer in
        guard let pcm = buffer as? AVAudioPCMBuffer else { return }
        lock.lock()
        defer { lock.unlock() }
        if pcm.frameLength == 0 {
            if !signalled { signalled = true; done.signal() }
            return
        }
        do {
            if audioFile == nil {
                audioFile = try AVAudioFile(forWriting: destination, settings: pcm.format.settings)
            }
            try audioFile?.write(from: pcm)
        } catch {
            errorText = error.localizedDescription
            if !signalled { signalled = true; done.signal() }
        }
    }

    if done.wait(timeout: .now() + 45) == .timedOut {
        failures.append("\(name): timed out")
        synthesizer.stopSpeaking(at: .immediate)
        continue
    }
    audioFile = nil
    if let errorText {
        failures.append("\(name): \(errorText)")
        continue
    }
    guard FileManager.default.fileExists(atPath: destination.path) else {
        failures.append("\(name): no audio file written")
        continue
    }
    manifest += [
        String(index + 1), csv(name), csv(entry.ipa), csv(entry.before),
        csv(entry.after), csv("approved"), csv(bundle.revision), csv(voice.name),
        csv(voice.language), csv(filename)
    ].joined(separator: ",") + "\n"
    if (index + 1) % 10 == 0 || index + 1 == approved.count {
        print("Rendered \(index + 1)/\(approved.count)")
    }
}

try manifest.write(to: output.appendingPathComponent("manifest.csv"), atomically: true, encoding: .utf8)
let order = approved.enumerated().map {
    String(format: "%03d  %@  [%@]", $0.offset + 1, $0.element.word, $0.element.ipa)
}.joined(separator: "\n")
try order.write(to: output.appendingPathComponent("PLAY-ORDER.txt"), atomically: true, encoding: .utf8)

let readme = """
KJB READER — APPROVED PRONUNCIATION TEST PACK

Fresh macOS system-voice renders of the explicit active approved IPA rules
in the pinned shared/native pronunciation bundle.

Canonical revision: \(bundle.revision)
Source hash: \(hash)

Voice: \(voice.name)
Locale: \(voice.language)
IPA input: Apple's AVSpeechSynthesisIPANotationAttribute
Successful clips: \(approved.count - failures.count)
Failures: \(failures.count)

These are macOS test renders, NOT the Azure en-GB-RyanNeural production clips.
They let you hear how a UK English Mac voice interprets the exact approved IPA.
Contextual rules have separate samples and their before/after conditions are
recorded in manifest.csv. Samples speak the individual word, not the whole
verse; they do not establish correct contextual playback or listener approval.
Original-spelling decisions are not IPA samples and remain unchanged.
The historical registers and production recordings remain untouched.

Open the CAF files in QuickTime Player. PLAY-ORDER.txt gives the sequence.
manifest.csv pairs each recording with its exact IPA.

To regenerate on a Mac from the repository root:
swift scripts/build-approved-pronunciation-audio.swift

Apple API:
https://developer.apple.com/documentation/avfaudio/avspeechsynthesisipanotationattribute
"""
try readme.write(to: output.appendingPathComponent("README.txt"), atomically: true, encoding: .utf8)
if !failures.isEmpty {
    try failures.joined(separator: "\n").write(to: output.appendingPathComponent("FAILURES.txt"), atomically: true, encoding: .utf8)
    fputs("\(failures.count) clips failed; see FAILURES.txt\n", stderr)
}
print("Done: \(approved.count - failures.count)/\(approved.count) audio files.")
if failures.count == approved.count { exit(1) }
