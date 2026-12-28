// plays one chunk's pieces, whichever engine renders them
import Foundation

// the first piece within the deadline, which runs from the moment nothing plays: audio or a timeout, never both. a later
// one within `stall` of that moment, or its line counts as dead. the settings at the first sound hold for the chunk.
// answers the pieces that sounded, once it has them all
@MainActor
@discardableResult
func play(_ pieces: Pieces, of chunk: Chunk, into player: Player, settings: () -> EngineConfig, deadline: Duration?, stall: Duration? = nil, onMarks: ([Mark]) -> Void = { _ in }, onAudio: () -> Void) async throws -> [Rendered] {
    let line = PieceLine(pieces)
    var next = try await answer(of: Task { try await line.next() }, within: deadline, after: { await player.drained() })
    var held: EngineConfig?
    var sound: [Rendered] = []
    // seconds of quiet cut from this chunk so far: a later piece's marks, counted from the chunk's start, move by them
    var removed = 0.0
    while var piece = next {
        let came = piece.seconds
        if removed > 0 { piece = piece.marksMoved(by: -removed) }
        if held == nil, chunk.isCutAtStart || chunk.isWordCutAtStart { piece = piece.trimmingLead(to: chunk.isWordCutAtStart ? wordSeamQuiet : seamQuiet) }
        // every piece of the cut's first half: its last one is never known before it plays, and a streaming engine's
        // first sound must not wait for its second piece. a pause inside it longer than the seam's shrinks to it
        if chunk.isCutAtEnd || chunk.isWordCutAtEnd { piece = piece.trimmingTail(to: chunk.isWordCutAtEnd ? wordSeamQuiet : seamQuiet) }
        removed += came - piece.seconds
        // checked on main, where a stop runs: a piece that lands after it never reaches the player
        try Task.checkCancellation()
        let settings = held ?? settings()
        // the output's failure, never the engine's
        do { try player.schedule(piece.pcm, settings) } catch { throw EngineError.noOutput }
        if held == nil { onAudio() }
        if !piece.marks.isEmpty { onMarks(piece.marks) }
        held = settings
        sound.append(piece)
        if let stall {
            do {
                next = try await answer(of: Task { try await line.next() }, within: stall, after: { await player.drained() })
            } catch EngineError.timeout { throw EngineError.stalled }
        } else {
            next = try await line.next()
        }
    }
    // a cancelled line ends like a whole one
    try Task.checkCancellation()
    // an answer with no sound in it is no answer, unless there is no word to say, «…»
    if held == nil, chunk.text.contains(where: { $0.isLetter || $0.isNumber }) { throw EngineError.noSound }
    return sound
}

// each side of a cut keeps half the pause kokoro makes at a comma inside a whole sentence (280–340 ms, 1 Dec); a piece
// carries ~0.47 s of quiet at its end and ~0.3 s at its start, and played back to back they joined 0.77 s of it, which
// dima heard («slight pause mid readaloud»)
private let seamQuiet = 0.15
// a cut between two words keeps a word's own spacing, 80 ms across the seam at most; only quiet frames go, so speech is
// never trimmed
private let wordSeamQuiet = 0.04
// a 10 ms frame under -40 dBFS is quiet, in s16le mono 24 kHz
private let quietFrame = 240, quietLevel: Int16 = 328

extension Rendered {
    var seconds: Double { Double(pcm.count / 2) / 24000 }

    // its quiet frames left out
    var spokenSeconds: Double {
        let samples = pcm.withUnsafeBytes { Array($0.bindMemory(to: Int16.self)) }
        return Double(stride(from: 0, to: samples.count, by: quietFrame).filter { from in
            samples[from..<min(samples.count, from + quietFrame)].contains { $0 <= -quietLevel || $0 >= quietLevel }
        }.count) * 0.01
    }

    func marksMoved(by seconds: Double) -> Rendered {
        Rendered(pcm: pcm, marks: marks.map { Mark(range: $0.range, seconds: max(0, $0.seconds + seconds)) })
    }

    func trimmingLead(to keep: Double) -> Rendered {
        let cut = max(0, quietSamples(fromEnd: false) - Int(keep * 24000))
        guard cut > 0 else { return self }
        return Rendered(pcm: pcm.subdata(in: pcm.startIndex + cut * 2..<pcm.endIndex), marks: marks).marksMoved(by: -Double(cut) / 24000)
    }

    func trimmingTail(to keep: Double) -> Rendered {
        let cut = max(0, quietSamples(fromEnd: true) - Int(keep * 24000))
        guard cut > 0 else { return self }
        return Rendered(pcm: pcm.subdata(in: pcm.startIndex..<pcm.endIndex - cut * 2), marks: marks)
    }

    // whole quiet frames at one end, in samples; all quiet counts as none, so a silent piece is never emptied
    private func quietSamples(fromEnd: Bool) -> Int {
        let samples = pcm.count / 2
        let frames = samples / quietFrame
        let isQuiet = { (frame: Int) -> Bool in
            let from = frame * quietFrame
            return (from..<from + quietFrame).allSatisfy { index in
                let at = pcm.startIndex + index * 2
                let value = Int16(bitPattern: UInt16(pcm[at]) | UInt16(pcm[at + 1]) << 8)
                return value > -quietLevel && value < quietLevel
            }
        }
        let order = fromEnd ? Array((0..<frames).reversed()) : Array(0..<frames)
        guard let loud = order.firstIndex(where: { !isQuiet($0) }) else { return 0 }
        return loud * quietFrame + (fromEnd ? samples - frames * quietFrame : 0)
    }
}

// one reader at a time: a piece with a deadline is waited for in a task of its own, the rest on main
private final class PieceLine: @unchecked Sendable {
    private var pieces: Pieces.AsyncIterator

    init(_ pieces: Pieces) { self.pieces = pieces.makeAsyncIterator() }

    // the next one with a sound in it
    func next() async throws -> Rendered? {
        while let piece = try await pieces.next() {
            if piece.pcm.count > 1 { return piece }
        }
        return nil
    }
}
