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
    private var wasSpeaking = false

    init(path: String, log: @escaping (String) -> Void) {
        self.path = path
        self.log = log
    }

    // whatever a killed daemon left on disk, a fresh one starts idle
    func started() { write(.idle) }

    // whole or not at all: a temp file beside it, renamed over it
    func write(_ state: PlayState, at: Date = Date()) {
        queue.async { [self] in
            if state.speaking && !wasSpeaking { isNamed = false }
            wasSpeaking = state.speaking
            writes += 1
            let temp = "\(path).\(getpid()).\(writes).tmp"
            let json = #"{"speaking":\#(state.speaking),"paused":\#(state.paused),"at":\#(Int(at.timeIntervalSince1970 * 1000))}"#
            do {
                try Data((json + "\n").utf8).write(to: URL(fileURLWithPath: temp))
                if rename(temp, path) != 0 {
                    let reason = String(cString: strerror(errno))
                    unlink(temp)
                    throw CocoaError(.fileWriteUnknown, userInfo: [NSLocalizedDescriptionKey: reason])
                }
            } catch {
                if !isNamed { log("play state: not written — \(error.localizedDescription)") }
                isNamed = true
            }
        }
    }

    // waits out every write asked for so far
    func flush() { queue.sync {} }
}
