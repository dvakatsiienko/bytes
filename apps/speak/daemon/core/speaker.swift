// runs one read: each chunk through its candidates, onto the player. the engines, the player and the pill are handed in
import Foundation

// the engines, as a read hears them
@MainActor
protocol ChunkVoices: AnyObject {
    // returns once the chunk is played or on its way to the player; `onAudio` once, at its first sound, told whether the
    // engine was asked for it or it was kept from before
    func speak(_ chunk: Chunk, with engine: Engine, settings: @escaping () -> EngineConfig, deadline: Duration?, onMarks: @escaping ([Mark]) -> Void, onAudio: @escaping (_ isCached: Bool) -> Void) async throws
    func openAhead(_ chunk: Chunk, with engine: Engine, settings: EngineConfig)
    // what was asked ahead and not used yet
    func dropAhead()
    func hasKey(_ engine: Engine) -> Bool
    // those missing, and those a provider refused
    func reloadKeys()
    func balances(_ settings: (Engine) -> EngineConfig) async -> [Engine: Balance]
    // a down server: started again until it answers. a broken one answers and renders nothing
    func reviveServer(of engine: Engine, isBroken: Bool)
    // a local server's asks, and which it answered: three silent ones in a row may be a stuck one
    func serverIsAsked(_ engine: Engine)
    func serverWasSilent(_ engine: Engine)
    func serverAnswered(_ engine: Engine, hasRendered: Bool)
}

@MainActor
protocol SpeechPill: AnyObject {
    // a read that begins shows it; one that ends takes it along, unless stick holds it
    func follow(_ playback: Playback)
    // gone whatever it showed, unless stick holds it
    func leave()
    // a line in its own voice where the sentence stands, until the next one or the read's end
    func noticed(_ notice: PillModel.Notice)
    // a chunk handed to the player, its sound starting at `start` seconds into the read at 1×
    func queues(_ text: String, from start: Double)
    // the engine whose sound is heard now: the pill's speed is its own
    func heard(_ engine: Engine)
    // a spoken word, lit once the sound reaches `start` seconds into the read at 1×
    func lights(_ word: PillModel.Word, at start: Double)
}

@MainActor
final class Speaker: ReadTarget {
    private let player: Player
    private let voices: any ChunkVoices
    private let pill: any SpeechPill
    private let saved: () -> Config
    private let loudness: VoiceLoudness
    private let toChunks: (String, Engine?) -> [Chunk]
    private let onRead: (ReadRecord) -> Void
    private let onPlay: (Playback) -> Void
    private let write: (String) -> Void
    // the read that plays, unless it is a preview or a one-shot
    private var tally: ReadTally?
    // engine → when it may be tried again; a failure costs its time once, then nothing until the reset
    private var skipUntil: [Engine: Date] = [:]
    // a local server's breaks in a row; a sentence it spoke or refused starts again
    private var breaks: [Engine: Int] = [:]
    // up, and renders nothing, with no restart on its way
    private var cannotRead: Set<Engine> = []
    // the silence before each sentence of this read another voice covered
    private var covered: [Duration] = []
    private var restarts = 0
    private let hang: Duration
    // cleared by the engine's next success, so a monthly reset heals itself
    private var outOfQuota: [Engine: QuotaHold] = [:]
    private var quotaProbedAt: Date?
    private var probes = 0
    private(set) var playback = Playback.idle
    private(set) var order = 0
    private var job: Task<Void, Never>?
    // numbers each read: a log line and an ended read name theirs, so two at once show, and an old one ends nothing
    private var reads = 0
    // a preview's unsaved card settings, in force for that one job
    private var draft: (engine: Engine, settings: EngineConfig)?

    private func settings(_ engine: Engine) -> EngineConfig { draft.flatMap { $0.engine == engine ? $0.settings : nil } ?? saved()[engine] }

