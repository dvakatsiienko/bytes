// a read's planted parts: its engines, its audio device, its pill, and every call in order
import Foundation

@MainActor
func settle() async {
    for _ in 0..<40 { await Task.yield() }
    try? await Task.sleep(for: .milliseconds(5))
    for _ in 0..<40 { await Task.yield() }
}

// what happened, in order; it outlives its stage, for a late call
@MainActor
final class Calls { var made: [String] = [] }

@MainActor
final class Stage {
    let log = Calls()
    var chain: [Engine] = [.kokoro, .system]
    // the ukrainian and the russian one
    var cyrillic: [Engine] = [.system]
    var budget = 900
    var volume = 100.0
    // kokoro's: heart is pushed by nothing, bella four times
    var voice = "af_heart"
    // the second hand a row moves; nil is the real one
    final class Hand { var passed: Double? }
    let hand = Hand()
    private(set) var records: [ReadRecord] = []
    let audio: PlantedAudio, voices: PlantedVoices, player: Player
    let pill: PlantedPill
    private(set) var speaker: Speaker!
    var calls: [String] {
        get { log.made }
        set { log.made = newValue }
    }

    init() {
        let log = log
        let call = { (call: String) in log.made.append(call) }
        audio = PlantedAudio(call)
        voices = PlantedVoices(call)
        let start = SuspendingClock.now
        player = Player(device: audio, settling: .zero, now: { [hand] in hand.passed.map { start + .milliseconds(Int($0 * 1000)) } ?? .now }, log: { call("«\($0)»") })
        voices.player = player
        let pill = PlantedPill(call)
        self.pill = pill
        speaker = Speaker(
            player: player, voices: voices, pill: pill,
            settings: { [weak self] in Stage.config(self?.chain ?? [], cyrillic: self?.cyrillic ?? [], self?.budget ?? 900, volume: self?.volume ?? 100, voice: self?.voice ?? "") }, loudness: VoiceLoudness(measured: ["kokoro/af_heart": 0, "kokoro/af_bella": 20 * log10(4)]), toChunks: { spokenChunks(of: $0, chain: $1.map(soloChain)) },
            onRead: { [weak self] in self?.records.append($0) }, onPlay: { [weak self] in self?.playFile?.follow($0) }, log: { call("«\($0)»") }
        )
    }
    // the play state's file, for the rows about it
    var playFile: PlayStateFile?

    // the lines that name a chunk's engine: asked for by the rows about them alone
    var namesEngines = false
    var namesEnds = false
    var transcript: String {
        calls.filter { namesEnds || !$0.hasPrefix("«read ") || !$0.hasSuffix(": ended»") }.filter { namesEngines || !$0.contains(" → ") || !$0.hasPrefix("«read ") }.joined(separator: " | ")
            .replacingOccurrences(of: "silence: ([3-9][0-9][0-9]|[0-9]{4,}) ms", with: "silence: LONG", options: .regularExpression)
            .replacingOccurrences(of: "[0-9]+ ms", with: "N ms", options: .regularExpression)
            .replacingOccurrences(of: "in ([5-9][0-9]|100) ", with: "in 100 ", options: .regularExpression)
            .replacingOccurrences(of: "in (8[0-9][0-9]|900)", with: "in 900", options: .regularExpression)
            .replacingOccurrences(of: "skipped: [^«»]*-1004[^«»]*, off", with: "skipped: URLError, off", options: .regularExpression)
    }

