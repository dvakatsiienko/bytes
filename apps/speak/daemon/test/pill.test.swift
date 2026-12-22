// the pill's fixed states, each by its own mark
import Foundation

enum PillTest {
    static func failures() -> Int {
        let printed = { (fixture: PillFixture) in fixture.model.json }
        // his desk: the MacBook's display left of the main one, the main one's left edge at 0
        let two = [PillDisplay(x: -1512 ... 0, y: 0 ... 982), PillDisplay(x: 0 ... 1728, y: 0 ... 1117)], one = [PillDisplay(x: 0 ... 1728, y: 0 ... 1117)]
        // a laptop under a wider display, the two stacked
        let stacked = [PillDisplay(x: 0 ... 1440, y: 0 ... 900), PillDisplay(x: 0 ... 2560, y: 900 ... 2340)]
        let word = #""word":{"isHeld":false,"offset":4,"text":"kettle"}"#
        let line = #""text":"The kettle clicks off and the room is quiet.""#
        let marks: [(PillFixture, String)] = [
            (.reading, #"{"isPaused":false,"isReading":true,"isStuck":false,"sentence":{\#(line),\#(word)}}"#),
            (.volumeRow, #""openRow":{"control":"volume","value":80}"#),
            (.speedRow, #""openRow":{"control":"speed","value":1.25}"#),
            (.paused, #""isPaused":true,"isReading":true,"isStuck":false,"sentence":{\#(line),"word":{"isHeld":true,"offset":4,"text":"kettle"}}"#),
            (.fellThrough, #""notice":"fish is out of quota. kokoro reads.""#),
            (.cannotRead, #""notice":"kokoro can't read right now. fish reads.""#),
            (.hover, #""hint":{"control":"stop","text":"stop F5"}"#),
            (.longLine, #"mown since the spring.","word":{"isHeld":false,"offset":59,"text":"railway"}"#),
            (.idleStuck, #"{"isPaused":false,"isReading":false,"isStuck":true}"#),
            (.noWordTimings, #""sentence":{\#(line)}"#),
            (.codeBlock, #""notice":"a code block. skipped.""#),
        ]
        let places = PillFixture.allCases.compactMap { fixture -> String? in
            guard let sentence = fixture.model.sentence, let word = sentence.word else { return nil }
            return sentence.text.dropFirst(word.offset).hasPrefix(word.text) ? nil : fixture.rawValue
        }
        return check("pill state", marks.map { fixture, mark in
            (fixture.rawValue, printed(fixture).contains(mark) ? mark : printed(fixture), mark)
        }) + check("pill states", [
            ("the eleven", marks.map(\.0.rawValue).joined(separator: " "), "reading volume-row speed-row paused fell-through cannot-read hover long-line idle-stuck no-word-timings code-block"),
            ("each its own", "\(Set(PillFixture.allCases.map(printed)).count)", "11"),
            ("a row in two alone", PillFixture.allCases.filter { printed($0).contains("openRow") }.map(\.rawValue).joined(separator: " "), "volume-row speed-row"),
            ("a hint in one alone", PillFixture.allCases.filter { printed($0).contains("hint") }.map(\.rawValue).joined(separator: " "), "hover"),
            ("no sentence", PillFixture.allCases.filter { !printed($0).contains("sentence") }.map(\.rawValue).joined(separator: " "), "fell-through cannot-read idle-stuck code-block"),
            ("an unknown one names the eleven", "\(ArgumentsError.unknownPill("nope"))", "unknown pill «nope» — one of: reading, volume-row, speed-row, paused, fell-through, cannot-read, hover, long-line, idle-stuck, no-word-timings, code-block"),
            ("a word lit stands in its sentence", places.joined(separator: " "), ""),
        ]) + check("the sentence row", [
            ("a mark lights its word", "\(PillFixture.reading.model.sentence!.parts)", #"(heard: "The ", lit: "kettle", ahead: " clicks off and the room is quiet.")"#),
            ("no mark lights nothing", "\(PillFixture.noWordTimings.model.sentence!.parts)", #"(heard: "The kettle clicks off and the room is quiet.", lit: "", ahead: "")"#),
            ("a mark off its word lights nothing", "\(PillModel.Sentence(text: "one two", word: .init(text: "two", offset: 0, isHeld: false)).parts.lit)", ""),
        ]) + check("the open row's keys", [
            ("↑ on volume", "\(PillModel.OpenRow.Control.volume.stepped(72, up: true, shift: false, option: false))", "73.0"),
            ("⇧↓ on volume", "\(PillModel.OpenRow.Control.volume.stepped(72, up: false, shift: true, option: false))", "68.0"),
            ("⌥↑ on volume", "\(PillModel.OpenRow.Control.volume.stepped(72, up: true, shift: false, option: true))", "72.1"),
            ("↑ at the top stays", "\(PillModel.OpenRow.Control.volume.stepped(100, up: true, shift: true, option: false))", "100.0"),
            ("↑ on speed", "\(PillModel.OpenRow.Control.speed.stepped(1.15, up: true, shift: false, option: false))", "1.16"),
            ("⇧↓ on speed", "\(PillModel.OpenRow.Control.speed.stepped(1.15, up: false, shift: true, option: false))", "1.11"),
            ("↓ at the bottom stays", "\(PillModel.OpenRow.Control.speed.stepped(0.5, up: false, shift: false, option: false))", "0.5"),
            ("a typed speed with its ×", "\(PillModel.OpenRow.Control.speed.typed("1,3×") ?? -1)", "1.3"),
            ("a typed volume past the top", "\(PillModel.OpenRow.Control.volume.typed("140") ?? -1)", "100.0"),
            ("a word typed", "\(PillModel.OpenRow.Control.volume.typed("loud") ?? -1)", "-1.0"),
            ("«nan» typed", "\(PillModel.OpenRow.Control.speed.typed("nan") ?? -1)", "-1.0"),
        ]) + check("the sentence comes up with its sound", [
            ("before its sound, none", shown(at: -1), "-"),
            ("at its start, before a sound, none", shown(at: 0), "-"),
            ("just past its start, the first", shown(at: 0.01), "One."),
            ("between, still the first", shown(at: 1.9), "One."),
            ("past both starts, the last", shown(at: 5), "Two."),
            ("a notice stands over the sentences queued before it", shown(at: 0.01, notice: true, then: 5), "a code block. skipped."),
            ("a sentence queued after a notice takes its place", shown(at: 0.01, notice: true, queuedAfter: ("Three.", 4), then: 5), "Three."),
            ("a second notice waits for its own sentence", twoNotices(at: 1), "fish is out of quota. kokoro reads."),
            ("and takes the first one's place there", twoNotices(at: 2.1), "a code block. skipped."),
            ("until the sentence after it", twoNotices(at: 4.1), "Three."),
            ("a notice with nothing queued since the last takes its place at once", { var state = PillState(); state.noticed(.fellThrough(from: .fish, to: .kokoro)); state.noticed(.codeBlock); return state.notice!.line }(), "a code block. skipped."),
            ("a read's end clears what is queued", shown(at: 0.01, leave: true), "-"),
            ("a read started over one empties the line and keeps the row open", overRead(then: nil), "- lit: - row: open"),
            ("its own first sentence takes the line", overRead(then: 0.01), "Next. lit: - row: open"),
            ("ten reads in a row never close the row", (0..<10).map { _ in overRead(then: nil) }.allSatisfy { $0.hasSuffix("row: open") } ? "open" : "closed", "open"),
            ("a read's end with nothing shown leaves no row for the next read", { var state = PillState(); state.follow(.reading(1, isPaused: false)); state.follow(.reading(2, isPaused: false)); return state.hasSentenceRow ? "open" : "closed" }(), "closed"),
        ]) + check("the wave's hairlines in the pill's 176.5-point slot", [
            ("the meter's 25 bars draw as 64 hairlines", "\(WaveBars.levels([Float](repeating: 0.5, count: 25)).count)", "64"),
            ("each one point wide", "\(WaveBars.width)", "1.0"),
            ("their gap fills the slot", String(format: "%.2f", WaveBars.gap(in: 176.5)), "1.76"),
            ("the first and last hairline are the meter's edge bars", { let drawn = WaveBars.levels((0..<25).map { Float($0) }); return "\(drawn.first!) \(drawn.last!)" }(), "0.0 24.0"),
            ("thin: 64 hairlines 1 pt wide", drawn(.thin), "64 rects 1.0 wide"),
            ("bars: 25 bars 3 pt wide", drawn(.bars), "25 rects 3.0 wide"),
            ("wide: 13 bars 6 pt wide", drawn(.wide), "13 rects 6.0 wide"),
            ("blocks: 25 bars in fifths of the height", drawn(.blocks), "25 rects 4.0 wide, heights 12.0"),
            ("dots: 25 columns of 2 pt dots", drawn(.dots), "75 dots"),
            ("curve: one line through 64 points", drawn(.curve), "1 line of 64"),
            ("every style fills the slot and no further", "\(Waveform.allCases.filter { !fits($0) }.map(\.rawValue))", "[]"),
            ("a hairline between two bars blends them", WaveBars.levels([0, 1]).dropFirst(32).first.map { "\($0)" } ?? "no hairline 32", String(Float(32) / 63)),
        ]) + check("the pill's place on a display 1000 high, its reading height 64", [
            ("a spot 10 above the bottom edge is lifted until the line fits", "\(pillTop(10, visibleHeight: 1000, readingHeight: 64))", "64.0"),
            ("a spot past the top edge comes back under it", "\(pillTop(1200, visibleHeight: 1000, readingHeight: 64))", "1000.0"),
            ("a spot with room for the line stays where it is", "\(pillTop(500, visibleHeight: 1000, readingHeight: 64))", "500.0"),
        ]) + check("the pill inside the desktop's side edges", [
            ("dropped past the left display's outer left edge, it rests inside it", "\(pillLeft(-1600, width: 328, top: 500, displays: two))", "-1512.0"),
            ("dropped past the right display's outer right edge, it rests inside it", "\(pillLeft(1800, width: 328, top: 500, displays: two))", "1400.0"),
            ("dropped across the shared edge, it rests where dropped", "\(pillLeft(-100, width: 328, top: 500, displays: two))", "-100.0"),
            ("dropped across the shared edge from the other side too", "\(pillLeft(-300, width: 328, top: 500, displays: two))", "-300.0"),
            ("one display: its left edge holds", "\(pillLeft(-40, width: 328, top: 500, displays: one))", "0.0"),
            ("one display: its right edge holds", "\(pillLeft(1500, width: 328, top: 500, displays: one))", "1400.0"),
            ("stacked: a spot on the laptop holds to the laptop's right edge", "\(pillLeft(1400, width: 328, top: 500, displays: stacked))", "1112.0"),
            ("stacked: on the display above, its own wider edge holds", "\(pillLeft(2400, width: 328, top: 1500, displays: stacked))", "2232.0"),
            ("stacked: a row whose top sits on the shared edge is the laptop's", "\(pillLeft(1400, width: 328, top: 900, displays: stacked))", "1112.0"),
            ("a row between displays falls back to them all", "\(pillLeft(3000, width: 328, top: 5000, displays: stacked))", "2232.0"),
            ("one display: a spot inside stays", "\(pillLeft(600, width: 328, top: 500, displays: one))", "600.0"),
        ]) + check("the word lit with its sound", [
            ("a sentence and its first word share a start", lit(at: 0.01), "One"),
            ("the next word once its sound is reached", lit(at: 0.6), "two"),
            ("held still between two marks", lit(at: 1.9), "two"),
            ("the next sentence lights its own word, never the last one's", lit(at: 2.01), "Three"),
            ("a mark that falls on a word lights it whole", "\(PillModel.word(Mark(range: 8..<9, seconds: 0), in: marked).map { "\($0.text)@\($0.offset)" } ?? "-")", "there@5"),
            ("a mark between words lights none", "\(PillModel.word(Mark(range: 5..<6, seconds: 0), in: marked).map(\.text) ?? "-")", "-"),
        ])
    }

    // utf-16 ranges against a character offset: the emoji is two units and one character
    private static let marked = Chunk(lang: .en, text: "🙂 hi there", words: [
        SpokenWord(said: 3..<5, source: 3..<5), SpokenWord(said: 6..<11, source: 6..<11),
    ])

    // a style's marks over a half-loud meter in the pill's 176.5 × 20 slot, by kind and size
    private static func drawn(_ style: Waveform) -> String {
        let marks = WaveBars.marks(style, [Float](repeating: 0.5, count: 25), width: 176.5, height: 20)
        var rects: [Double] = [], heights: Set<Double> = [], dots = 0, lines: [Int] = []
        for mark in marks {
            switch mark.shape {
            case .rect(_, _, let width, let height): rects.append(width); heights.insert(height)
            case .dot: dots += 1
            case .line(let ys): lines.append(ys.count)
            }
        }
        if let line = lines.first { return "\(lines.count) line of \(line)" }
        if dots > 0 { return "\(dots) dots" }
        let sizes = "\(rects.count) rects \(rects.first ?? 0) wide"
        return style == .blocks ? sizes + ", heights " + heights.sorted().map { "\($0)" }.joined(separator: " ") : sizes
    }

    // every mark of a loud meter inside the slot
    private static func fits(_ style: Waveform) -> Bool {
        let (width, height) = (176.5, 20.0)
        return WaveBars.marks(style, [Float](repeating: 1, count: 25), width: width, height: height).allSatisfy { mark in
            switch mark.shape {
            case .rect(let x, let y, let w, let h): x >= 0 && y >= 0 && x + w <= width + 0.001 && y + h <= height + 0.001
            case .dot(let x, let y, let r): x - r >= 0 && y - r >= 0 && x + r <= width && y + r <= height
            case .line(let ys): ys.allSatisfy { (0...height).contains($0) }
            }
        }
    }

    private static func lit(at position: Double) -> String {
        var state = PillState()
        state.queue("One two.", from: 0)
        state.light(.init(text: "One", offset: 0, isHeld: false), at: 0)
        state.light(.init(text: "two", offset: 4, isHeld: false), at: 0.5)
        state.queue("Three.", from: 2)
        state.light(.init(text: "Three", offset: 0, isHeld: false), at: 2)
        state.advance(to: position)
        return state.sentence?.parts.lit ?? "-"
    }

    // a read that plays «One.» with its first word lit; a second read starts over it, then reaches its own first sentence
    private static func overRead(then position: Double?) -> String {
        var state = PillState()
        state.follow(.reading(1, isPaused: false))
        state.queue("One.", from: 0)
        state.light(.init(text: "One", offset: 0, isHeld: false), at: 0)
        state.advance(to: 0.5)
        state.follow(.reading(2, isPaused: false))
        state.queue("Next.", from: 0)
        if let position { state.advance(to: position) }
        return "\(state.sentence?.text ?? "-") lit: \(state.sentence?.word?.text ?? "-") row: \(state.hasSentenceRow ? "open" : "closed")"
    }

    // the second sentence is handed over, its notice with it, while the first one's notice still stands
    private static func twoNotices(at position: Double) -> String {
        var state = PillState()
        state.queue("One.", from: 0)
        state.noticed(.fellThrough(from: .fish, to: .kokoro))
        state.advance(to: 0.1)
        state.queue("Two.", from: 2)
        state.noticed(.codeBlock)
        state.queue("Three.", from: 4)
        state.advance(to: position)
        return state.notice?.line ?? state.sentence?.text ?? "-"
    }

    private static func shown(at position: Double, notice: Bool = false, queuedAfter: (String, Double)? = nil, then later: Double? = nil, leave: Bool = false) -> String {
        var state = PillState()
        state.queue("One.", from: 0)
        state.queue("Two.", from: 2)
        state.advance(to: position)
        if notice { state.noticed(.codeBlock) }
        if let queuedAfter { state.queue(queuedAfter.0, from: queuedAfter.1) }
        if let later { state.advance(to: later) }
        if leave {
            state.leave()
            state.advance(to: 10)
        }
        return state.notice?.line ?? state.sentence?.text ?? "-"
    }
}
