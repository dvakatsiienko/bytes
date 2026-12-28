// kokoro's server dies, hangs or is only slow: who starts it again, who is ended, and what the reads hear meanwhile.
// the speaker, the voices and the server's rules are the daemon's own, the processes and the net are planted
import Foundation

@MainActor
enum KokoroLifeTest {
    static func failures() async -> Int { await readFailures() + stuckFailures() + reviveFailures() + brokenFailures() }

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
            let voices = Voices(EngineParts(net: machine, mac: PlantedMac()), player: player, keys: Keys(run: nil, log: { _ in }), servers: [.kokoro: kokoro], loudness: VoiceLoudness(measured: [:]))
            let speaker = Speaker(
                player: player, voices: voices, pill: PlantedPill { _ in }, settings: { Stage.config([.kokoro, .system], 900) }, loudness: VoiceLoudness(measured: [:]),
                toChunks: { spokenChunks(of: $0, chain: $1.map(soloChain)) }, hang: .milliseconds(20), log: { lines.append($0) }
            )
            kokoro.onWarm = { speaker.serverIsWarm(of: .kokoro) }
            kokoro.onDown = { speaker.serverIsDown(of: .kokoro) }
            kokoro.onRestart = { speaker.serverRestarted(of: .kokoro) }
            let isOver = { (read: Int) in lines.contains("read \(read): ended") }
            speaker.read(ten, from: nil, pressed: .now)
            await until { isOver(1) }
            try? await Task.sleep(for: .milliseconds(60))
            speaker.read(Stage.chunks("Next."), from: nil, pressed: .now)
            await until { isOver(2) }
            let heard = { (read: Int) in lines.filter { $0.hasPrefix("read \(read): chunk") && $0.contains(" → ") }.map { String($0.split(separator: " ").last!) } }
            let first = heard(1)
            let counted = lines.contains { $0.hasPrefix("read 1: ") && $0.hasSuffix("kokoro's server restarted 1×") } ? ", counted" : ""
            rows.append((name, "\(first.count) heard, \(first[0]) first, then \(heard(2).joined()); \(machine.told)\(counted)", want))
            // each silence the log tells: kokoro's wait at the most, and what the cover took to begin
            let silences = lines.filter { $0.contains("silence before each") }.flatMap { $0.matches(of: #/(\d+) ms/#).map { Int($0.output.1)! } }
            if name.hasPrefix("slow every time") { rows.append(("ten silences, each the wait and no more", "\(silences.count) \(silences.allSatisfy { (15..<60).contains($0) })", "11 true")) }
        }
        await row("it lives", { _ in }, "10 heard, kokoro first, then kokoro; started 0, ended 0")
        await row("killed in a read", { $0.diesAt = 3 }, "10 heard, kokoro first, then kokoro; started 1, ended 0, counted")
        await row("killed before a read", { $0.dies() }, "10 heard, system first, then kokoro; started 1, ended 0, counted")
        await row("its renders hang while its health page answers", { $0.hangsAt = 2 }, "10 heard, kokoro first, then kokoro; started 1, ended 1, counted")
        await row("the same, and it does not hear the first signal", { $0.hangsAt = 2; $0.isDeaf = true }, "10 heard, kokoro first, then kokoro; started 1, ended 2, counted")
        await row("slow every time with its cpu burning", { $0.isSlow = true }, "10 heard, system first, then system; started 0, ended 0")
        await row("a try run, killed", mayStart: false, { $0.diesAt = 3 }, "10 heard, kokoro first, then system; started 0, ended 0")
        await row("a try run, hung", mayStart: false, { $0.hangsAt = 2 }, "10 heard, kokoro first, then system; started 0, ended 0")
        let machine = PlantedMachine()
        machine.dies()
        let kokoro = KokoroServer(machine, net: machine, settings: { EngineConfig() }, mayStart: true, pause: .milliseconds(1), log: { _ in })
        let player = Player(device: EndingAudio(), settling: .zero, log: { _ in })
        let voices = Voices(EngineParts(net: machine, mac: PlantedMac()), player: player, keys: Keys(run: nil, log: { _ in }), servers: [.kokoro: kokoro], loudness: VoiceLoudness(measured: [:]))
        var states: [String] = []
        let speaker = Speaker(player: player, voices: voices, pill: PlantedPill { _ in }, settings: { Stage.config([.kokoro, .system], 900) }, loudness: VoiceLoudness(measured: [:]), toChunks: { spokenChunks(of: $0, chain: $1.map(soloChain)) }, log: { _ in })
        kokoro.onDown = { speaker.serverIsDown(of: .kokoro) }
        kokoro.onRestart = { states.append(speaker.health()["kokoro"]!.state.rawValue) }
        _ = speaker.preview("Sample.", with: .kokoro, settings: EngineConfig())
        await until { !states.isEmpty }
        rows.append(("a preview of a dead one starts it, and benches nothing", "\(states.joined()); \(machine.told)", "live; started 1, ended 0"))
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
        // an ask, its silence, and what the server did meanwhile
        let ask = { (kokoro: KokoroServer, during: () -> Void) in
            kokoro.isAsked()
            during()
            kokoro.wasSilent()
        }
        let silences = { (count: Int) in { (kokoro: KokoroServer, _: PlantedMachine) async in for _ in 0..<count { ask(kokoro, {}) } } }
        let ended = "started 1, ended 1", left = "started 0, ended 0"
        await row("three asks silent, its cpu at rest", silences(3), ended)
        await row("two asks silent", silences(2), left)
        await row("an answer between them", { kokoro, _ in
            kokoro.wasSilent(); kokoro.wasSilent(); kokoro.answered(); kokoro.wasSilent()
        }, left)
        await row("cpu used while it is asked", { kokoro, machine in
            for _ in 0..<3 { ask(kokoro, machine.works) }
        }, left)
        await row("asks far apart: an idle server's own cpu between them is no work", { kokoro, machine in
            for _ in 0..<3 { machine.works(); ask(kokoro, {}) }
        }, ended)
        await row("cpu used after the third", { kokoro, machine in
            for _ in 0..<3 { kokoro.wasSilent() }
            machine.works()
        }, left)
        await row("cpu used after the third, then asked once more", { kokoro, machine in
            for _ in 0..<3 { kokoro.wasSilent() }
            machine.works()
            kokoro.isAsked()
        }, left)
        await row("another server in its place, silent and at work", { kokoro, machine in
            for _ in 0..<3 { kokoro.wasSilent() }
            machine.isReplaced()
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

    // a server that answers its page and fails its renders: reads of one sentence, one after another, then its card
    static func brokenFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        func row(_ name: String, mayStart: Bool = true, apart: Duration = .milliseconds(1), hasOutput: Bool = true, _ act: (PlantedMachine, (Int) async -> String, Speaker) async -> Void, _ want: String) async {
            let machine = PlantedMachine()
            var lines: [String] = [], cards: [String] = []
            let audio = EndingAudio()
            audio.refuses = !hasOutput
            let player = Player(device: audio, settling: .zero, log: { _ in })
            let kokoro = KokoroServer(machine, net: machine, settings: { EngineConfig() }, mayStart: mayStart, pause: .milliseconds(1), retry: .milliseconds(1), look: .milliseconds(20), apart: apart, log: { _ in })
            let voices = Voices(EngineParts(net: machine, mac: PlantedMac()), player: player, keys: Keys(run: nil, log: { _ in }), servers: [.kokoro: kokoro], loudness: VoiceLoudness(measured: [:]))
            let speaker = Speaker(player: player, voices: voices, pill: PlantedPill { _ in }, settings: { Stage.config([.kokoro, .system], 900) }, loudness: VoiceLoudness(measured: [:]), toChunks: { spokenChunks(of: $0, chain: $1.map(soloChain)) }, log: { lines.append($0) })
            let card = {
                let health = speaker.health()["kokoro"]!
                let now = health.state == .live ? "live" : health.note ?? "restarting"
                if cards.last != now { cards.append(now) }
            }
            kokoro.onWarm = { speaker.serverIsWarm(of: .kokoro); card() }
            kokoro.onDown = { speaker.serverIsDown(of: .kokoro); card() }
            kokoro.onRestart = { speaker.serverRestarted(of: .kokoro); card() }
            kokoro.onBroken = { speaker.serverIsBroken(of: .kokoro); card() }
            var read = 0
            let reads = { (count: Int) async -> String in
                var heard: [String] = []
                for _ in 0..<count {
                    read += 1
                    let before = lines.count
                    speaker.read([ten[read - 1]], from: nil, pressed: .now)
                    // a preview takes a number of its own
                    await until { lines.dropFirst(before).contains { $0.hasSuffix(": ended") } }
                    heard += lines.dropFirst(before).filter { $0.contains(": chunk") && $0.contains(" → ") }.map { String($0.split(separator: " ").last!) }
                }
                return heard.joined(separator: " ")
            }
            await act(machine, reads, speaker)
            card()
            rows.append((name, "\(machine.told); \(cards.joined(separator: ", "))", want))
        }
        await row("a broken model: one restart over fifteen tries, then the card says so", { machine, reads, _ in
            machine.breaks = .always
            _ = await reads(3)
            await until { machine.failed >= 15 }
        }, "started 1, ended 1; restarting, can't read right now")
        await row("one the restart heals reads the next sentence", { machine, reads, _ in
            machine.breaks = .untilRestart
            _ = await reads(2)
            await until { machine.breaks == nil }
            try? await Task.sleep(for: .milliseconds(30))
            let heard = await reads(1)
            rows.append(("and kokoro is heard again", heard, "kokoro"))
        }, "started 1, ended 1; restarting, live")
        let twice = { (machine: PlantedMachine, reads: (Int) async -> String, _: Speaker) async in
            for _ in 0..<2 {
                machine.breaks = .untilRestart
                _ = await reads(2)
                try? await Task.sleep(for: .milliseconds(60))
                _ = await reads(1)
            }
        }
        await row("a second spell later restarts again", twice, "started 2, ended 2; restarting, live, restarting, live")
        await row("a second spell within the minute does not", apart: .seconds(60), twice, "started 1, ended 1; restarting, live, can't read right now")
        await row("nor one within the minute after it was started for another reason", apart: .seconds(60), { machine, reads, _ in
            machine.dies()
            _ = await reads(1)
            try? await Task.sleep(for: .milliseconds(30))
            machine.breaks = .always
            _ = await reads(3)
            await until { machine.failed >= 15 }
        }, "started 1, ended 0; restarting, live, can't read right now")
        await row("a preview's failures count for nothing", { machine, _, speaker in
            machine.breaks = .always
            for _ in 0..<4 {
                _ = speaker.preview("Sample.", with: .kokoro, settings: EngineConfig())
                try? await Task.sleep(for: .milliseconds(20))
            }
        }, "started 0, ended 0; live")
        await row("a preview that speaks ends no spell", { machine, reads, speaker in
            (machine.breaks, machine.spares) = (.always, "Sample")
            _ = await reads(2)
            await until { machine.failed >= 10 }
            _ = speaker.preview("Sample.", with: .kokoro, settings: EngineConfig())
            try? await Task.sleep(for: .milliseconds(20))
            // the card is read as a try fails: two more, and one came after the preview
            let seen = machine.failed
            await until { machine.failed >= seen + 2 }
            _ = await reads(3)
            await until { machine.failed >= 25 }
        }, "started 1, ended 1; restarting, can't read right now, live, can't read right now")
        await row("a dead sound output is no failure of kokoro's", hasOutput: false, { _, reads, _ in _ = await reads(4) }, "started 0, ended 0; live")
        await row("nor do refused texts", { machine, reads, _ in
            (machine.breaks, machine.failure) = (.always, 400)
            _ = await reads(4)
        }, "started 0, ended 0; live")
        await row("two failures, a good render, two more", { machine, reads, _ in
            for _ in 0..<2 {
                machine.breaks = .always
                _ = await reads(1)
                machine.breaks = nil
                _ = await reads(1)
            }
        }, "started 0, ended 0; live")
        await row("a try run touches no server", mayStart: false, { machine, reads, _ in
            machine.breaks = .always
            _ = await reads(4)
            try? await Task.sleep(for: .milliseconds(30))
        }, "started 0, ended 0; restarting")
        // its first words one by one: a status, or 0 for silence
        for (name, isDead, words, want) in [
            ("a new process answers for itself, not for the one before it", true, [0, 0], "started 1, ended 0"),
            ("a failure between two silences is an answer", false, [0, 500, 0, 500, 0], "started 0, ended 0"),
        ] {
            let machine = PlantedMachine()
            if isDead { machine.dies() }
            machine.words = words
            var isWarm = false
            let kokoro = KokoroServer(machine, net: machine, settings: { EngineConfig() }, mayStart: true, pause: .milliseconds(1), retry: .milliseconds(4), look: .milliseconds(1), apart: .milliseconds(1), log: { _ in })
            kokoro.onWarm = { isWarm = true }
            await kokoro.revive(isBroken: isDead)
            await until { isWarm }
            rows.append((name, machine.told, want))
        }
        return check("kokoro broken", rows)
    }

    static func reviveFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        func row(_ name: String, _ setup: (PlantedMachine) -> Void, _ want: String) async {
            let machine = PlantedMachine()
            var told: [String] = []
            setup(machine)
            let kokoro = KokoroServer(machine, net: machine, settings: { EngineConfig() }, mayStart: true, pause: .milliseconds(1), retry: .milliseconds(1), look: .milliseconds(5), log: { _ in })
            kokoro.onDown = { told.append("stuck") }
            kokoro.onRestart = { told.append("restarted") }
            kokoro.onWarm = { told.append("warm") }
            let asks = [Task { await kokoro.revive() }, Task { await kokoro.revive() }]
            await until { told.contains("warm") }
            asks.forEach { $0.cancel() }
            rows.append((name, told.joined(separator: " "), want))
        }
        await row("down: started once, though asked for twice", { $0.dies() }, "restarted warm")
        await row("one that will not start is tried again", { $0.dies(); $0.refusals = 3 }, "restarted warm")
        await row("one that answers again by itself is not started", { _ in }, "warm")
        await row("one that hangs on its word is stuck: stopped and started", { $0.hangsAt = 1; $0.timesOut = true }, "stuck restarted warm")
        await row("one whose health page hangs too", { $0.hangsAt = 1; $0.timesOut = true; $0.isMute = true }, "stuck restarted warm")
        for (name, refusals, isBroken, want) in [
            ("at the daemon's start: up at once", 0, false, "started 1, ended 0; warm, 0 left"),
            ("up at its third try", 2, false, "started 1, ended 0; warm, 0 left"),
            ("never up: five tries, then one line", 99, false, "started 0, ended 0; cold, 1 left"),
            ("up and saying nothing: five words asked, then one line", 0, true, "started 1, ended 0; cold, 1 left"),
        ] {
            let machine = PlantedMachine()
            machine.dies()
            machine.refusals = refusals
            if isBroken { machine.breaks = .always }
            var lines: [String] = []
            let kokoro = KokoroServer(machine, net: machine, settings: { EngineConfig() }, mayStart: true, pause: .milliseconds(1), retry: .milliseconds(1), log: { lines.append($0) })
            await kokoro.warmAtStart()
            rows.append((name, "\(machine.told); \(lines.contains("kokoro: warm") ? "warm" : "cold"), \(lines.filter { $0.contains("not up after 5 tries") }.count) left", want))
        }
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
    // a hung ask ends by its own timeout
    var timesOut = false
    // its health page hangs with it
    var isMute = false
    var refusals = 0
    // its page answers and its renders fail
    enum Break { case untilRestart, always }
    var breaks: Break?
    var failure = 500
    // a text that renders all the same
    var spares: String?
    // what its next renders answer, 0 for silence
    var words: [Int] = []
    private(set) var failed = 0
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
    func isReplaced() { (process, cpu) = ((101, command, true), 1) }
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
        (hangsAt, diesAt, isMute) = (nil, nil, false)
        if breaks == .untilRestart { breaks = nil }
        process = (process.map { $0.pid + 1 } ?? 101, command, true)
    }

    nonisolated func open(_ request: URLRequest) async throws -> (status: Int, body: AsyncThrowingStream<Data, Error>) { throw EngineError.timeout }
    nonisolated func whole(_ request: URLRequest) async throws -> (status: Int, body: Data) { try await answer(request) }

    private func answer(_ request: URLRequest) async throws -> (status: Int, body: Data) {
        await Task.yield()
        guard listener != nil else { throw URLError(.cannotConnectToHost) }
        if request.url?.lastPathComponent == "docs" {
            if isMute { throw URLError(.timedOut) }
            return (200, Data())
        }
        renders += 1
        if !words.isEmpty {
            let word = words.removeFirst()
            if word == 0 { throw URLError(.timedOut) }
            return (word, Data())
        }
        let isSpared = spares.map { String(decoding: request.httpBody ?? Data(), as: UTF8.self).contains($0) } ?? false
        if breaks != nil, !isSpared {
            failed += 1
            return (failure, Data())
        }
        if let diesAt, renders >= diesAt {
            process = nil
            throw URLError(.networkConnectionLost)
        }
        if let hangsAt, renders >= hangsAt {
            if timesOut { throw URLError(.timedOut) }
            try await Task.sleep(for: .seconds(60))
        }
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
    var refuses = false
    var onSound: (_ gain: Double) -> Void = { _ in }
    func start() throws {
        if refuses { throw URLError(.cannotOpenFile) }
        isRunning = true
    }
    func play() { isPlaying = true }
    func pause() { isPlaying = false }
    func stop() { isPlaying = false }
    func rest() { (isRunning, isPlaying) = (false, false) }
    func release() { rest() }
    func setSpeed(_ speed: Double) {}
    func schedule(_ pcm: Data, gain: Double, whenOver: @escaping @MainActor () -> Void) {
        onSound(gain)
        Task {
            try? await Task.sleep(for: .milliseconds(1))
            whenOver()
        }
    }
}
