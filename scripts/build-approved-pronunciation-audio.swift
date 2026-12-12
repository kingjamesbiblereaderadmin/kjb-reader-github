#!/usr/bin/env swift
// First automated pack build: render the approved IPA register on a macOS runner.
import AVFoundation
import Foundation

struct Entry: Decodable {
    let ipa: String
    let review: String
    let recorded_audio: String?
}
struct Register: Decodable { let entries: [String: Entry] }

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
let registerURL = root.appendingPathComponent("reports/pronunciation-audit/listener-approvals.json")
let output = root.appendingPathComponent("approved-pronunciation-audio")
try? FileManager.default.removeItem(at: output)
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)

guard let voice = AVSpeechSynthesisVoice(language: "en-GB") else {
    fail("No UK English macOS voice is available.")
}
let register = try JSONDecoder().decode(Register.self, from: Data(contentsOf: registerURL))
let approved = register.entries
    .filter { $0.value.review == "approved" && !$0.value.ipa.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    .sorted { $0.key.localizedStandardCompare($1.key) == .orderedAscending }
guard !approved.isEmpty else { fail("No approved IPA entries were found.") }

print("Voice: \(voice.name) [\(voice.language)]")
print("Approved IPA entries: \(approved.count)")
var manifest = "index,name,ipa,review_status,previous_recording_status,voice,locale,file\n"
var failures: [String] = []

for (index, pair) in approved.enumerated() {
    let (name, entry) = pair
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
        String(index + 1), csv(name), csv(entry.ipa), csv(entry.review),
        csv(entry.recorded_audio ?? "not recorded"), csv(voice.name),
        csv(voice.language), csv(filename)
    ].joined(separator: ",") + "\n"
    if (index + 1) % 10 == 0 || index + 1 == approved.count {
        print("Rendered \(index + 1)/\(approved.count)")
    }
}

try manifest.write(to: output.appendingPathComponent("manifest.csv"), atomically: true, encoding: .utf8)
let order = approved.enumerated().map {
    String(format: "%03d  %@  [%@]", $0.offset + 1, $0.element.key, $0.element.value.ipa)
}.joined(separator: "\n")
try order.write(to: output.appendingPathComponent("PLAY-ORDER.txt"), atomically: true, encoding: .utf8)

let readme = """
KJB READER — APPROVED PRONUNCIATION TEST PACK

Fresh macOS system-voice renders of the IPA entries marked approved in the
listener approval register at build time.

Voice: \(voice.name)
Locale: \(voice.language)
IPA input: Apple's AVSpeechSynthesisIPANotationAttribute
Successful clips: \(approved.count - failures.count)
Failures: \(failures.count)

These are macOS test renders, NOT the Azure en-GB-RyanNeural production clips.
They let you hear how a UK English Mac voice interprets the exact IPA stored
in the approval register. The register's recorded_audio status is preserved
in manifest.csv and remains unverified; this pack does not change it.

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
