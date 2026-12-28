// the kokoro server's life: started when nothing answers and asked for one word, started again when it is down, stopped
// first when it is stuck. the process and the calls are handed in
import Foundation

@MainActor
protocol LocalServer: AnyObject {
    var isRunning: Bool { get }
    func start(with environment: [String: String]) throws
    // how it is started; a server an older daemon left runs with the same words
    var command: [String] { get }
    // the process that listens on kokoro's port, whoever started it
    var listener: Int32? { get }
    // nil once it is gone, or is not this user's
    func command(of pid: Int32) -> [String]?
    func cpuSeconds(of pid: Int32) -> Double?
    func end(_ pid: Int32, isForced: Bool)
}

@MainActor
final class KokoroServer {
    private let server: any LocalServer
    private let net: any Net
    private let settings: () -> EngineConfig
    private let mayStart: Bool
    private let pause: Duration
    // between two tries at a down server, doubled up to thirty times it
    private let retry: Duration
    // between the two looks at a silent one
    private let look: Duration
    private let write: (String) -> Void
    // a finished warm-up
    var onWarm: () -> Void = {}
    // it is down, and tried until it answers
    var onDown: () -> Void = {}
    // a down one was started again
    var onRestart: () -> Void = {}
    // it answers and renders nothing, and gets no restart now
    var onBroken: () -> Void = {}
    private var isWarming = false
    private var isReviving = false
    // asks in a row it was silent on with its cpu at rest, and that cpu
    private var silent: (asks: Int, pid: Int32, cpu: Double)?
    private var isLooking = false
    private var stuckAt: ContinuousClock.Instant?
    // renders that failed in a row, its first words among them. a spell of them gets one restart and ends with a render
    private var failed = 0
    private var isSpellRestarted = false
    private var restartedAt: ContinuousClock.Instant?
    // the least time from any restart to one for a broken render
    private let apart: Duration

    init(_ server: any LocalServer, net: any Net, settings: @escaping () -> EngineConfig, mayStart: Bool, pause: Duration = .milliseconds(250), retry: Duration = .seconds(2), look: Duration = .seconds(10), apart: Duration = .seconds(60), log write: @escaping (String) -> Void) {
        self.server = server
        self.net = net
        self.settings = settings
        self.mayStart = mayStart
        self.pause = pause
        self.retry = retry
        self.look = look
        self.apart = apart
        self.write = write
    }

    // the one part that polls a down server: tried until it says its word, never given up by the clock
    func revive(isBroken: Bool = false) async {
        guard mayStart else { return }
        if isBroken { failed = max(failed, 3) }
        guard !isReviving else { return }
        isReviving = true
        defer { isReviving = false }
        var wait = retry
        await restartIfBroken()
        while await !warm() {
            try? await Task.sleep(for: wait)
            wait = min(wait * 2, retry * 30)
            await restartIfBroken()
        }
    }

    // the daemon's own start: tried a few times and then left, since a press that fails revives it
    func warmAtStart() async {
        for tried in 1...startTries {
            if await warm() || isReviving || !mayStart { return }
            if tried < startTries { try? await Task.sleep(for: retry * (1 << (tried - 1))) }
        }
        write("kokoro: not up after \(startTries) tries, left until a press asks for it")
    }

    // it said something: a spell of failed renders is over
    func rendered() { (failed, isSpellRestarted) = (0, false) }

    private func restartIfBroken() async {
        if isSpellRestarted, failed > 0 { return onBroken() }
        guard failed >= 3, let pid = server.listener else { return }
        if let restartedAt, .now - restartedAt < apart { return onBroken() }
        write("kokoro: \(failed) renders failed in a row — restarting its server, once")
        (isSpellRestarted, failed) = (true, 0)
        (stuckAt, restartedAt) = (.now, .now)
        if await stop(pid) { onDown() }
    }

    // an ask it was silent on for the whole wait. a busy server spends cpu while it is asked, a stuck one none: three in
    // a row at rest, and still at rest a look later, is stuck, whatever its health page says (FRM-774)
    func wasSilent() {
        guard mayStart, let pid = server.listener, let cpu = server.cpuSeconds(of: pid) else { return answered() }
        let isAtRest = silent.map { $0.pid == pid && cpu - $0.cpu < restingCpu } ?? false
        silent = (isAtRest ? silent!.asks + 1 : 1, pid, cpu)
        guard silent!.asks >= 3, !isLooking else { return }
        isLooking = true
        Task {
            try? await Task.sleep(for: look)
            isLooking = false
            await restartIfStuck(pid, since: cpu)
        }
    }

