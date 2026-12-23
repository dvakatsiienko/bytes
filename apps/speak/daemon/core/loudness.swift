// how loud a sound is to the ear, in LUFS (ITU-R BS.1770-5): one number for a stretch of speech, its quiet left out
import Foundation

// 48 kHz mono; nil for one with no speech in it
func loudness(of sound: [Float]) -> Double? {
    let block = 19200, step = 4800
    guard sound.count >= block else { return nil }
    // each 100 ms, then each 400 ms block of four
    let weighted = kWeighted(sound)
    let steps = (0..<sound.count / step).map { index in
        weighted[index * step..<(index + 1) * step].reduce(0) { $0 + $1 * $1 } / Double(step)
    }
    let blocks = (0...steps.count - 4).map { steps[$0..<$0 + 4].reduce(0, +) / 4 }
    let level = { (power: Double) in -0.691 + 10 * log10(max(power, 1e-12)) }
    let heard = blocks.filter { level($0) > -70 }
    guard !heard.isEmpty else { return nil }
    let gate = level(heard.reduce(0, +) / Double(heard.count)) - 10
    let speech = heard.filter { level($0) > gate }
    return level(speech.reduce(0, +) / Double(speech.count))
}

// the ear's own curve: a lift over 1.5 kHz, a cut under 40 Hz; the standard's numbers for 48 kHz
private func kWeighted(_ sound: [Float]) -> [Double] {
    let shelf = filtered(sound.map(Double.init), b: [1.53512485958697, -2.69169618940638, 1.19839281085285], a: [-1.69065929318241, 0.73248077421585])
    return filtered(shelf, b: [1, -2, 1], a: [-1.99004745483398, 0.99007225036621])
}

private func filtered(_ sound: [Double], b: [Double], a: [Double]) -> [Double] {
    var (x1, x2, y1, y2) = (0.0, 0.0, 0.0, 0.0)
    let (b0, b1, b2, a1, a2) = (b[0], b[1], b[2], a[0], a[1])
    return sound.map { x in
        let y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        (x2, x1, y2, y1) = (x1, x, y1, y)
        return y
    }
}

// a podcast's level, the one every voice is brought to; louder than kokoro was at his gain of 2.6 (−17.5)
private let speechLoudness = -16.0

// the push, in dB, that brings a voice's speech to that level as heard. what the limiter presses down makes it less loud,
// so the push is found through it, never from the voice alone
func push(for speech: Data, heard: (_ push: Double) throws -> [Float]) rethrows -> Double? {
    var push = 0.0
    for _ in 0..<30 {
        guard let level = loudness(of: try heard(push)) else { return nil }
        let miss = speechLoudness - level
        push = min(24, push + miss)
        if abs(miss) < 0.02 { break }
    }
    return (push * 10).rounded() / 10
}

func gain(ofPush push: Double) -> Double { pow(10, push / 20) }
