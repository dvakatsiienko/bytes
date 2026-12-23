import Foundation

// a voice pushed far past the top, as heard: a flat cut fails the tone, a missing limiter the peak, one
// that lets go too slowly the line after a shout
@main
enum LimiterTest {
    static func main() async throws {
        // the hardest a voice is ever pushed
        let push = gain(ofPush: 24)
        let shout = noise(seconds: 0.5), pause = Data(count: 4800), line = tone(0.01, seconds: 0.3)
        var problems: [String] = []

        // a peak barely over the top is let up the furthest
        let spikes = (0..<20).reduce(Data()) { sound, _ in sound + tone(0.05, seconds: 0.05) + tone(0.9, seconds: 0.002) }
        let peak = 20 * log10(try (rendered(spikes, gain: gain(ofPush: 1)) + rendered(shout, gain: push)).map(abs).max() ?? 0)
        if peak > -1 { problems.append("a peak at \(peak) dB, over −1") }

        let from = shout.count + pause.count
        let heard = { (before: Data) in try rendered(before + pause + line, gain: push)[from..<from + line.count].reduce(0) { $0 + Double($1 * $1) } }
        let drop = 10 * log10(try heard(shout) / heard(Data(count: shout.count)))
        if abs(drop) > 1 { problems.append("a line after a shout is \(drop) dB off") }

        let steady = try rendered(tone(0.9, seconds: 3), gain: push)[48000..<96000].map(Double.init)
        let added = (2...40).map { pow(strength(of: 200 * Double($0), in: steady), 2) }.reduce(0, +).squareRoot() / strength(of: 200, in: steady)
        if added > 0.01 { problems.append("a steady tone gets \(added * 100) % harmonics") }

        // a voice measures itself through all of it, and comes out as loud as the rest; turned down, still as loud as they
        for level in [0.03, 0.3] {
            let voice = (0..<60).reduce(Data()) { sound, _ in sound + tone(level, seconds: 0.2) + tone(level * 3, seconds: 0.01) + Data(count: 4800) }
            let own = gain(ofPush: await findPush(for: voice) ?? 0)
            for (volume, want) in [(1.0, -16.0), (0.5, -22.0)] {
                let heard = loudness(of: try rendered(voice, gain: own, volume: volume)) ?? 0
                if abs(heard - want) > 0.5 { problems.append("a voice at \(level) and volume \(volume) is heard at \(heard) LUFS, not \(want)") }
            }
        }

        print(problems.isEmpty ? "limiter: a loud voice stays under −1 dB and round, and every voice is as loud at any volume" : "limiter: " + problems.joined(separator: "; "))
        exit(problems.isEmpty ? 0 : 1)
    }

    private static func tone(_ level: Double, seconds: Double) -> Data {
        (0..<Int(seconds * 24000)).reduce(into: Data()) { sound, at in
            withUnsafeBytes(of: Int16(level * sin(2 * .pi * 200 * Double(at) / 24000) * 32767).littleEndian) { sound.append(contentsOf: $0) }
        }
    }

    // full scale at every pitch at once, the same each run: the hardest a sound can be on the limiter
    private static func noise(seconds: Double) -> Data {
        var seed: UInt32 = 1
        return (0..<Int(seconds * 24000)).reduce(into: Data()) { sound, _ in
            seed = seed &* 1_664_525 &+ 1_013_904_223
            withUnsafeBytes(of: Int16(truncatingIfNeeded: Int32(bitPattern: seed) >> 16).littleEndian) { sound.append(contentsOf: $0) }
        }
    }

    private static func strength(of pitch: Double, in sound: [Double]) -> Double {
        let (a, b) = sound.enumerated().reduce((0.0, 0.0)) { sum, sample in
            let turn = 2 * .pi * pitch * Double(sample.offset) / 48000
            return (sum.0 + sample.element * cos(turn), sum.1 + sample.element * sin(turn))
        }
        return (a * a + b * b).squareRoot()
    }
}
