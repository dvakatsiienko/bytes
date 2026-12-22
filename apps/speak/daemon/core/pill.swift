// what the pill shows: the read that plays first; the admin's infinite waveform and a screenshot's sample only where
// nothing plays
struct PillState: Equatable {
    private(set) var playback = Playback.idle
    private(set) var isWaveOn = false
    private(set) var isSample = false
    // flips once per read, on the first audible reading
    var hasSignal = false
    // the idle ▶ was clicked with nothing selected: it stays grey until the pointer leaves the pill or a read begins. a
    // ⌘C grab answers up to 300 ms after the click, so an answer that lands with the pointer gone greys nothing
    private(set) var isNothingToRead = false
    private var isPointerIn = false
    mutating func foundNothingToRead() { isNothingToRead = isPointerIn }
    mutating func pointer(isIn: Bool) {
        isPointerIn = isIn
        if !isIn { isNothingToRead = false }
    }
    // what stands in the sentence's row, until the read ends
    private(set) var notice: PillModel.Notice?
    // the sentence being read; its row opens only while there is one
    private(set) var sentence: PillModel.Sentence?
    // the sentences queued after it, each from where its sound starts, in seconds of sound at 1×
    private var ahead: [Queued] = []
    private struct Queued: Equatable {
        let start: Double
        let sentence: PillModel.Sentence
        // queued after the notice that stands: its sentence takes the notice's place
        var isAfterNotice = true
        // its own notice, up with its sound while the one before stood
        var notice: PillModel.Notice?
    }

    // a read that begins takes the pill
    // a read started over one that shows a line keeps the row open and empty until its own first sentence comes: the
    // row never closes and opens again (dima, 30 Nov: «jumps on each F4»), and the old read's text is never shown
    // (clio, 30 Nov 15:24)
    mutating func follow(_ playback: Playback) {
        if let read = playback.read, read != self.playback.read {
            isNothingToRead = false
            let hadRow = hasSentenceRow
            leave()
            isLineAwaited = hadRow
        }
        self.playback = playback
    }
    // the row held open, empty, for a new read's first sentence
    private var isLineAwaited = false

    // why the waveform does not run: never over a read, and a renewal never starts one that has ended
    mutating func startWave(isRenewal: Bool = false) -> String? {
        guard playback == .idle else { return "the waveform waits: x-speak is reading aloud" }
        guard isWaveOn || !isRenewal else { return "the waveform has ended" }
        isWaveOn = true
        return nil
    }

    // whether the pill is free to leave: a read keeps it
    mutating func stopWave() -> Bool {
        isWaveOn = false
        guard playback == .idle else { return false }
        hasSignal = false
        return true
    }

    mutating func showSample() { isSample = true }
    mutating func noticed(_ notice: PillModel.Notice) {
        if self.notice != nil, ahead.last?.isAfterNotice == true {
            ahead[ahead.count - 1].notice = notice
            return
        }
        self.notice = notice
        for index in ahead.indices { ahead[index].isAfterNotice = false }
    }
    mutating func reads(_ sentence: PillModel.Sentence?) { self.sentence = sentence }

    // a chunk handed to the player: its sentence comes up once the sound reaches its start
    mutating func queue(_ text: String, from start: Double) { ahead.append(Queued(start: start, sentence: .init(text: text))) }

    // an engine's mark: the word is lit once the sound reaches it, in the sentence that stands then
    mutating func light(_ word: PillModel.Word, at start: Double) { marks.append(Lit(start: start, word: word)) }
    private var marks: [Lit] = []
    private struct Lit: Equatable {
        let start: Double
        let word: PillModel.Word
    }

    // the sound heard so far brings up each sentence and lights each word it reached, in the order they sound; a notice
    // stands until a sentence queued after it comes up, whichever comes up first in time
    mutating func advance(to position: Double) {
        // past its start, never at it: the position holds still at a start while nothing sounds yet
        while true {
            let next = ahead.first.flatMap { $0.start < position ? $0 : nil }
            let mark = marks.first.flatMap { $0.start < position ? $0 : nil }
            // a sentence and its first word share a start: the sentence comes first
            if let next, mark.map({ next.start <= $0.start }) ?? true {
                sentence = next.sentence
                if next.isAfterNotice { notice = next.notice }
                ahead.removeFirst()
            } else if let mark {
                sentence?.word = mark.word
                marks.removeFirst()
            } else {
                return
            }
        }
    }

    mutating func leave() {
        (isWaveOn, isSample, hasSignal, notice, sentence, ahead, marks, isLineAwaited) = (false, false, false, nil, nil, [], [], false)
    }

    // the body: the control row alone, or with the sentence row under it
    var hasSentenceRow: Bool { sentence != nil || notice != nil || isLineAwaited }

    // ⏸ while it talks, ▶ while paused; nothing playing, ▶ reads the selection, dim once a click found none; the meter
    // runs once a sound was heard
    var look: PillLook {
        let isSpeaking = playback != .idle || isSample
        return PillLook(
            symbol: isSpeaking && !playback.isPaused ? "pause.fill" : "play.fill",
            label: isSpeaking ? (playback.isPaused ? "resume ⇧F4" : "pause ⇧F4") : isNothingToRead ? "nothing selected to read" : "read the selection F4",
            isDisabled: !isSpeaking && isNothingToRead,
            isMeterRunning: (isSpeaking || isWaveOn) && !playback.isPaused && hasSignal
        )
    }
}

struct PillLook: Equatable {
    let symbol: String
    let label: String
    let isDisabled: Bool
    let isMeterRunning: Bool
}

// the pill's top edge inside a display's visible frame, from its bottom: held high enough that the pill with its line
// fits above the bottom edge, so the line always opens below and the control row never moves (clio, 30 Nov)
func pillTop(_ top: Double, visibleHeight: Double, readingHeight: Double) -> Double { min(max(readingHeight, top), visibleHeight) }

// the pill's left edge, held so its whole width sits inside the desktop's outer left and right edges at the height of
// its control row: the displays that row crosses, taken together. an edge two side-by-side displays share is no edge,
// so a drag across it stays free (dima, 1 Dec 14:08); a display stacked above or below is not beside the pill
func pillLeft(_ left: Double, width: Double, top: Double, displays: [PillDisplay]) -> Double {
    // the row hangs below its top edge (y grows upward): a top on the edge two stacked displays share is the lower one's
    let beside = displays.filter { $0.y.lowerBound < top && top <= $0.y.upperBound }
    let around = beside.isEmpty ? displays : beside
    guard let outerLeft = around.map(\.x.lowerBound).min(), let outerRight = around.map(\.x.upperBound).max() else { return left }
    return min(max(outerLeft, left), outerRight - width)
}

struct PillDisplay {
    let x: ClosedRange<Double>
    let y: ClosedRange<Double>
}
