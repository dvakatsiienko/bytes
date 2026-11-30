// exit 1's timing half: the pill's word against the word's start found in the sound itself, over kokoro's 20 probe
// sentences as one read of 20 chunks, through the real play clock and the pill's 50 ms look, with a 2 s pause and 1.5×
// from 20 s. the starts come from `lit-timing/render.sh` and `lit-timing/measure.py --swift` (30 Nov, mlx-audio 0.6.8):
// only words with a silence before them, where a start can be found
import Foundation

enum LitTimingTest {
    // each sentence's sound in seconds, and its measured words: (mark, start found in the sound), from the sentence's start
    static let sentences: [(seconds: Double, words: [(mark: Double, start: Double)])] = [
        (2.85, [(0.25, 0.31), (0.325, 0.31), (1.325, 1.39), (1.4375, 1.39), (1.525, 1.39)]),
        (4.525, [(0.375, 0.43), (1.125, 1.215), (1.85, 1.945), (2.0125, 1.945), (2.3375, 2.625), (2.4375, 2.625), (3.2, 3.335), (3.4875, 3.535)]),
        (3.7, [(0.3, 0.295), (0.425, 0.295), (1.8, 1.885), (1.9375, 1.885), (2.025, 1.885)]),
        (5.075, [(0.35, 0.42), (0.65, 0.72), (0.75, 0.72), (1.95, 2.035), (2.3125, 2.49), (3.125, 3.21), (3.275, 3.21)]),
        (3.55, [(0.275, 0.335), (0.375, 0.335), (0.775, 0.87), (1.6375, 1.715), (1.775, 1.715)]),
        (3.425, [(0.375, 0.435), (0.575, 0.435), (1.475, 1.58), (2.3625, 2.51)]),
        (3.675, [(0.25, 0.31), (0.325, 0.31), (1.8, 1.86), (1.9125, 1.86), (2.0, 1.86)]),
        (4.475, [(0.375, 0.42), (0.45, 0.42), (2.625, 2.715), (2.775, 2.715)]),
        (3.55, [(0.275, 0.315), (0.6375, 0.875), (0.7625, 0.875), (1.65, 1.74)]),
        (3.85, [(0.35, 0.405), (1.0125, 1.09), (2.1, 2.04), (2.3875, 2.645), (2.55, 2.645)]),
        (4.15, [(0.3, 0.325), (0.575, 0.63), (0.7, 0.63), (1.675, 1.76), (1.85, 1.76), (2.325, 2.615), (2.4375, 2.615), (2.5625, 2.615), (2.65, 2.615)]),
        (4.8, [(0.35, 0.41), (0.425, 0.41), (0.6875, 0.78), (1.75, 1.84), (3.3, 3.395), (3.4625, 3.395)]),
        (4.15, [(0.25, 0.295), (0.575, 0.65), (1.8, 1.87), (1.925, 1.87), (2.425, 2.495), (2.5875, 2.495), (2.7125, 2.84), (2.95, 2.84)]),
        (4.775, [(0.35, 0.42), (0.525, 0.42), (1.85, 1.925), (1.95, 1.925), (2.225, 2.345), (2.5, 2.58), (2.8125, 2.87), (3.175, 3.345), (3.3, 3.345), (3.3875, 3.345), (3.475, 3.345), (3.775, 3.86)]),
        (4.175, [(0.25, 0.305), (0.8875, 0.905), (0.95, 0.905), (1.2, 1.06), (1.775, 1.855), (2.25, 2.36), (2.675, 2.725), (2.8, 2.725)]),
        (4.05, [(0.375, 0.435), (0.45, 0.435), (1.1, 1.27), (1.2625, 1.27), (1.625, 1.745), (2.6125, 2.78), (2.95, 3.08)]),
        (4.8, [(0.325, 0.335), (0.7, 0.585), (1.3125, 1.37), (2.425, 2.49), (2.5375, 2.49), (2.625, 2.49), (3.175, 3.185)]),
        (4.05, [(0.4, 0.43), (2.15, 2.245), (2.2875, 2.245), (2.375, 2.245), (2.75, 2.99), (2.9375, 2.99)]),
        (4.15, [(0.25, 0.31), (0.325, 0.31), (0.65, 0.74), (2.1, 2.185), (2.25, 2.185), (2.6125, 2.69)]),
        (4.575, [(0.35, 0.425), (0.4625, 0.425), (1.5, 1.58), (1.6, 1.58), (2.5375, 2.645)]),
    ]

    static func failures() -> Int {
        let zero = SuspendingClock.now
        let at = { (seconds: Double) in zero + .milliseconds(Int((seconds * 1000).rounded())) }
        let pause = 7.3...9.3, faster = 20.0
        // the clock as the player drives it, at a moment of the read
        let position = { (wall: Double) -> Double in
            var clock = PlayClock()
            clock.runs(at: at(0))
            if wall > pause.lowerBound { clock.holds(at: at(pause.lowerBound)) }
            if wall > pause.upperBound { clock.runs(at: at(pause.upperBound)) }
            if wall > faster { clock.setSpeed(1.5, at: at(faster)) }
            return clock.reading(at: at(wall)).position
        }
        var state = PillState()
        var marks: [Double] = [], starts: [Double] = []
        var offset = 0.0
        for (n, sentence) in sentences.enumerated() {
            state.queue("s\(n)", from: offset)
            for word in sentence.words {
                state.light(.init(text: "\(marks.count)", offset: 0, isHeld: false), at: offset + word.mark)
                marks.append(offset + word.mark)
                starts.append(offset + word.start)
            }
            offset += sentence.seconds
        }
        // the pill looks every 50 ms; a word passed between two looks is lit at the later one
        var litAt = [Double](repeating: .infinity, count: marks.count), next = 0
        var duringPause: Set<String> = []
        var wall = 0.017
        while next < marks.count, wall < 200 {
            state.advance(to: position(wall))
            if let shown = state.sentence?.word.flatMap({ Int($0.text) }), shown >= next {
                for index in next...shown { litAt[index] = wall }
                next = shown + 1
            }
            if pause.contains(wall) { duringPause.insert(state.sentence?.word?.text ?? "-") }
            wall += 0.05
        }
        // when each start is heard: the first millisecond the clock reaches it
        var heardAt: [Double] = []
        var ms = 0.0
        for start in starts {
            while position(ms) < start { ms += 0.001 }
            heardAt.append(ms)
        }
        let gaps = zip(litAt, heardAt).map { abs($0 - $1) * 1000 }.sorted()
        let median = gaps[gaps.count / 2], within = gaps.filter { $0 <= 150 }.count
        print("lit word against its start in the sound: \(gaps.count) words, median \(Int(median)) ms, \(within * 100 / gaps.count) % within 150 ms")
        return check("the lit word in time", [
            ("every measured word is lit", "\(litAt.filter(\.isFinite).count)", "\(marks.count)"),
            ("the median within 150 ms of the start in the sound", median <= 150 ? "within" : "\(Int(median)) ms", "within"),
            ("a pause lights nothing new", "\(duringPause.count)", "1"),
        ])
    }
}