    // and how loud this voice plays: every voice alike. the volume comes after the limiter, or a pushed voice would stay
    // louder than the rest once it is turned down
    private func settings(_ engine: Engine, for lang: Lang) -> EngineConfig {
        var settings = settings(engine)
        settings.gain = loudness.gain(of: engine, lang, settings)
        return settings
    }

    // the admin asks every few seconds: a status older than 10 min refreshes the quota behind this answer
    func health() -> [String: Health] {
        if quotaProbedAt.map({ Date().timeIntervalSince($0) > 600 }) ?? true { Task { await probeQuota() } }
        let stamp = { (date: Date) in ISO8601DateFormatter().string(from: date) }
        var result: [String: Health] = [:]
        for engine in Engine.allCases {
            let needsKey = engine.isCloud && !voices.hasKey(engine)
            let until = skipUntil[engine].flatMap { $0 > Date() ? $0 : nil }
            let hold = outOfQuota[engine].flatMap { $0.until > Date() ? $0 : nil }
            result[engine.rawValue] = needsKey ? Health(state: .noKey)
                : hold.map { Health(state: .noQuota, until: $0.until == $0.refills ? stamp($0.until) : nil, note: $0.note) }
                ?? until.map { Health(state: .benched, until: $0 == .distantFuture ? nil : stamp($0), note: cannotRead.contains(engine) ? "can't read right now" : nil) } ?? Health(state: .live)
        }
        return result
    }

    init(player: Player, voices: any ChunkVoices, pill: any SpeechPill, settings saved: @escaping () -> Config, loudness: VoiceLoudness, toChunks: @escaping (String, Engine?) -> [Chunk], onRead: @escaping (ReadRecord) -> Void = { _ in }, onPlay: @escaping (Playback) -> Void = { _ in }, hang: Duration = FirstAudioWait.hang, log write: @escaping (String) -> Void) {
        self.player = player
        self.voices = voices
        self.pill = pill
        self.saved = saved
        self.loudness = loudness
        self.toChunks = toChunks
        self.onRead = onRead
        self.onPlay = onPlay
        self.hang = hang
        self.write = write
    }

    // off until it answers, never by the clock
    func serverIsDown(of engine: Engine) { skipUntil[engine] = .distantFuture }
    // the refusal and the empty balance were the old key's
    func keyChanged(of engine: Engine) { (skipUntil[engine], outOfQuota[engine]) = (nil, nil) }
    func serverRestarted(of engine: Engine) {
        cannotRead.remove(engine)
        if isSpeaking { restarts += 1 }
    }
    func serverIsBroken(of engine: Engine) { cannotRead.insert(engine) }
    // the next sentence can use it
    func serverIsWarm(of engine: Engine) {
        skipUntil[engine] = nil
        breaks[engine] = nil
        cannotRead.remove(engine)
    }

    private func happened(_ event: PlaybackEvent, letters: Int = 0) {
        let before = playback
        playback = next(before, event)
        if case .began = event { player.readBegan(letters: letters) }
        if playback.isPaused != before.isPaused { playback.isPaused ? player.pause() : player.resume() }
        if playback != before {
            pill.follow(playback)
            onPlay(playback)
        }
    }

    func togglePause() { happened(.pausePressed) }

    @discardableResult
    func takeOrder() -> Int {
        order += 1
        return order
    }

    private func cut(_ outcome: ReadRecord.Outcome) {
        takeOrder()
        // what it was is known before the stop, and the file waits until after it
        let record = closed(outcome)
        if isSpeaking {
            write("read \(reads): stopped")
            tellCovered()
        }
        job?.cancel()
        voices.dropAhead()
        player.stop()
        draft = nil
        record.map(onRead)
    }

    // a preview ignores the bench: dima asked to hear this engine, so it is tried even when benched
    // answers the read's number
    func preview(_ text: String, with engine: Engine, settings: EngineConfig) -> Int {
        cut(.overtaken)
        draft = (engine, settings)
        return speak(toChunks(text, engine), only: engine, pressed: .now)
    }