    // its cpu counts from here: what an idle one used since the last silence is no work
    func isAsked() {
        guard let pid = silent?.pid, let cpu = server.cpuSeconds(of: pid) else { return }
        silent?.cpu = cpu
    }

    func answered() { silent = nil }

    // `before` is that process's cpu as the look began: an ask meanwhile counts its own cpu from later
    private func restartIfStuck(_ pid: Int32, since before: Double) async {
        guard let silent, silent.asks >= 3, silent.pid == pid, server.listener == pid, let cpu = server.cpuSeconds(of: pid), cpu - before < restingCpu else { return }
        if let stuckAt, .now - stuckAt < .seconds(60) { return }
        stuckAt = .now
        self.silent = nil
        write("kokoro: stuck, \(silent.asks) asks unanswered and no cpu used — stopping its server")
        guard await stop(pid) else { return }
        onDown()
        await revive()
    }

    // only the process that listens on kokoro's port with the very words this daemon starts it with; looked at again
    // before each signal, since a pid may have gone to another program. a stuck one may not hear the first
    private func stop(_ pid: Int32) async -> Bool {
        for isForced in [false, true] {
            guard let command = server.command(of: pid) else { return true }
            guard command == server.command, server.listener == pid || isForced else {
                write("kokoro: process \(pid) on its port is not speak's, left alone")
                return false
            }
            server.end(pid, isForced: isForced)
            for _ in 0..<20 {
                if server.command(of: pid) == nil { return true }
                try? await Task.sleep(for: pause)
            }
        }
        write("kokoro: its server did not stop")
        return false
    }

    // whether it said its word. one warm-up at a time
    @discardableResult
    func warm() async -> Bool {
        guard !isWarming else { return false }
        isWarming = true
        defer { isWarming = false }
        if await isReady() {
            // it was warmed by the daemon it belongs to
            guard mayStart else { return true }
        } else {
            guard mayStart, await starts() else { return false }
        }
        // one word, so the model is loaded before a press asks for it
        isAsked()
        do {
            var word = try Kokoro.request("Ready.", settings())
            // its model may still load
            word.timeoutInterval = 20
            var (status, _) = try await net.whole(word)
            // a server an older x-speak started has no marks route; its reads go to the plain one
            if status == 404 { (status, _) = try await net.whole(Kokoro.plainRequest("Ready.", settings())) }
            guard status == 200 else { throw EngineError.status(status) }
        } catch {
            write("kokoro: its first word failed — \(error)")
            let failure = serverFailure(error)
            failure == .slow ? wasSilent() : answered()
            if failure == .broke { failed += 1 }
            return false
        }
        answered()
        rendered()
        onWarm()
        write("kokoro: warm")
        return true
    }

    // answers once it is up. one still loading is waited for again, never joined by a second
    private func starts() async -> Bool {
        isAsked()
        if !server.isRunning, server.listener == nil {
            do {
                try server.start(with: Kokoro.serverEnvironment)
                // the one before it failed them
                failed = 0
                if isReviving {
                    restartedAt = .now
                    write("kokoro: its server was down, started again")
                    onRestart()
                }
            } catch {
                write("kokoro: server did not start — \(error)")
                return false
            }
        }
        for _ in 0..<240 {
            if await isReady() { return true }
            guard server.isRunning || server.listener != nil else {
                write("kokoro: server exited before it answered")
                return false
            }
            try? await Task.sleep(for: pause)
        }
        write("kokoro: server not answering yet")
        wasSilent()
        return false
    }

    private func isReady() async -> Bool { (try? await net.whole(Kokoro.readyRequest()))?.status == 200 }
}

// 2, 4, 8 and 16 s apart, each up to a minute of waiting for its page
private let startTries = 5

// seconds of cpu a server at rest stays under between two looks: it used 0.01 in 5 s, one short render ~0.1 (22 Dec)
private let restingCpu = 0.05
