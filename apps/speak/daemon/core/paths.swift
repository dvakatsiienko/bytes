// every place on this mac the daemon reads or writes, from one home folder
import Foundation

struct Paths {
    private let home: String

    init(home: String = NSHomeDirectory()) { self.home = home }

    // dima's knobs; the folder is this mac's own, outside every repo
    var settings: String { support + "/config.json" }
    // dima's words and apps over what ships
    var wordLists: String { support + "/word-lists.json" }
    // how hard a voice the table does not name is pushed, found as it read
    var voiceLoudness: String { support + "/voice-loudness.json" }
    var controlSocket: String { state + "/control.sock" }
    // one line per read
    var readRecord: String { state + "/reads.jsonl" }
    // the relaunch waits for this line (script/daemon-relaunch.sh)
    var startMark: String { state + "/start-mark" }
    // speaking and paused, for a reader with no socket (the mods board)
    var playState: String { state + "/state.json" }
    // kokoro's server is mlx-audio's, started through speak's file beside the binary, which adds the marks route
    var kokoroPython: String { home + "/.local/share/uv/tools/mlx-audio/bin/python" }
    var kokoroMarks: String { home + "/.local/libexec/x-speak/kokoro-marks.py" }
    // kokoro makes a logs/ folder in the one it starts in
    var kokoroFolder: String { state }
    var kokoroLog: String { state + "/kokoro.log" }

    private var support: String { home + "/Library/Application Support/speak" }
    private var state: String { home + "/.local/share/x-speak" }
}
