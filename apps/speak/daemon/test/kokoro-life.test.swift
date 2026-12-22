// kokoro's server dies, hangs or is only slow: who starts it again, who is ended, and what the reads hear meanwhile.
// the speaker, the voices and the server's rules are the daemon's own, the processes and the net are planted
import Foundation

@MainActor
enum KokoroLifeTest {
    static func failures() async -> Int { await readFailures() + stuckFailures() + reviveFailures() }

    private static let ten = Stage.chunks("A. B. C. D. E. F. G. H. I. J.")

    // a read of ten sentences over a planted mac, then one press more once it settled
    static func readFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        func row(_ name: String, mayStart: Bool = true, _ setup: (PlantedMachine) -> Void, _ want: String) async {
            let machine = PlantedMachine()
            setup(machine)
            var lines: [String] = []
            let player = Player(device: EndingAudio(), settling: .zero, log: { _ in })
            let kokoro = KokoroServer(machine, net: machine, settings: { EngineConfig() }, mayStart: mayStart, pause: .milliseconds(1), retry: .milliseconds(2), look: .milliseconds(20), log: { lines.append($0) })
            let voices = Voices(EngineParts(net: machine, mac: PlantedMac()), player: player, keys: Keys(run: nil, log: { _ in }), servers: [.kokoro: kokoro])
            let speaker = Speaker(
                player: player, voices: voices, pill: PlantedPill { _ in }, settings: { Stage.config([.kokoro, .system], 900, volume: 100, gain: 1) },
                toChunks: { spokenChunks(of: $0, chain: $1.map(soloChain)) }, hang: .milliseconds(20), log: { lines.append($0) }
            )
            kokoro.onWarm = { speaker.serverIsWarm(of: .kokoro) }
            kokoro.onDown = { speaker.serverIsDown(of: .kokoro) }
            kokoro.onRestart = { speaker.serverRestarted() }
            let isOver = { (read: Int) in lines.contains("read \(read): ended") }
            speaker.read(ten, from: nil, pressed: .now)
            await until { isOver(1) }
            try? await Task.sleep(for: .milliseconds(60))
            speaker.read(Stage.chunks("Next."), from: nil, pressed: .now)
            await until { isOver(2) }
            let heard = { (read: Int) in lines.filter { $0.hasPrefix("read \(read): chunk") && $0.contains(" → ") }.map { String($0.split(separator: " ").last!) } }
            let first = heard(1)
            rows.append((name, "\(first.count) heard, \(first[0]) first, then \(heard(2).joined()); \(machine.told)", want))
        }
        await row("it lives", { _ in }, "10 heard, kokoro first, then kokoro; started 0, ended 0")
        await row("killed in a read", { $0.diesAt = 3 }, "10 heard, kokoro first, then kokoro; started 1, ended 0")
        await row("killed before a read", { $0.dies() }, "10 heard, system first, then kokoro; started 1, ended 0")
        await row("its renders hang while its health page answers", { $0.hangsAt = 2 }, "10 heard, kokoro first, then kokoro; started 1, ended 1")
        await row("the same, and it does not hear the first signal", { $0.hangsAt = 2; $0.isDeaf = true }, "10 heard, kokoro first, then kokoro; started 1, ended 2")
        await row("slow every time with its cpu burning", { $0.isSlow = true }, "10 heard, system first, then system; started 0, ended 0")
        await row("a try run, killed", mayStart: false, { $0.diesAt = 3 }, "10 heard, kokoro first, then system; started 0, ended 0")
        await row("a try run, hung", mayStart: false, { $0.hangsAt = 2 }, "10 heard, kokoro first, then system; started 0, ended 0")
        return check("kokoro's life in a read", rows)
    }

    // which silences end a process, and which process
    static func stuckFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        func row(_ name: String, _ act: (KokoroServer, PlantedMachine) async -> Void, _ want: String) async {
            let machine = PlantedMachine()
            let kokoro = KokoroServer(machine, net: machine, settings: { EngineConfig() }, mayStart: true, pause: .milliseconds(1), retry: .milliseconds(2), look: .milliseconds(10), log: { _ in })
            await act(kokoro, machine)
            try? await Task.sleep(for: .milliseconds(50))
            rows.append((name, machine.told, want))
        }
        let silences = { (count: Int) in { (kokoro: KokoroServer, _: PlantedMachine) async in for _ in 0..<count { kokoro.wasSilent() } } }
        let ended = "started 1, ended 1", left = "started 0, ended 0"
        await row("three asks silent, its cpu at rest", silences(3), ended)
        await row("two asks silent", silences(2), left)
        await row("an answer between them", { kokoro, _ in
            kokoro.wasSilent(); kokoro.wasSilent(); kokoro.answered(); kokoro.wasSilent()
        }, left)
        await row("cpu used between the asks", { kokoro, machine in
            for _ in 0..<3 { kokoro.wasSilent(); machine.works() }
        }, left)
        await row("cpu used after the third", { kokoro, machine in
            for _ in 0..<3 { kokoro.wasSilent() }
            machine.works()
        }, left)
        await row("an answer after the third", { kokoro, _ in
            for _ in 0..<3 { kokoro.wasSilent() }
            kokoro.answered()
        }, left)
        await row("stuck again within a minute", { kokoro, _ in
            for _ in 0..<2 {
                for _ in 0..<3 { kokoro.wasSilent() }
                try? await Task.sleep(for: .milliseconds(50))
            }
        }, ended)
        let ours = PlantedMachine.ours
        for (name, command) in [
            ("another program on its port", ["/usr/bin/python3", "-m", "http.server", "7385"]),
            ("speak's file on another port", Array(ours.dropLast()) + ["7395"]),
            ("a file whose path holds speak's", [ours[0], ours[1] + ".new"] + ours.dropFirst(2)),
            ("a file whose path ends with speak's", [ours[0], "/tmp" + ours[1]] + ours.dropFirst(2)),
            ("speak's words and one more", ours + ["--reload"]),
            ("speak's file under another python", ["/usr/bin/python3"] + ours.dropFirst()),
        ] {
            await row("\(name) is left alone", { kokoro, machine in
                machine.runs(command)
                for _ in 0..<3 { kokoro.wasSilent() }
            }, left)
        }
        await row("gone between the look and the stop, its number another program's", { kokoro, machine in
            machine.onCommand = { machine.runs(["/bin/zsh"], listens: false) }
            for _ in 0..<3 { kokoro.wasSilent() }
        }, left)
        await row("its number another program's after the first signal", { kokoro, machine in
            machine.isDeaf = true
            machine.onEnd = { machine.runs(["/bin/zsh"], listens: false) }
            for _ in 0..<3 { kokoro.wasSilent() }
        }, "started 0, ended 1")
        return check("kokoro stuck", rows)
    }

    static func reviveFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        func row(_ name: String, _ setup: (PlantedMachine) -> Void, _ want: String) async {
            let machine = PlantedMachine()
            var told: [String] = []
            setup(machine)
            let kokoro = KokoroServer(machine, net: machine, settings: { EngineConfig() }, mayStart: true, pause: .milliseconds(1), retry: .milliseconds(1), log: { _ in })
            kokoro.onDown = { told.append("down") }
            kokoro.onRestart = { told.append("restarted") }
            kokoro.onWarm = { told.append("warm") }
            async let first: Void = kokoro.revive()
            async let second: Void = kokoro.revive()
            _ = await (first, second)
            rows.append((name, told.joined(separator: " "), want))
        }
        await row("down: started once, though asked for twice", { $0.dies() }, "down restarted warm")
        await row("one that will not start is tried again", { $0.dies(); $0.refusals = 3 }, "down restarted warm")
        await row("one that answers again by itself is not started", { _ in }, "down warm")
        return check("kokoro revived", rows)
    }
}

