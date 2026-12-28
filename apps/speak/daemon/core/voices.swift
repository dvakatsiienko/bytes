// each engine's chunk, from its render to the player
import Foundation

@MainActor
final class Voices: ChunkVoices {
    private let player: Player
    private let keys: Keys
    private let servers: [Engine: KokoroServer]
    private let loudness: VoiceLoudness
    private let engines: [Engine: any VoiceEngine]
    // how long a cloud voice may say nothing in the middle of a chunk while nothing plays. a slow line sends its next piece
    // sooner; a dead one was silent for the request's own minute
    private let stall: Duration
    private var cache = SoundCache()
    // asked before its turn: the next chunk, whose wait for the first sound (0.5–3 s on fish's free tier) then hides
    // behind the audio, or a local server's render of this one, while a cloud engine races its deadline
    private var ahead: [Engine: (text: String, key: SoundCache.Key?, apiKey: String?, pieces: Pieces)] = [:]

    init(_ parts: EngineParts, player: Player, keys: Keys, servers: [Engine: KokoroServer], loudness: VoiceLoudness, stall: Duration = FirstAudioWait.hang) {
        self.player = player
        self.keys = keys
        self.servers = servers
        self.loudness = loudness
        self.stall = stall
        engines = Dictionary(uniqueKeysWithValues: Engine.allCases.map { ($0, $0.type.init(parts)) })
    }

    func voices(of engine: Engine) -> [Voice] { engines[engine]?.voices() ?? [] }
    func hasKey(_ engine: Engine) -> Bool { keys[engine] != nil }
    func reloadKeys() { keys.reloadIfNeeded() }
    func reviveServer(of engine: Engine, isBroken: Bool) { Task { await servers[engine]?.revive(isBroken: isBroken) } }
    func serverIsAsked(_ engine: Engine) { servers[engine]?.isAsked() }
    func serverWasSilent(_ engine: Engine) { servers[engine]?.wasSilent() }
    func serverAnswered(_ engine: Engine, hasRendered: Bool) {
        servers[engine]?.answered()
        if hasRendered { servers[engine]?.rendered() }
    }

    func balances(_ settings: (Engine) -> EngineConfig) async -> [Engine: Balance] {
        await withTaskGroup(of: (Engine, Balance?).self) { group in
            for (id, engine) in engines {
                let key = keys[id], settings = settings(id)
                group.addTask { (id, await engine.balance(key: key, settings)) }
            }
            return await group.reduce(into: [:]) { $0[$1.0] = $1.1 }
        }
    }

    // a stream nobody reads ends by itself
    func dropAhead() { ahead = [:] }

    func openAhead(_ chunk: Chunk, with engine: Engine, settings: EngineConfig) {
        let key = SoundCache.Key(chunk, engine, settings)
        guard cache[key] == nil else { return }
        ahead[engine] = (try? engines[engine]?.render(chunk, settings, key: keys[engine])).map { (chunk.text, key, keys[engine], $0) }
    }

    func speak(_ chunk: Chunk, with engine: Engine, settings: @escaping () -> EngineConfig, deadline: Duration?, onMarks: @escaping ([Mark]) -> Void, onAudio: @escaping (_ isCached: Bool) -> Void) async throws {
        ahead = ahead.filter { $0.value.text == chunk.text }
        // the voice that is asked, whatever is saved while it speaks
        let asked = settings()
        let key = SoundCache.Key(chunk, engine, asked)
        // a voice changed since is asked anew
        let opened = ahead.removeValue(forKey: engine).flatMap { $0.key == key ? $0 : nil }
        let apiKey = opened == nil ? keys[engine] : opened?.apiKey
        if let sound = cache[key] {
            let pieces = Pieces { line in
                sound.forEach { line.yield($0) }
                line.finish()
            }
            try await play(pieces, of: chunk, into: player, settings: settings, deadline: deadline, onMarks: onMarks) { onAudio(true) }
        } else if let pieces = try opened?.pieces ?? engines[engine]?.render(chunk, asked, key: apiKey) {
            do {
                // with no deadline there is no other voice to go on, so its line is waited for
                let sound = try await play(pieces, of: chunk, into: player, settings: settings, deadline: deadline, stall: engine.isCloud && deadline != nil ? stall : nil, onMarks: onMarks) { onAudio(false) }
                cache.keep(sound, as: key)
                loudness.rendered(sound, by: engine, chunk.lang, asked)
                keys.wasAccepted(engine)
            } catch let refusal as EngineError where refusal.isOfKey {
                guard apiKey == keys[engine] else { throw EngineError.oldKey }
                if case .status(401) = refusal { keys.wasRefused(engine) }
                throw refusal
            }
        }
    }
}
