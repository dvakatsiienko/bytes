import Foundation

// a voice pushed far past the top, as heard: a flat cut fails the tone, a missing limiter the peak
@main
enum LimiterTest {
    static func main() throws {
        let push = gain(ofPush: 16)
        let shout = tone(0.9, seconds: 0.5)
        var problems: [String] = []

        let spikes = (0..<20).reduce(Data()) { sound, _ in sound + tone(0.05, seconds: 0.05) + tone(0.9, seconds: 0.002) }
        let peak = 20 * log10(try (rendered(spikes, gain: push) + rendered(shout, gain: push)).map(abs).max() ?? 0)
        if peak > -1 { problems.append("a peak at \(peak) dB, over −1") }

        let steady = try rendered(tone(0.9, seconds: 3), gain: push)[48000..<96000].map(Double.init)
        let added = (2...40).map { pow(strength(of: 200 * Double($0), in: steady), 2) }.reduce(0, +).squareRoot() / strength(of: 200, in: steady)
        if added > 0.01 { problems.append("a steady tone gets \(added * 100) % harmonics") }

        print(problems.isEmpty ? "limiter: a loud voice stays under −1 dB, and round" : "limiter: " + problems.joined(separator: "; "))
        exit(problems.isEmpty ? 0 : 1)
    }

    private static func tone(_ level: Double, seconds: Double) -> Data {
        (0..<Int(seconds * 24000)).reduce(into: Data()) { sound, at in
            withUnsafeBytes(of: Int16(level * sin(2 * .pi * 200 * Double(at) / 24000) * 32767).littleEndian) { sound.append(contentsOf: $0) }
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
