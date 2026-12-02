import Foundation

// the level history (newest first, mirrored out from the centre) and the bars as drawn. readings play out ~100 times
// a second, 10 ms apart; every display frame each bar glides a share of the way to its reading (pill glide), so the
// meter flows instead of stepping (dima: «smooth, like requestAnimationFrame»)
@MainActor
final class Meter {
    // the bars from the centre out, the centre's own counted: 13 draw 25 bars, the sealed pill boards' count
    static let reach = 13
    private var history = [Float](repeating: 0, count: reach)
    private var shown = [Float](repeating: 0, count: reach * 2 - 1)
    // centre-heavy envelope: the edges reach ~40 % of the centre, so the meter reads as a curve, never a full block
    private let envelope: [Float] = (0..<(reach * 2 - 1)).map { index in
        let distance = Float(abs(index - (reach - 1))) / Float(reach - 1)
        return 0.4 + 0.6 * pow(cos(distance * .pi / 2), 2)
    }
    private var lastFrame: Date?
    // the pill's glide and flow in ms, read on every frame and reading
    private let tuning: @MainActor () -> (glide: Double, flow: Double)

    init(tuning: @escaping @MainActor () -> (glide: Double, flow: Double)) { self.tuning = tuning }

    // readings waiting for their moment: a 100 ms buffer's ten windows, each due 10 ms after the last
    private var pending: [(due: Date, level: Float)] = []

    // a reading still undrawn a second past its moment is dropped: with the timeline paused and the tap still feeding,
    // five idle hours piled up ~1.8 M readings, and the next frame spent 6.5 min of main draining them
    func enqueue(_ levels: [Float], spacing: TimeInterval, at now: Date = Date()) {
        pending.removeFirst(pending.prefix { $0.due < now.addingTimeInterval(-1) }.count)
        let start = max(now, pending.last.map { $0.due.addingTimeInterval(spacing) } ?? .distantPast)
        pending += levels.enumerated().map { (start.addingTimeInterval(Double($0.offset) * spacing), $0.element) }
    }

    // readings arrive every 10 ms; the wave moves one bar outward per meterFlowMs, carrying the loudest reading of
    // that span, so the travel speed is a setting and not the audio's buffer rate
    private var stepPeak: Float = 0
    private var stepReadings = 0

    func push(_ level: Float) {
        stepPeak = max(stepPeak, level)
        stepReadings += 1
        guard stepReadings >= max(1, Int((tuning().flow / 10).rounded())) else { return }
        // a short decay, so a pause between words does not snap the centre bar to a dot
        history.removeLast()
        history.insert(max(stepPeak, (history.first ?? 0) * 0.72), at: 0)
        stepPeak = 0
        stepReadings = 0
    }

    func reset() {
        pending = []
        stepPeak = 0
        stepReadings = 0
        history = history.map { _ in 0 }
        shown = shown.map { _ in 0 }
        lastFrame = nil
    }

    func show(_ levels: [Float]) {
        history = levels
        shown = history.reversed() + history.dropFirst()
    }

    // one display frame: a frame-rate-independent ease; config's meterGlideMs is the time to cover most of the gap
    func frame(at date: Date) -> [Float] {
        let dt = lastFrame.map { min(0.1, date.timeIntervalSince($0)) } ?? 1.0 / 60
        lastFrame = date
        let due = pending.prefix { $0.due <= date }
        due.forEach { push($0.level) }
        pending.removeFirst(due.count)
        let ease = Float(1 - exp(-dt / max(0.0001, tuning().glide / 1000)))
        let raw = history.reversed() + history.dropFirst()
        // a light blur across neighbours, so the wave reads as one flowing shape, not 25 independent bars
        let target = raw.indices.map { index in
            let left = raw[max(0, index - 1)], right = raw[min(raw.count - 1, index + 1)]
            return (left + 2 * raw[index] + right) / 4 * envelope[index]
        }
        for index in shown.indices { shown[index] += (target[index] - shown[index]) * ease }
        return shown
    }
}

