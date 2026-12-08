import SwiftUI

/// Owner 2026-12-05: a press probe. The headset build has been reported as
/// looking alive under the eyes but doing nothing when pressed, and guessing at
/// the cause has cost several rounds. This screen answers it in one run: it is
/// one plain button and a number that goes up, with nothing else in the way. It
/// is only built into the probe app (the KJB_PRESS_PROBE compilation condition),
/// so the real app is untouched.
struct PressProbe: View {
    @State private var count = 0
    @State private var last = "nothing pressed yet"

    var body: some View {
        VStack(spacing: 26) {
            Text("Press probe")
                .font(.system(size: 34, weight: .semibold))
            Text("\(count)")
                .font(.system(size: 96, weight: .bold, design: .rounded))
                .monospacedDigit()
                .frame(minWidth: 220)
            Button {
                count += 1
                last = "prominent button pressed"
            } label: {
                Text("Press me")
                    .font(.system(size: 28, weight: .semibold))
                    .frame(width: 260, height: 72)
            }
            .buttonStyle(.borderedProminent)

            Button("Plain button") {
                count += 100
                last = "plain button pressed"
            }
            .font(.system(size: 22))

            Toggle("A toggle", isOn: Binding(get: { count % 2 == 0 },
                                            set: { _ in count += 1; last = "toggle changed" }))
                .frame(width: 260)

            Text(last)
                .font(.system(size: 18))
                .foregroundStyle(.secondary)
        }
        .padding(40)
    }
}