    static func config(_ chain: [Engine], cyrillic: [Engine] = [.system], _ budget: Int, volume: Double = 100, voice: String = "af_heart") -> Config {
        let names = { (chain: [Engine]) in chain.map { "\"\($0.rawValue)\"" }.joined(separator: ",") }
        return try! JSONDecoder().decode(Config.self, from: Data(#"{"chain":{"en":[\#(names(chain))],"uk":[\#(names(cyrillic))],"ru":[\#(names(cyrillic))]},"firstAudioMs":\#(budget),"volume":\#(volume),"engines":{"kokoro":{"voice":{"*":"\#(voice)"}}}}"#.utf8))
    }
    static func chunks(_ text: String) -> [Chunk] { text.split(separator: " ").map { Chunk(lang: .en, text: String($0)) } }
    func read(_ text: String) { read(Stage.chunks(text)) }
    func read(_ parts: [Chunk]) { speaker.read(parts, from: "com.example.app", pressed: .now); drop("reload keys") }
    func readThen(_ text: String, _ act: (Speaker) -> Void) async {
        read(text)
        await settle()
        act(speaker)
        drop("reload keys")
    }
    private func drop(_ call: String) { calls.removeAll { $0 == call } }
}

enum Step { case plays, after(Int), kept, waits, soundsLasting(Double, speed: Double = 1), fails(Error), failsMidChunk(Error), ignoresStop, sounds, saysNothing, failsLate(Error), failsWhenTold(Error), soundsOn, soundsIgnoringStop }

@MainActor
final class PlantedVoices: ChunkVoices {
    // the next answers of an engine, in order; past them it plays
    var script: [Engine: [Step]] = [:]
    var keyless: Set<Engine> = []
    var balance: [Engine: Balance] = [:]
    // how long the next balance calls take, in order
    var balanceWaits: [Duration] = []
    var player: Player?
    // the marks each sound brings
    var marks: [Mark] = []
    private var told: CheckedContinuation<Void, Never>?
    func tellToFail() {
        told?.resume()
        told = nil
    }
    private let call: (String) -> Void
    // runs as an ask goes out, before its answer's turn of main
    var onAsk: () -> Void = {}
    init(_ call: @escaping (String) -> Void) { self.call = call }

    func speak(_ chunk: Chunk, with engine: Engine, settings: @escaping () -> EngineConfig, deadline: Duration?, onMarks: @escaping ([Mark]) -> Void, onAudio: @escaping (_ isCached: Bool) -> Void) async throws {
        let wait = deadline.map { " in \($0.components.seconds * 1000 + $0.components.attoseconds / 1_000_000_000_000_000)" } ?? ""
        let gain = settings().gain == 1 ? "" : String(format: " gain %.2f", settings().gain)
        call("\(engine.rawValue) \(chunk.text)\(wait)\(gain)")
        let step = script[engine].flatMap { $0.first } ?? .plays
        if script[engine]?.isEmpty == false { script[engine]?.removeFirst() }
        onAsk()
        // a real engine's answer comes back on a later turn of main, never inside its ask
        await Task.yield()
        switch step {
        case .plays: onAudio(false)
        case .kept: onAudio(true)
        // ready that many ms after its ask, on no clock: a wait that is shorter runs out
        case .after(let ms):
            if let deadline, deadline < .milliseconds(ms) { throw EngineError.timeout }
            onAudio(false)
        case .fails(let error): throw error
        case .failsMidChunk(let error):
            onAudio(false)
            throw error
        case .sounds:
            try player?.schedule(SpeakerTest.pcm, EngineConfig())
            onAudio(false)
            if !marks.isEmpty { onMarks(marks) }
        case .soundsLasting(let seconds, let speed):
            var settings = EngineConfig()
            settings.speed = speed
            try player?.schedule(Data(count: Int(seconds * 48000)), settings)
            onAudio(false)
        case .failsLate(let error):
            try? await Task.sleep(for: .milliseconds(150))
            throw error
        case .failsWhenTold(let error):
            await withCheckedContinuation { told = $0 }
            throw error
        case .soundsOn:
            onAudio(false)
            try await Task.sleep(for: .seconds(60))
        case .soundsIgnoringStop:
            onAudio(false)
            try? await Task.sleep(for: .seconds(60))
        case .ignoresStop: try? await Task.sleep(for: .seconds(60))
        case .saysNothing: break
        case .waits: try await Task.sleep(for: .seconds(60))
        }
    }
    func openAhead(_ chunk: Chunk, with engine: Engine, settings: EngineConfig) { call("ahead \(engine.rawValue) \(chunk.text)") }
    func dropAhead() { call("drop ahead") }
    func hasKey(_ engine: Engine) -> Bool { !keyless.contains(engine) }
    func reloadKeys() { call("reload keys") }
    func balances(_ settings: (Engine) -> EngineConfig) async -> [Engine: Balance] {
        call("balances")
        let asked = balance
        if !balanceWaits.isEmpty { try? await Task.sleep(for: balanceWaits.removeFirst()) }
        return asked
    }
    func reviveServer(of engine: Engine, isBroken: Bool) { call("revive \(engine.rawValue)") }
    // each ask of a local server it was silent on, or answered
    private(set) var silences: [Bool] = []
    func serverIsAsked(_ engine: Engine) {}
    func serverWasSilent(_ engine: Engine) { silences.append(true) }
    func serverAnswered(_ engine: Engine, hasRendered: Bool) { silences.append(false) }
}

@MainActor
final class PlantedAudio: AudioDevice {
    private(set) var isRunning = false
    private(set) var isPlaying = false
    var refuses = false
    var onGone: (String) -> Void = { _ in }
    private var ends: [@MainActor () -> Void] = []
    private let call: (String) -> Void
    init(_ call: @escaping (String) -> Void) { self.call = call }

    func start() throws {
        call("start")
        if refuses { throw EngineError.timeout }
        isRunning = true
    }
    func play() { call("play"); isPlaying = true }
    func pause() { call("pause"); isPlaying = false }
    func stop() { call("stop"); isPlaying = false }
    func rest() { call("rest"); isRunning = false; isPlaying = false }
    func release() { call("release"); isRunning = false; isPlaying = false }
    func setSpeed(_ speed: Double) { call("speed \(speed)") }
    func schedule(_ pcm: Data, gain: Double, whenOver: @escaping @MainActor () -> Void) {
        call("sound" + (gain == 1 ? "" : " gain \(gain)"))
        ends.append(whenOver)
    }
    func endsNext() { if !ends.isEmpty { ends.removeFirst()() } }
}

@MainActor
final class PlantedPill: SpeechPill {
    private let call: (String) -> Void
    init(_ call: @escaping (String) -> Void) { self.call = call }
    func follow(_ playback: Playback) { call("pill \(playback.read.map(String.init) ?? "-")\(playback.isPaused ? " paused" : "")") }
    func leave() { call("leave") }
    func noticed(_ notice: PillModel.Notice) { call("pill: \(notice.line)") }
    private(set) var queued: [String] = []
    func queues(_ text: String, from start: Double) { queued.append("\(text) @\(String(format: "%.5f", start))") }
    func heard(_ engine: Engine) {}
    private(set) var lit: [String] = []
    func lights(_ word: PillModel.Word, at start: Double) { lit.append("\(word.text) @\(String(format: "%.5f", start))") }
}