// a talking voice without the voice: ~4 syllables a second inside ~1.6 s phrases, a short breath between them
func speechLevel(at t: Double) -> Double {
    let phrase = t.truncatingRemainder(dividingBy: 1.6)
    guard phrase < 1.3 else { return 0.02 }
    let syllable = abs(sin(t * .pi * 4.2))
    let texture = 0.5 + 0.5 * sin(t * 37) * sin(t * 13)
    return min(0.95, 0.25 + 0.45 * syllable + 0.15 * texture)
}

// how every wave is drawn, the pill's and the page's previews alike; thin is the 64 hairlines of FRM-290:W15
// (dima, 30 Nov 16:58: «thinner bars», his pick of the ruler-like comb)
enum Waveform: String, CaseIterable {
    case bars, thin, wide, dots, curve, blocks
}

// one mark of a drawn wave, in points inside its slot, with the level it shows: a level at rest draws dim
struct WaveMark: Equatable {
    enum Shape: Equatable {
        case rect(x: Double, y: Double, width: Double, height: Double)
        case dot(x: Double, y: Double, radius: Double)
        // one line through every point
        case line([Double])
    }

    let shape: Shape
    let level: Float
}

// the meter's 25 bars as each style draws them: a pure function the pill's canvas paints as it comes
enum WaveBars {
    static let count = 64
    static let width = 1.0

    // `bars` blended to `count` evenly spread levels, the first and last the meter's edge bars
    static func levels(_ bars: [Float], count: Int = count) -> [Float] {
        guard bars.count > 1 else { return [Float](repeating: bars.first ?? 0, count: count) }
        return (0..<count).map { index in
            let at = Double(index) / Double(count - 1) * Double(bars.count - 1)
            let low = Int(at), high = min(low + 1, bars.count - 1), share = Float(at - Double(low))
            return bars[low] * (1 - share) + bars[high] * share
        }
    }

    // the space between two hairlines when they fill a slot `slot` points wide, bar and gap alike
    static func gap(in slot: Double) -> Double { slot / Double(count) - width }

    static func marks(_ style: Waveform, _ bars: [Float], width slot: Double, height: Double) -> [WaveMark] {
        switch style {
        case .thin: return columns(levels(bars), barWidth: width, slot: slot, height: height)
        case .bars: return columns(levels(bars, count: 25), barWidth: 3, slot: slot, height: height)
        case .wide: return columns(levels(bars, count: 13), barWidth: 6, slot: slot, height: height)
        case .blocks:
            // heights in fifths of the slot, one fifth the least: a level reads as a stack of blocks
            let step = height / 5
            return columns(levels(bars, count: 25), barWidth: 4, slot: slot, height: height) { max(step, ($0 / step).rounded(.up) * step) }
        case .dots:
            // a column of 2 pt dots 4 pt apart, out from the centre as far as the level reaches
            let drawn = levels(bars, count: 25), pitch = slot / Double(drawn.count)
            return drawn.enumerated().flatMap { index, level in
                let x = pitch * (Double(index) + 0.5), reach = Int(Double(level) * height / 2 / 4)
                return (-reach...reach).map { WaveMark(shape: .dot(x: x, y: height / 2 + Double($0) * 4, radius: 1), level: level) }
            }
        case .curve:
            // a line swinging above and below the centre, as far as the level at each point
            let drawn = levels(bars)
            let ys = drawn.enumerated().map { index, level in height / 2 - Double(level) * height / 2 * sin(Double(index) * .pi / 4) }
            return [WaveMark(shape: .line(ys), level: drawn.max() ?? 0)]
        }
    }

    // bars spread across the slot, each centred on its height
    private static func columns(_ drawn: [Float], barWidth: Double, slot: Double, height: Double, shaped: (Double) -> Double = { $0 }) -> [WaveMark] {
        let gap = slot / Double(drawn.count) - barWidth
        return drawn.enumerated().map { index, level in
            let tall = min(height, shaped(max(2, Double(level) * height)))
            let x = gap / 2 + Double(index) * (barWidth + gap)
            return WaveMark(shape: .rect(x: x, y: (height - tall) / 2, width: barWidth, height: tall), level: level)
        }
    }
}