@MainActor
private func until(_ isDone: () -> Bool) async {
    let ends = ContinuousClock.now + .seconds(5)
    while !isDone(), .now < ends { try? await Task.sleep(for: .milliseconds(2)) }
}

// one process on kokoro's port: it renders, is slow, hangs, dies, or is another program
@MainActor
final class PlantedMachine: LocalServer, Net {
    static let ours = ["/tools/bin/python", "/x-speak/kokoro-marks.py", "--host", "127.0.0.1", "--port", "7385"]
    let command = PlantedMachine.ours
    // one an older daemon started: this one only adopted it
    let isRunning = false
    // counted in renders
    var diesAt: Int?
    var hangsAt: Int?
    var isSlow = false
    var isDeaf = false
    var refusals = 0
    var onCommand: (() -> Void)?
    var onEnd: (() -> Void)?
    private var process: (pid: Int32, command: [String], listens: Bool)? = (100, PlantedMachine.ours, true)
    private var cpu = 5.0
    private var renders = 0
    private var started = 0
    private var ended = 0

    var told: String { "started \(started), ended \(ended)" }
    var listener: Int32? { process.flatMap { $0.listens ? $0.pid : nil } }
    func dies() { process = nil }
    func works() { cpu += 1 }
    func runs(_ command: [String], listens: Bool = true) { process = (100, command, listens) }

    func command(of pid: Int32) -> [String]? {
        onCommand?()
        onCommand = nil
        return process.flatMap { $0.pid == pid ? $0.command : nil }
    }
    func cpuSeconds(of pid: Int32) -> Double? { process?.pid == pid ? cpu : nil }
    func end(_ pid: Int32, isForced: Bool) {
        ended += 1
        if !isDeaf || isForced { process = nil }
        onEnd?()
    }
    func start(with environment: [String: String]) throws {
        if refusals > 0 {
            refusals -= 1
            throw EngineError.timeout
        }
        started += 1
        (hangsAt, diesAt) = (nil, nil)
        process = (process.map { $0.pid + 1 } ?? 101, command, true)
    }

    nonisolated func open(_ request: URLRequest) async throws -> (status: Int, body: AsyncThrowingStream<Data, Error>) { throw EngineError.timeout }
    nonisolated func whole(_ request: URLRequest) async throws -> (status: Int, body: Data) { try await answer(request) }

    private func answer(_ request: URLRequest) async throws -> (status: Int, body: Data) {
        await Task.yield()
        guard listener != nil else { throw URLError(.cannotConnectToHost) }
        if request.url?.lastPathComponent == "docs" { return (200, Data()) }
        renders += 1
        if let diesAt, renders >= diesAt {
            process = nil
            throw URLError(.networkConnectionLost)
        }
        if let hangsAt, renders >= hangsAt { try await Task.sleep(for: .seconds(60)) }
        if isSlow {
            cpu += 1
            try await Task.sleep(for: .seconds(60))
        }
        return (200, kokoroLine([1, 2]))
    }
}

// each sound is over a moment after it began
@MainActor
final class EndingAudio: AudioDevice {
    private(set) var isRunning = false
    private(set) var isPlaying = false
    var onGone: (String) -> Void = { _ in }
    func start() { isRunning = true }
    func play() { isPlaying = true }
    func pause() { isPlaying = false }
    func stop() { isPlaying = false }
    func rest() { (isRunning, isPlaying) = (false, false) }
    func release() { rest() }
    func setSpeed(_ speed: Double) {}
    func schedule(_ pcm: Data, gain: Double, whenOver: @escaping @MainActor () -> Void) {
        Task {
            try? await Task.sleep(for: .milliseconds(1))
            whenOver()
        }
    }
}