    var isSpeaking: Bool { playback != .idle }
    // the read's progress for the page's meter, while one plays
    var heard: Double? { isSpeaking ? player.heardShare : nil }
    var isPaused: Bool { playback.isPaused }

    func silence() {
        cut(.stopped)
        isSpeaking ? happened(.stopped) : pill.leave()
    }

    func read(_ parts: [Chunk], from app: String?, pressed: ContinuousClock.Instant) {
        if isSpeaking { cut(.overtaken) } else { takeOrder() }
        tally = ReadTally(time: Date(), app: app, cuts: parts.map(\.cuts).reduce(CutCount(), +))
        speak(parts, only: nil, pressed: pressed)
        voices.reloadKeys()
    }

    // the control socket's read: whatever sounds is cut, and no key is looked for
    func readGiven(_ parts: [Chunk]) {
        cut(.overtaken)
        tally = ReadTally(time: Date(), app: nil, cuts: parts.map(\.cuts).reduce(CutCount(), +))
        speak(parts, only: nil, pressed: .now)
    }

    private func tellCovered() {
        defer { (covered, restarts) = ([], 0) }
        guard !covered.isEmpty || restarts > 0 else { return }
        let count = covered.count == 1 ? "1 sentence" : "\(covered.count) sentences"
        let silences = covered.isEmpty ? "" : ", silence before each \(covered.map(milliseconds).joined(separator: ", "))"
        write("read \(reads): \(count) covered\(silences)\(restarts > 0 ? ", kokoro's server restarted \(restarts)×" : "")")
    }

    private func closed(_ outcome: ReadRecord.Outcome) -> ReadRecord? {
        defer { tally = nil }
        return tally?.record(outcome, heard: player.played.heard, position: player.played.position, sound: player.sound, dropped: player.dropped)
    }

    // the providers' balance calls cost nothing: a card shows the real quota before a press finds it, and an empty
    // engine sits benched until its refill instead of spending ~1 s of every press on a refusal
    func probeQuota() async {
        quotaProbedAt = Date()
        probes += 1
        let mine = probes, known = outOfQuota
        let balances = await voices.balances(settings)
        guard mine == probes else { return }
        // an answer asked for before a refusal, or before the engine spoke again, says nothing of it
        for (engine, balance) in balances where outOfQuota[engine] == known[engine] {
            let before = outOfQuota[engine]
            let hold = after(balance, before, now: Date())
            outOfQuota[engine] = hold
            if balance.empty != nil || hold == nil && before != nil { skipUntil[engine] = hold?.until }
        }
    }

    @discardableResult
    func speak(_ parts: [Chunk], only: Engine?, pressed: ContinuousClock.Instant) -> Int {
        reads += 1
        let read = reads
        loudness.readBegins()
        happened(.began(read), letters: parts.filter { !$0.isCodeBlock }.reduce(0) { $0 + $1.text.count })
        job = Task {
            var isFirst = true
            // the engine the pill last said reads in the chain's first one's place
            var toldFellThrough: Engine?
            var toldCannotRead = false
            // each language's own: a cloud engine that missed its first chunk's budget never takes over mid-read
            var leads: [Lang: Engine] = [:]
            // a lead that answered itself: one heard from before alone may still hang
            var proven: [Lang: Engine] = [:]
            // the voice that reads the rest of a sentence the local server was late on; the lead stays the server's
            var cover: Engine?
            // who reads while a language's lead, the local server, is down
            var standIns: [Lang: Engine] = [:]
            // the piece before was a cover's: the sentence's later pieces are not counted again
            var hasCovered = false
            // sentences in a row the sound output would not start for: no next voice would be heard either
            var unheard = 0
            // a preview asks an engine benched before it began
            let ignored = only == nil ? [:] : skipUntil
            let benched = { self.skipUntil.filter { ignored[$0.key] != $0.value } }
            for (index, chunk) in parts.enumerated() {
                // a stopped read ends here
                if Task.isCancelled { return }
                let part = "read \(read): chunk \(index + 1)/\(parts.count)"
                if chunk.isCodeBlock {
                    // told once the sound before it is heard, before the next chunk is asked for
                    await player.drained()
                    if Task.isCancelled { return }
                    write("\(part): a code block, skipped")
                    pill.noticed(.codeBlock)
                    continue
                }
                let count = chunk.text.split(whereSeparator: \.isWhitespace).count
                write(parts[..<index].allSatisfy(\.isCodeBlock) ? "\(part) (\(count) \(count == 1 ? "word" : "words"))" : part)
                let start = player.sound
                tally?.began(chunk.text, start: start)
                pill.queues(chunk.text, from: start)
                // beside chunk 1's ask, never in front of it: started here, the output held the ask ~57 ms (the warm
                // probe, 1 Dec); the next turn of main runs once the ask is out. a read already over starts nothing
                if isFirst { Task { if self.reads == read, self.isSpeaking { self.player.warm() } } }
                let lights = { (marks: [Mark]) in
                    for mark in marks { if let word = PillModel.word(mark, in: chunk) { self.pill.lights(word, at: start + mark.seconds) } }
                }
                if !chunk.isRestOfSentence { cover = nil }
                let lead = leads[chunk.lang]
                let isDown = { (engine: Engine) in (benched()[engine] ?? .distantPast) > Date() }
                let standIn = lead.map(isDown) == true ? standIns[chunk.lang] : nil
                let trusted = cover ?? standIn ?? proven[chunk.lang]
                let engines = candidates(chain: saved().chain, lang: chunk.lang, only: only, benched: benched(), lead: cover ?? standIn ?? lead, now: Date())
                let able = engines.filter { !$0.isCloud || voices.hasKey($0) }
                if let server = rendersAhead(engines, lead: trusted, isPlaying: player.isPlaying) {
                    voices.openAhead(chunk, with: server, settings: settings(server, for: chunk.lang))
                }
                let firstAudioMs = firstAudioMs(saved().firstAudioMs, for: chunk.lang)
                let newBudget = { firstAudioBudgetEnds(isPlaying: self.player.isPlaying, firstAudioMs: firstAudioMs, now: .now) }
                var budgetEnds = newBudget()
                // the local server this chunk was taken from, not down: whoever reads it covers for it
                var missed: Engine?
                let server = lead?.facts.isLocalServer == true ? lead : nil
                let covers = { (engine: Engine) in (server ?? (lead == nil ? missed : nil)).flatMap { $0 == engine || isDown($0) ? nil : $0 } }
                var line = engines
                var slow: Set<Engine> = []
                var isLastResort = false
                // since when a server that broke has been asked: its second ask gets what is left of its wait
                var askedFirst: ContinuousClock.Instant?
                while true {
                    if line.isEmpty, !isLastResort {
                        isLastResort = true
                        line = lastResorts(chain: saved().chain, lang: chunk.lang, only: only, after: engines, slow: slow)
                    }
                    guard !line.isEmpty else { break }
                    let engine = line.removeFirst()
                    var isHeard = false
                    // a sound kept from before says nothing of the engine's health
                    var wasAsked = true
                    var deadline: Duration?
                    if !isLastResort {
                        switch firstAudioWait(for: engine, among: able, lead: trusted, firstAudioMs: firstAudioMs, budgetEnds: budgetEnds, now: .now, hang: hang) {
                        case .skip: continue
                        case .asLongAsItTakes: deadline = nil
                        case .atMost(let wait): deadline = wait
                        }
                    }
                    if engine.facts.isLocalServer, let wait = deadline, let askedFirst, !player.isPlaying {
                        deadline = wait - (.now - max(askedFirst, player.quietSince ?? askedFirst))
                        if deadline! <= .zero { continue }
                    }
                    let asked = ContinuousClock.now
                    if engine.facts.isLocalServer, only == nil { voices.serverIsAsked(engine) }
                    let stopped = { if isHeard { self.write("\(part) → \(engine.rawValue), stopped") } }
                    do {
                        try await voices.speak(chunk, with: engine, settings: { self.settings(engine, for: chunk.lang) }, deadline: deadline, onMarks: lights) { isCached in
                            let silence = isFirst ? .now - pressed : self.player.silence
                            if isFirst { self.write("first audio: \(engine.rawValue) \(elapsed(pressed))\(isCached ? ", kept" : "")") }
                            if !isHeard { self.player.chunkBegan(letters: chunk.text.count, from: start) }
                            self.pill.heard(engine)
                            // the chain's own first voice out of quota: the pill says who reads instead, once per voice
                            if let first = self.saved().chain[chunk.lang]?.first, first != engine, only == nil, toldFellThrough != engine,
                               self.outOfQuota[first].map({ $0.until > Date() }) == true {
                                self.pill.noticed(.fellThrough(from: first, to: engine))
                                toldFellThrough = engine
                            // one line at a time: due on the same sentence, this one waits for the next
                            } else if only == nil, !toldCannotRead, let broken = self.saved().chain[chunk.lang]?.prefix(while: { $0 != engine }).first(where: { self.cannotRead.contains($0) && $0.speaks(chunk.lang) }) {
                                self.pill.noticed(.cannotRead(broken, to: engine))
                                toldCannotRead = true
                            }
                            isFirst = false
                            isHeard = true
                            unheard = 0
                            wasAsked = !isCached
                            self.tally?.heard(engine)
                            let server = covers(engine)
                            let isCover = engine != lead && (lead?.facts.isLocalServer == true || server != nil)
                            if isCover, !chunk.isRestOfSentence || !hasCovered { self.covered.append(silence) }
                            hasCovered = isCover
                            if parts.indices.contains(index + 1) { self.openAhead(parts[index + 1], with: engine, of: chunk.lang, coveringFor: server, only: only, benched: benched(), leads: leads) }
                        }
                        // a voice may return normally from a stop
                        if Task.isCancelled { return stopped() }
                        if wasAsked {
                            outOfQuota[engine] = nil
                            breaks[engine] = nil
                            // a preview speaks for no read, good or bad
                            if only == nil { cannotRead.remove(engine) }
                            if engine.facts.isLocalServer { voices.serverAnswered(engine, hasRendered: only == nil) }
                        }
                        if isHeard, wasAsked, only != nil || engine.facts.isLocalServer { skipUntil[engine] = nil }
                        // a cloud voice with nothing to say, «…», leads nothing
                        if let server = covers(engine) {
                            cover = engine
                            leads[chunk.lang] = server
                        } else if let server, server != engine {
                            standIns[chunk.lang] = engine
                        // the mac's voice reads a ukrainian or russian chunk the good one missed, and leads no other
                        } else if engine.isCloud ? isHeard : chunk.lang == .en {
                            if let lead, lead != engine { write("voice switch: \(lead.rawValue) → \(engine.rawValue) mid-read") }
                            leads[chunk.lang] = engine
                            if wasAsked { proven[chunk.lang] = engine } else if proven[chunk.lang] != engine { proven[chunk.lang] = nil }
                        }
                        if isHeard { write("\(part) → \(engine.rawValue)") }
                        break
                    } catch {
                        if Task.isCancelled { return stopped() }
                        if isHeard { write("\(part) → \(engine.rawValue), cut off") }
                        // a stream cut off by its own deadline can say «cancelled»: the read goes on
                        let error = error is CancellationError ? EngineError.timeout : error
                        if case EngineError.noOutput = error {
                            write("\(part): the sound output did not start")
                            if engine.facts.isLocalServer { voices.serverAnswered(engine, hasRendered: false) }
                            // a sentence cut in pieces is one
                            if !chunk.isRestOfSentence || unheard == 0 { unheard += 1 }
                            break
                        }
                        let decision = handle(error, from: engine, isPreview: only != nil)
                        // a chunk that was heard is never read again by the next engine
                        if isHeard { break }
                        // its new key was not asked yet
                        if case EngineError.oldKey = error { line.insert(engine, at: 0) }
                        if engine.facts.isLocalServer {
                            if decision.asksAgain, askedFirst == nil {
                                askedFirst = asked
                                line.insert(engine, at: 0)
                            }
                            missed = decision.isDown ? nil : engine
                            if deadline != nil, serverFailure(error) == .slow { slow.insert(engine) }
                        }
                        // a wait that was never the cloud's budget takes none of it and gives none back
                        if chunk.lang == .en ? !isOnBudget(engine, lead: trusted) : !engine.isCloud {
                            budgetEnds = budgetEnds.map { $0 + (.now - asked) } ?? newBudget()
                        } else if budgetEnds == nil {
                            budgetEnds = player.quietSince.map { $0 + .milliseconds(firstAudioMs) }
                        }
                    }
                }
                tally?.ended(end: player.sound)
                player.chunkEnded(letters: chunk.text.count)
                // one may be an output that changes; two, and the rest would be asked for nobody
                if unheard == 2 { break }
            }
            await player.drained()
            if !Task.isCancelled {
                closed(.finished).map(onRead)
                write("read \(read): ended")
                tellCovered()
                draft = nil
                // what was asked ahead and never played is for no one
                voices.dropAhead()
                player.idle()
                happened(.ended(read))
            }
        }
        return read
    }

    // the chunk after the one that sounds: a streaming engine's own, only where it goes first on it too. a cover asks for
    // the rest of its sentence alone; past it the server it covers for is asked, while the cover plays. in another
    // language, that one's lead is asked
    private func openAhead(_ chunk: Chunk, with engine: Engine, of lang: Lang, coveringFor server: Engine?, only: Engine?, benched: [Engine: Date], leads: [Lang: Engine]) {
        guard !chunk.isCodeBlock else { return }
        let mine = chunk.lang != lang ? nil : chunk.isRestOfSentence ? engine : server ?? engine
        let first = candidates(chain: saved().chain, lang: chunk.lang, only: only, benched: benched, lead: mine ?? leads[chunk.lang], now: Date()).first
        guard let first, first == mine ?? first, first.facts.streams || engine.facts.streams && first.facts.isLocalServer || first == server else { return }
        voices.openAhead(chunk, with: first, settings: settings(first, for: chunk.lang))
    }

    private func handle(_ error: Error, from engine: Engine, isPreview: Bool) -> BenchDecision {
        if engine.facts.isLocalServer, !isPreview {
            let failure = serverFailure(error)
            if failure == .broke { breaks[engine, default: 0] += 1 }
            if failure == .refusedText { breaks[engine] = nil }
            failure == .slow ? voices.serverWasSilent(engine) : voices.serverAnswered(engine, hasRendered: false)
        }
        // a preview's failure takes nothing from the reads after it
        let decision = bench(for: error, from: engine, breaks: isPreview ? 1 : breaks[engine] ?? 1)
        if let seconds = decision.seconds { skipUntil[engine] = Date().addingTimeInterval(seconds) }
        if let message = decision.quota {
            outOfQuota[engine] = refused(message, now: Date())
            // the refusal knows no refill date; the probe does, and benches the engine until then instead of for an hour
            Task { await probeQuota() }
        }
        if decision.isDown {
            if !isPreview { serverIsDown(of: engine) }
            // off the hot path
            voices.reviveServer(of: engine, isBroken: !isPreview && serverFailure(error) == .broke)
        }
        write("\(engine.rawValue) skipped: \(error)\(decision.isDown ? ", off until its server answers" : decision.seconds.map { ", off for \(Int($0)) s" } ?? "")")
        if case EngineError.status(let code) = error, let note = engine.type.refusalNote(status: code, model: settings(engine).model) { write(note) }
        return decision
    }
}
