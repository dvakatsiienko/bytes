// the play state on disk, so a reader that cannot reach the socket (the mods board) stats a file instead of asking
import Foundation

struct PlayState: Equatable {
    var speaking: Bool
    var paused: Bool

    static let idle = PlayState(speaking: false, paused: false)
}

final class PlayStateFile: @unchecked Sendable {
    private let path: String
    private let log: (String) -> Void
    // one writer, in order: a read's end from an engine's callback never renames over a later pause
    private let queue = DispatchQueue(label: "x-speak.play-state")
    private var writes = 0
    // a failed write is named once a read, never on every change of it
    private var isNamed = false
    private var read: Int?
    // nil until the first write, which is always made
    private var written: PlayState?

    init(path: String, log: @escaping (String) -> Void) {
        self.path = path
        self.log = log
    }

    // whatever a killed daemon left on disk, a fresh one starts idle
    func started() { write(.idle) }

    // every change of what plays; a read over a playing one changes no pair, so it writes nothing, but it is a new read
    func follow(_ playback: Playback) {
        queue.async { [self] in
            if let next = playback.read, next != read { isNamed = false }
            read = playback.read ?? read
            let state = PlayState(speaking: playback != .idle, paused: playback.isPaused)
            if state != written { save(state, at: Date()) }
        }
    }

    func write(_ state: PlayState, at: Date = Date()) {
        queue.async { [self] in save(state, at: at) }
    }

    // whole or not at all: a temp file beside it, renamed over it
    private func save(_ state: PlayState, at: Date) {
        written = state
        writes += 1
        let temp = "\(path).\(getpid()).\(writes).tmp"
        let json = #"{"speaking":\#(state.speaking),"paused":\#(state.paused),"at":\#(Int(at.timeIntervalSince1970 * 1000))}"#
        do {
            try Data((json + "\n").utf8).write(to: URL(fileURLWithPath: temp))
            if rename(temp, path) != 0 { throw CocoaError(.fileWriteUnknown, userInfo: [NSLocalizedDescriptionKey: String(cString: strerror(errno))]) }
        } catch {
            // a write that failed half way, a full disk, leaves no temp file behind
            unlink(temp)
            if !isNamed { log("play state: not written — \(error.localizedDescription)") }
            isNamed = true
        }
    }

    // waits out every write asked for so far
    func flush() { queue.sync {} }
}
