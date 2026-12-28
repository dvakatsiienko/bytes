// every engine over a planted net: what it asks, what it renders, what is left at its provider. nothing here reaches a provider
import Foundation

@MainActor
enum EnginesTest {
    static func failures() async -> Int {
        await requestFailures() + renderFailures() + SpeechifyTest.failures() + ElevenLabsTest.failures() + balanceFailures() + holdFailures() + playFailures() + cacheFailures() + voicesFailures() + bestInstalledFailures()
    }

    static func engine(_ id: Engine, _ net: any Net) -> any VoiceEngine { id.type.init(EngineParts(net: net, mac: PlantedMac())) }

    static func requestFailures() async -> Int {
        let asked = { (id: Engine, lang: Lang, settings: EngineConfig, key: String?) async -> String in
            let net = PlantedNet()
            do {
                for try await _ in try engine(id, net).render(Chunk(lang: lang, text: "Hi"), settings, key: key) {}
            } catch {
                if net.asked.isEmpty { return "\(error)" }
            }
            return net.asked.joined()
        }
        let named = EngineConfig(voice: ["en": "jess", "*": "any"])
        var other = named
        other.model = "other"
        var rows: [(name: String, got: String, want: String)] = []
        rows.append(("elevenlabs", await asked(.elevenlabs, .en, named, "k"), #"POST https://api.elevenlabs.io/v1/text-to-speech/jess/stream/with-timestamps?output_format=pcm_24000 xi-api-key=k {"language_code":"en","model_id":"eleven_v4_turbo","text":"Hi"}"#))
        rows.append(("elevenlabs, another language and model", await asked(.elevenlabs, .uk, other, "k"), #"POST https://api.elevenlabs.io/v1/text-to-speech/any/stream/with-timestamps?output_format=pcm_24000 xi-api-key=k {"language_code":"uk","model_id":"other","text":"Hi"}"#))
        rows.append(("elevenlabs, no voice", await asked(.elevenlabs, .en, EngineConfig(), "k"), "noVoice"))
        rows.append(("fish", await asked(.fish, .ru, named, "k"), #"POST https://api.fish.audio/v1/tts authorization=Bearer k model=s2.1-pro-free {"format":"pcm","latency":"balanced","reference_id":"any","sample_rate":24000,"text":"Hi"}"#))
        rows.append(("fish, another model", await asked(.fish, .ru, other, "k"), #"POST https://api.fish.audio/v1/tts authorization=Bearer k model=other {"format":"pcm","latency":"balanced","reference_id":"any","sample_rate":24000,"text":"Hi"}"#))
        rows.append(("fish, no voice", await asked(.fish, .en, EngineConfig(), "k"), "noVoice"))
        rows.append(("kokoro, its own voice", await asked(.kokoro, .en, EngineConfig(), nil), #"POST http://127.0.0.1:7385/v1/audio/speech/marks {"input":"Hi","model":"mlx-community/Kokoro-82M-bf16","voice":"af_heart"}"#))
        rows.append(("kokoro, named", await asked(.kokoro, .en, named, nil), #"POST http://127.0.0.1:7385/v1/audio/speech/marks {"input":"Hi","model":"mlx-community/Kokoro-82M-bf16","voice":"jess"}"#))
        rows.append(("the mac voice", await asked(.system, .en, named, nil), ""))
        for id in Engine.allCases where id.isCloud { rows.append(("\(id), no key", await asked(id, .en, named, nil), "noKey")) }
        return check("engine request", rows)
    }

    static func renderFailures() async -> Int {
        let render = { (id: Engine, net: PlantedNet) async -> String in
            var got: [String] = []
            do {
                for try await piece in try engine(id, net).render(Chunk(lang: .en, text: "Hi"), EngineConfig(voice: ["*": "v"]), key: "k") {
                    got.append("\(piece.pcm.map(String.init).joined(separator: "."))\(piece.marks.isEmpty ? "" : " \(piece.marks)")")
                }
            } catch {
                got.append("\(error)")
            }
            return got.joined(separator: " | ")
        }
        let net = { (body: [Data], status: Int) in PlantedNet(status: status, body: body) }
        var rows: [(name: String, got: String, want: String)] = []
        // the pieces as they come; speechify's answer and marks are its own file's
        for id in Engine.allCases where id != .speechify {
            let body = id == .kokoro ? [kokoroLine([1, 2]), kokoroLine([3, 4])]
                : id == .elevenlabs ? [Data(#"{"audio_base64":"AQI="}"#.utf8 + [10]), Data(#"{"audio_base64":"AwQ="}"#.utf8 + [10])] : [Data([1, 2]), Data([3, 4])]
            let want = id == .system ? "7.7" : id.facts.streams ? "1.2 | 3.4" : "1.2.3.4"
            rows.append(("\(id) renders", await render(id, net(body, 200)), want))
            if id != .system { rows.append(("\(id) refuses", await render(id, net([Data("no".utf8)], 503)), "status(503)")) }
        }
        rows.append(("a sample cut between two pieces", await render(.fish, net([Data([1, 2, 3]), Data([4, 5])], 200)), "1.2 | 3.4"))
        rows.append(("a piece of half a sample", await render(.fish, net([Data([1]), Data([2, 3, 4])], 200)), "1.2.3.4"))
        rows.append(("a quota refusal, in pieces", await render(.elevenlabs, net([Data(#"{"detail":{"status":"quota_exc"#.utf8), Data(#"eeded","message":"14 left"}}"#.utf8)], 401)), #"quota("14 left")"#))
        rows.append(("a refusal that never ends is cut", await render(.elevenlabs, net([Data(repeating: 32, count: 5000), Data(#"{"detail":{"status":"quota_exceeded"}}"#.utf8)], 500)), "status(500)"))
        rows.append(("a stream that breaks off", await render(.fish, PlantedNet(body: [Data([1, 2])], breaks: EngineError.status(0))), "1.2 | \(EngineError.status(0))"))
        let marked = { (words: String) in "\((try? kokoroAnswer(kokoroLine([1, 2], words: words), of: "Read 2 apples, read them."))?.marks.map { "\($0.range)@\($0.seconds)" } ?? ["refused"])" }
        rows.append(("kokoro's words are marked where they stand", marked(#"{"text":"Read","start":0},{"text":"apples","start":0.4}"#), #"["0..<4@0.0", "7..<13@0.4"]"#))
        rows.append(("kokoro's word spelled otherwise gets no mark", marked(#"{"text":"Read","start":0},{"text":"two","start":0.2},{"text":"apples","start":0.4}"#), #"["0..<4@0.0", "7..<13@0.4"]"#))
        rows.append(("kokoro's word said twice is found after the one before", marked(#"{"text":"Read","start":0},{"text":"read","start":0.8}"#), #"["0..<4@0.0", "15..<19@0.8"]"#))
        let spoken = { (text: String, words: [String]) in
            let line = kokoroLine([1, 2], words: words.enumerated().map { #"{"text":"\#($1)","start":\#($0)}"# }.joined(separator: ","))
            return ((try? kokoroAnswer(line, of: text))?.marks ?? []).map { (text as NSString).substring(with: NSRange($0.range)) + "@\(Int($0.seconds))" }.joined(separator: " ")
        }
        rows.append(("kokoro's word spelled otherwise never lights a later one", spoken("Read 2 apples, then two pears.", ["Read", "two", "apples", "then", "two", "pears"]), "Read@0 apples@2 then@3 two@4 pears@5"))
        rows.append(("kokoro's «a» never stops inside a word", spoken("apples and a pear", ["apples", "and", "a", "pear"]), "apples@0 and@1 a@2 pear@3"))
        rows.append(("kokoro's word past three words on gets no mark", spoken("one two three four five", ["one", "five"]), "one@0"))
        let oldServer = { (plain: Int) async -> String in
            let net = KokoroOldServer(plain: plain)
            var got: [String] = []
            do {
                for try await piece in try engine(.kokoro, net).render(Chunk(lang: .en, text: "Hi"), EngineConfig(), key: nil) {
                    got.append("\(piece.pcm.map(String.init).joined(separator: ".")) marks \(piece.marks.count)")
                }
            } catch {
                got.append("\(error)")
            }
            return (net.asked + got).joined(separator: " | ")
        }
        rows.append(("a kokoro server with no marks route reads from the plain one, no word lit", await oldServer(200), "/v1/audio/speech/marks | /v1/audio/speech | 1.2 marks 0"))
        rows.append(("a kokoro server with neither route fails the chunk", await oldServer(500), "/v1/audio/speech/marks | /v1/audio/speech | status(500)"))
        rows.append(("kokoro at another rate has no sound", "\((try? kokoroAnswer(Data(#"{"pcm":"AQI=","rate":22050,"words":[]}"#.utf8), of: "Hi")).map { _ in "sound" } ?? "refused")", "refused"))
        return check("engine render", rows)
    }

    static func balanceFailures() async -> Int {
        let left = { (id: Engine, body: String, model: String?) async -> Balance? in
            var settings = EngineConfig()
            settings.model = model
            return await engine(id, PlantedNet(body: [Data(body.utf8)])).balance(key: "k", settings)
        }
        var asked: [(name: String, got: String, want: String)] = []
        for (id, want) in [(Engine.elevenlabs, "GET https://api.elevenlabs.io/v1/user/subscription xi-api-key=k"), (.fish, "GET https://api.fish.audio/wallet/self/api-credit authorization=Bearer k"), (.speechify, ""), (.kokoro, ""), (.system, "")] {
            for key in ["k", nil] {
                let net = PlantedNet(body: [Data("{}".utf8)])
                var paid = EngineConfig()
                paid.model = "s2.1-pro"
                _ = await engine(id, net).balance(key: key, paid)
                asked.append(("\(id)\(key == nil ? ", no key" : "")", net.asked.joined(), key == nil ? "" : want))
            }
        }
        let reset = Date(timeIntervalSince1970: 1_790_000_000)
        let day = reset.formatted(.dateTime.month(.abbreviated).day())
        return check("balance request", asked) + check("balance", [
            ("elevenlabs", await left(.elevenlabs, #"{"character_count":9000,"character_limit":10000,"next_character_count_reset_unix":1790000000}"#, nil), Balance(left: 1000, refills: reset)),
            ("elevenlabs under a sentence", await left(.elevenlabs, #"{"character_count":9901,"character_limit":10000,"next_character_count_reset_unix":1790000000}"#, nil), Balance(left: 99, refills: reset, empty: "99 of 10000 credits left, refills \(day)")),
            ("elevenlabs, 100 left", await left(.elevenlabs, #"{"character_count":9900,"character_limit":10000,"next_character_count_reset_unix":null}"#, nil), Balance(left: 100)),
            ("elevenlabs, no refill date hides nothing", await left(.elevenlabs, #"{"character_count":9100,"character_limit":10000,"next_character_count_reset_unix":null}"#, nil), Balance(left: 900)),
            ("elevenlabs, empty with no refill date", await left(.elevenlabs, #"{"character_count":10000,"character_limit":10000}"#, nil), Balance(left: 0, empty: "0 of 10000 credits left")),
            ("elevenlabs, a key that may not ask", await left(.elevenlabs, #"{"detail":{"status":"missing_permissions"}}"#, nil), nil),
            ("fish, the free model", await left(.fish, "{}", nil), Balance(left: .infinity)),
            ("fish, the free model by name", await left(.fish, "{}", "s2.1-pro-free"), Balance(left: .infinity)),
            ("fish, a paid one", await left(.fish, #"{"credit":"4.5"}"#, "s2.1-pro"), Balance(left: 4.5)),
            ("fish, a paid one, empty", await left(.fish, #"{"credit":"0"}"#, "s2.1-pro"), Balance(left: 0, empty: "api balance $0 — top up at fish.audio")),
            ("fish, no number", await left(.fish, #"{"credit":null}"#, "s2.1-pro"), nil),
            ("kokoro has none", await left(.kokoro, "{}", nil), nil),
            ("speechify, keyed, tells none", await left(.speechify, "{}", nil), nil),
        ])
    }

    static func holdFailures() -> Int {
        let now = Date(timeIntervalSince1970: 1_000_000), hour = now.addingTimeInterval(3600), month = now.addingTimeInterval(2_000_000)
        let refusal = refused("needs 203", now: now)
        let seen = after(Balance(left: 150, refills: month), refusal, now: now)
        return check("quota hold", [
            ("a refusal holds an hour", refusal, QuotaHold(note: "needs 203", until: hour)),
            ("the first balance after it lifts nothing", seen, QuotaHold(note: "needs 203", until: hour, left: 150, refills: month)),
            ("the same balance", after(Balance(left: 150, refills: month), seen, now: hour), seen),
            ("a smaller one", after(Balance(left: 120, refills: month), seen, now: hour), seen),
            ("a grown one lifts it", after(Balance(left: 151, refills: month), seen, now: now), nil),
            ("the refill passed: lifted", after(Balance(left: 150, refills: month), seen, now: month), nil),
            ("too little for a sentence holds until the refill", after(Balance(left: 14, refills: month, empty: "14 left"), seen, now: now), QuotaHold(note: "14 left", until: month, left: 14, refills: month)),
            ("too little, no refill date: an hour", after(Balance(left: 0, empty: "$0"), nil, now: now), QuotaHold(note: "$0", until: hour, left: 0)),
            ("an empty one that grew is lifted", after(Balance(left: 5), QuotaHold(note: "$0", until: hour, left: 0), now: now), nil),
            ("no hold, enough left", after(Balance(left: 900), nil, now: now), nil),
            ("a model that draws on no balance lifts it", after(Balance(left: .infinity), seen, now: now), nil),
        ])
    }

    static func playFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        let row = { (name: String, text: String, deadline: Duration?, act: @MainActor (Pieces.Continuation, PlantedAudio, Player) async throws -> Void, after: @MainActor (Task<Void, Error>, Pieces.Continuation) async -> Void, want: String) in
            let calls = Calls(), audio = PlantedAudio { calls.made.append($0) }
            let player = Player(device: audio, settling: .seconds(60), log: { _ in })
            let (pieces, line) = Pieces.makeStream()
            line.onTermination = { if case .cancelled = $0 { Task { @MainActor in calls.made.append("cancelled") } } }
            try? await act(line, audio, player)
            calls.made = []
            var gain = 1.0
            let task = Task {
                _ = try await play(pieces, of: Chunk(lang: .en, text: text), into: player, settings: { gain += 1; return EngineConfig(gain: gain) }, deadline: deadline) { calls.made.append("heard") }
            }
            // no row waits for good
            let limit = Task { try await Task.sleep(for: .seconds(1)); line.finish() }
            defer { limit.cancel() }
            await settle()
            await after(task, line)
            let end = await task.result
            await settle()
            if case .failure(let error) = end { calls.made.append("\(error)".contains("Cancellation") ? "stopped" : "\(error)") }
            rows.append((name, calls.made.filter { !["start", "play", "speed 1.0"].contains($0) }.joined(separator: " | "), want))
        }
        let pcm = Rendered(pcm: Data([1, 2])), nothing: @MainActor (Task<Void, Error>, Pieces.Continuation) async -> Void = { _, _ in }
        await row("two pieces", "Hi", nil, { line, _, _ in line.yield(pcm); line.yield(pcm); line.finish() }, nothing, "sound gain 2.0 | heard | sound gain 2.0")
        await row("an empty piece is no first sound", "Hi", nil, { line, _, _ in line.yield(Rendered(pcm: Data())); line.yield(pcm); line.finish() }, nothing, "sound gain 2.0 | heard")
        await row("no sound at all", "Hi", nil, { line, _, _ in line.finish() }, nothing, "noSound")
        await row("an empty answer whole", "Hi", .milliseconds(50), { line, _, _ in line.yield(Rendered(pcm: Data())); line.finish() }, nothing, "noSound")
        await row("no word to say is spoken", "…", nil, { line, _, _ in line.finish() }, nothing, "")
        await row("a refusal", "Hi", .seconds(5), { line, _, _ in line.finish(throwing: EngineError.status(500)) }, nothing, "status(500)")
        await row("broken off in the middle", "Hi", .seconds(5), { line, _, _ in line.yield(pcm); line.finish(throwing: EngineError.status(0)) }, nothing, "sound gain 2.0 | heard | status(0)")
        await row("late", "Hi", .milliseconds(30), { _, _, _ in }, nothing, "cancelled | timeout")
        await row("a piece after the deadline is never heard", "Hi", .milliseconds(30), { _, _, _ in }, { task, line in _ = await task.result; line.yield(pcm); await settle() }, "cancelled | timeout")
        await row("the deadline is the first sound's alone", "Hi", .milliseconds(40), { line, _, _ in line.yield(pcm) }, { _, line in
            try? await Task.sleep(for: .milliseconds(80))
            line.yield(pcm)
            line.finish()
        }, "sound gain 2.0 | heard | sound gain 2.0")
        await row("no deadline waits", "Hi", nil, { _, _, _ in }, { _, line in
            try? await Task.sleep(for: .milliseconds(60))
            line.yield(pcm)
            line.finish()
        }, "sound gain 2.0 | heard")
        await row("stopped before the first sound", "Hi", .seconds(5), { _, _, _ in }, { task, _ in task.cancel() }, "cancelled | stopped")
        await row("stopped in the middle: a piece that lands after it is never heard", "Hi", nil, { line, _, _ in line.yield(pcm) }, { task, line in task.cancel(); line.yield(pcm) }, "sound gain 2.0 | heard | cancelled | stopped")
        await row("stopped as a piece landed: it is never heard", "Hi", nil, { _, _, _ in }, { task, line in
            // the line ends when its reader goes, sooner or later
            line.onTermination = nil
            line.yield(pcm)
            task.cancel()
        }, "stopped")
        await row("stopped as the line ended with nothing", "Hi", nil, { _, _, _ in }, { task, line in line.finish(); task.cancel() }, "stopped")
        await row("stopped, though the line had ended", "Hi", nil, { _, _, _ in }, { task, line in task.cancel(); line.finish() }, "cancelled | stopped")
        // the wait runs from the moment nothing plays
        await row("under sound the deadline holds", "Hi", .milliseconds(30), { _, _, player in try player.schedule(Data([1, 2]), EngineConfig()) }, { _, line in
            try? await Task.sleep(for: .milliseconds(90))
            line.yield(pcm)
            line.finish()
        }, "sound gain 2.0 | heard")
        // pieces so many ms apart, then a line left open or ended, on a voice that may stall for 60 ms
        for (name, waits, ends, want) in [
            ("a line that goes silent in the middle is dead soon", [0], false, "1 sounds, stalled"),
            ("a slow one that lives is waited for", [0, 25, 25, 25, 25], true, "5 sounds, whole"),
        ] {
            let player = Player(device: EndingAudio(), settling: .seconds(60), log: { _ in })
            let (pieces, line) = Pieces.makeStream()
            let feed = Task {
                for wait in waits { try? await Task.sleep(for: .milliseconds(wait)); line.yield(pcm) }
                if ends { line.finish() }
            }
            // no row waits for good
            let limit = Task { try await Task.sleep(for: .seconds(1)); line.finish() }
            defer { limit.cancel() }
            var end = "whole"
            do { try await play(pieces, of: Chunk(lang: .en, text: "Hi"), into: player, settings: { EngineConfig() }, deadline: nil, stall: .milliseconds(60)) {} } catch { end = "\(error)" }
            await feed.value
            rows.append((name, "\(Int((player.sound * 24000).rounded())) sounds, \(end)", want))
        }
        for (name, deadline, want) in [
            ("a cloud voice gone silent hands over where another can read", Duration.seconds(1), "stalled"),
            ("the last of a chain is waited for", nil, "whole"),
        ] {
            let net = PlantedNet(body: [Data([1, 2])]), runner = PlantedRunner(), player = Player(device: EndingAudio(), settling: .seconds(60), log: { _ in })
            net.idles = .milliseconds(200)
            let keys = Keys(run: { try await runner.run($0) }, now: { runner.now }, log: { _ in })
            await keys.load()
            let voices = Voices(EngineParts(net: net, mac: PlantedMac()), player: player, keys: keys, servers: [:], loudness: VoiceLoudness(measured: [:]), stall: .milliseconds(60))
            var end = "whole"
            do { try await voices.speak(Chunk(lang: .en, text: "Hi"), with: .fish, settings: { EngineConfig(voice: ["*": "v"]) }, deadline: deadline, onMarks: { _ in }) { _ in } } catch { end = "\(error)" }
            rows.append((name, end, want))
        }
        return check("play", rows) + (await seamFailures())
    }

    // a sentence cut at its comma: each side of the join keeps 150 ms of its quiet, as a whole sentence pauses there
    static func seamFailures() async -> Int {
        // s16le mono 24 kHz: quiet, then a tone, then quiet, in seconds
        let pcm = { (lead: Double, loud: Double, tail: Double) -> Data in
            var data = Data(count: Int(lead * 24000) * 2)
            for index in 0..<Int(loud * 24000) { withUnsafeBytes(of: Int16(index % 2 == 0 ? 8000 : -8000).littleEndian) { data.append(contentsOf: $0) } }
            data.append(Data(count: Int(tail * 24000) * 2))
            return data
        }
        let seconds = { (rendered: Rendered) in String(format: "%.2f", Double(rendered.pcm.count / 2) / 24000) }
        let piece = Rendered(pcm: pcm(0.3, 1, 0.47), marks: [Mark(range: 0..<3, seconds: 0.3), Mark(range: 4..<9, seconds: 0.8)])
        let played = { (chunk: Chunk, pieces: [Rendered]) -> String in
            let audio = PlantedAudio { _ in }, player = Player(device: audio, settling: .seconds(60), log: { _ in })
            let (line, feed) = Pieces.makeStream()
            for piece in pieces { feed.yield(piece) }
            feed.finish()
            var marks: [Double] = []
            _ = try? await play(line, of: chunk, into: player, settings: { EngineConfig() }, deadline: nil, onMarks: { marks += $0.map(\.seconds) }) {}
            return String(format: "%.2f s", player.sound) + (marks.isEmpty ? "" : ", marks " + marks.map { String(format: "%.2f", $0) }.joined(separator: " "))
        }
        let later = Rendered(pcm: pcm(0.3, 1, 0.47), marks: [Mark(range: 10..<12, seconds: 2.07), Mark(range: 13..<15, seconds: 2.57)])
        var first = Chunk(lang: .en, text: "She said it was green,"), second = Chunk(lang: .en, text: "but it never ran.")
        first.isCutAtEnd = true
        second.isCutAtStart = true
        var lead = Chunk(lang: .en, text: "Open the settings file and"), tail = Chunk(lang: .en, text: "change the speed of every voice.")
        lead.isWordCutAtEnd = true
        tail.isWordCutAtStart = true
        return check("seam", [
            ("a lead held to 150 ms", seconds(piece.trimmingLead(to: 0.15)), "1.62"),
            ("a tail held to 150 ms", seconds(piece.trimmingTail(to: 0.15)), "1.45"),
            ("a lead shorter than that stays", seconds(Rendered(pcm: pcm(0.1, 1, 0)).trimmingLead(to: 0.15)), "1.10"),
            ("a silent piece is never emptied", seconds(Rendered(pcm: pcm(1, 0, 0)).trimmingTail(to: 0.15)), "1.00"),
            ("the lead's marks move with it", piece.trimmingLead(to: 0.15).marks.map { String(format: "%.2f", $0.seconds) }.joined(separator: " "), "0.15 0.65"),
            ("the cut's first half plays its tail held", await played(first, [piece]), "1.45 s, marks 0.30 0.80"),
            ("each of its pieces is held, so a stream's first sound waits for no second piece; a later piece's marks move by what was cut", await played(first, [piece, later]), "2.90 s, marks 0.30 0.80 1.75 2.25"),
            ("the cut's second half plays its lead held, its words moved with it", await played(second, [piece]), "1.62 s, marks 0.15 0.65"),
            ("a word cut's lead keeps 40 ms of its tail quiet, its speech whole", await played(lead, [piece]), "1.34 s, marks 0.30 0.80"),
            ("a word cut's tail keeps 40 ms of its lead quiet, its words moved with it", await played(tail, [piece]), "1.51 s, marks 0.04 0.54"),
            ("a chunk with no cut plays as it came", await played(Chunk(lang: .en, text: "Hello."), [piece]), "1.77 s, marks 0.30 0.80"),
        ])
    }

    static func cacheFailures() -> Int {
        let key = { (text: String) in SoundCache.Key(Chunk(lang: .en, text: text), .fish, EngineConfig()) }
        let sound = { (bytes: Int) in [Rendered(pcm: Data(count: bytes / 2)), Rendered(pcm: Data(count: bytes - bytes / 2))] }
        let held = { (sizes: [(String, Int)]) -> String in
            var cache = SoundCache(cap: 100)
            for (text, size) in sizes { cache.keep(sound(size), as: key(text)) }
            return ["a", "b", "c", "d"].filter { cache[key($0)] != nil }.joined() + " \(cache.bytes)"
        }
        var cache = SoundCache()
        for index in 0..<40 { cache.keep(sound(1 << 20), as: key("\(index)")) }
        return check("sound cache", [
            ("under the cap", held([("a", 40), ("b", 60)]), "ab 100"),
            ("past the cap the oldest goes", held([("a", 40), ("b", 60), ("c", 1)]), "bc 61"),
            ("as many as it takes", held([("a", 20), ("b", 20), ("c", 60), ("d", 70)]), "d 70"),
            ("one too big for it is not kept, and takes none along", held([("a", 40), ("b", 101)]), "a 40"),
            ("one kept twice is counted once", held([("a", 40), ("a", 40)]), "a 40"),
            ("no sound is not kept", held([("a", 0)]), " 0"),
            ("the cap is 32 MB", "\(cache.bytes >> 20)", "32"),
            ("a key holds no text", "\(key("Purple kettles whistle.")!)".contains("ettle") ? "text" : "no text", "no text"),
        ])
    }

    static func voicesFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        var missing: Set<String> = [], later = PlantedRunner(), output: (device: PlantedAudio, player: Player)?
        let audio = { output!.device }, player = { output!.player }
        let row = { (name: String, act: @MainActor (Voices, PlantedNet, Calls) async throws -> Void, want: String) in
            let calls = Calls(), net = PlantedNet(body: [Data([1, 2])])
            let server = PlantedServer(calls)
            server.readyAfter = 0
            net.call = { line in Task { @MainActor in calls.made.append(line) } }
            let device = PlantedAudio { calls.made.append($0) }
            let player = Player(device: device, settling: .seconds(60), log: { _ in })
            output = (device, player)
            let runner = PlantedRunner()
            runner.prefix = "k-"
            runner.missing = missing
            let keys = Keys(run: { try await runner.run($0) }, now: { runner.now }, log: { _ in })
            await keys.load()
            later = runner
            let voices = Voices(EngineParts(net: net, mac: PlantedMac()), player: player, keys: keys, servers: [.kokoro: KokoroServer(server, net: server, settings: { EngineConfig() }, mayStart: true, log: { _ in })], loudness: VoiceLoudness(measured: [:]))
            do { try await act(voices, net, calls) } catch { calls.made.append("\(error)") }
            await settle()
            rows.append((name, calls.made.filter { !["start", "play", "speed 1.0"].contains($0) }.joined(separator: " | "), want))
        }
        let chunk = { (text: String) in Chunk(lang: .en, text: text) }
        let named = EngineConfig(voice: ["*": "v"])
        let say = { (voices: Voices, text: String, engine: Engine, calls: Calls) async throws in
            try await voices.speak(chunk(text), with: engine, settings: { named }, deadline: nil, onMarks: { _ in }) { calls.made.append($0 ? "heard again" : "heard") }
        }
        await row("a chunk asked ahead is asked once", { voices, _, calls in
            voices.openAhead(chunk("One."), with: .fish, settings: named)
            await settle()
            calls.made.append("—")
            try await say(voices, "One.", .fish, calls)
        }, "ask One. | — | sound | heard")
        await row("what was asked ahead for another chunk is dropped", { voices, net, calls in
            net.hangs = true
            voices.openAhead(chunk("One."), with: .fish, settings: named)
            await settle()
            net.hangs = false
            try await say(voices, "Two.", .fish, calls)
        }, "ask One. | dropped One. | ask Two. | sound | heard")
        await row("a server's render of this chunk outlives the cloud's miss", { voices, net, calls in
            net.body = [kokoroLine([1, 2])]
            voices.openAhead(chunk("One."), with: .kokoro, settings: named)
            await settle()
            net.hangs = true
            try? await voices.speak(chunk("One."), with: .fish, settings: { named }, deadline: .milliseconds(20), onMarks: { _ in }) { _ in }
            await settle()
            try await say(voices, "One.", .kokoro, calls)
        }, "ask One. | ask One. | dropped One. | sound | heard")
        await row("the next chunk's look ahead outlives this one", { voices, _, calls in
            try await voices.speak(chunk("One."), with: .fish, settings: { named }, deadline: nil, onMarks: { _ in }) { _ in voices.openAhead(chunk("Two."), with: .fish, settings: named) }
            await settle()
            calls.made = []
            try await say(voices, "Two.", .fish, calls)
        }, "sound | heard")
        await row("a sentence read twice is rendered once", { voices, _, calls in
            for _ in 0..<2 { try await say(voices, "One.", .fish, calls) }
        }, "ask One. | sound | heard | sound | heard again")
        await row("the same words are not asked ahead either", { voices, _, calls in
            try await say(voices, "One.", .fish, calls)
            voices.openAhead(chunk("One."), with: .fish, settings: named)
        }, "ask One. | sound | heard")
        await row("another speed or loudness is the player's: kept", { voices, _, calls in
            try await say(voices, "One.", .fish, calls)
            var faster = named
            (faster.speed, faster.gain) = (2, 3)
            audio().endsNext()
            await settle()
            try await voices.speak(chunk("One."), with: .fish, settings: { faster }, deadline: nil, onMarks: { _ in }) { _ in }
        }, "ask One. | sound | heard | speed 2.0 | sound gain 3.0")
        await row("another voice, model, language or engine is rendered", { voices, net, calls in
            try await say(voices, "One.", .fish, calls)
            calls.made = []
            var model = named
            model.model = "other"
            for (text, engine, settings) in [(chunk("One."), Engine.fish, EngineConfig(voice: ["*": "w"])), (chunk("One."), .fish, model), (Chunk(lang: .uk, text: "One."), .fish, named), (chunk("One."), .kokoro, named)] {
                if engine == .kokoro { net.body = [kokoroLine([1, 2])] }
                try await voices.speak(text, with: engine, settings: { settings }, deadline: nil, onMarks: { _ in }) { calls.made.append($0 ? "kept" : "rendered") }
            }
            calls.made = calls.made.filter { $0 == "kept" || $0 == "rendered" }
        }, "rendered | rendered | rendered | rendered")
        await row("a voice changed since the look ahead is asked anew, and nothing is kept as it", { voices, net, calls in
            voices.openAhead(chunk("One."), with: .fish, settings: EngineConfig(voice: ["*": "old"]))
            await settle()
            net.call = { _ in }
            for settings in [named, named, EngineConfig(voice: ["*": "old"])] {
                try await voices.speak(chunk("One."), with: .fish, settings: { settings }, deadline: nil, onMarks: { _ in }) { calls.made.append($0 ? "kept" : "asked") }
            }
            calls.made = calls.made.filter { $0 == "kept" || $0 == "asked" } + ["\(net.asked.count)"]
        }, "asked | kept | asked | 3")
        await row("a sentence of several pieces is kept whole", { voices, net, calls in
            net.body = [Data([1, 2]), Data([3, 4]), Data([5, 6])]
            for _ in 0..<2 { try await say(voices, "One.", .fish, calls) }
        }, "ask One. | sound | heard | sound | sound | sound | heard again | sound | sound")
        await row("a kept sentence the output refuses is no failure of the engine", { voices, _, calls in
            try await say(voices, "One.", .fish, calls)
            player().stop()
            audio().refuses = true
            audio().rest()
            calls.made = []
            try await say(voices, "One.", .fish, calls)
        }, "noOutput")
        await row("nor is one just rendered", { voices, _, calls in
            audio().refuses = true
            try await say(voices, "One.", .fish, calls)
        }, "ask One. | noOutput")
        await row("the mac voice is never kept", { voices, _, calls in
            for _ in 0..<2 { try await say(voices, "One.", .system, calls) }
        }, "sound | heard | sound | heard")
        await row("a sentence that was refused is asked again", { voices, net, calls in
            net.status = 500
            try? await say(voices, "One.", .fish, calls)
            net.status = 200
            try await say(voices, "One.", .fish, calls)
        }, "ask One. | ask One. | sound | heard")
        await row("a stop drops what was asked ahead", { voices, net, calls in
            net.hangs = true
            voices.openAhead(chunk("One."), with: .fish, settings: named)
            await settle()
            voices.openAhead(chunk("Two."), with: .kokoro, settings: named)
            await settle()
            voices.dropAhead()
            await settle()
            calls.made.sort()
        }, "ask One. | ask Two. | dropped One. | dropped Two.")
        await row("a second look ahead drops the first", { voices, net, calls in
            net.hangs = true
            voices.openAhead(chunk("One."), with: .fish, settings: named)
            await settle()
            voices.openAhead(chunk("Two."), with: .fish, settings: named)
            await settle()
            net.call = { _ in }
            calls.made.sort()
        }, "ask One. | ask Two. | dropped One.")
        await row("the mac voice through the player", { voices, _, calls in try await say(voices, "One.", .system, calls) }, "sound | heard")
        await row("each balance is asked with its engine's key and settings", { voices, net, calls in
            net.call = { _ in }
            _ = await voices.balances { engine in
                var settings = EngineConfig()
                settings.model = engine == .fish ? "s2.1-pro" : "s2.1-pro-free"
                return settings
            }
            calls.made = net.asked.sorted()
        }, "GET https://api.elevenlabs.io/v1/user/subscription xi-api-key=k-elevenlabs | GET https://api.fish.audio/wallet/self/api-credit authorization=Bearer k-fish")
        await row("a chunk is asked with its engine's key", { voices, net, calls in
            net.call = { _ in }
            for engine in [Engine.elevenlabs, .fish, .speechify] { try? await say(voices, "One.", engine, calls) }
            calls.made = net.asked.map { line in line.split(separator: " ").filter { $0.contains("k-") }.joined() }
        }, "xi-api-key=k-elevenlabs | k-fish | k-speechify")
        await row("what it says of the keys", { voices, _, calls in calls.made = [Engine.elevenlabs, .kokoro, .system, .fish, .speechify].map { "\(voices.hasKey($0))" } }, "true | false | false | true | true")
        await row("a server that stopped answering is asked until it says its word, and only its own", { voices, _, _ in
            voices.reviveServer(of: .fish, isBroken: false)
            voices.reviveServer(of: .kokoro, isBroken: false)
            await settle()
        }, "say Ready. af_heart")
        missing = ["speechify"]
        await row("a refused key is read again behind the answer", { voices, net, calls in
            net.status = 401
            do { try await say(voices, "One.", .fish, calls) } catch { calls.made.append("\(error), \(later.asked) asked") }
            await settle()
            calls.made.append("\(later.asked) asked")
        }, "ask One. | status(401), 1 asked | 2 asked")
        for status in [401, 402, 403, 429] { await row("a \(status) to a key changed meanwhile is the old key's", { voices, net, calls in
            net.status = status
            voices.openAhead(chunk("One."), with: .fish, settings: named)
            await settle()
            later.prefix = "new-"
            later.now += 61
            voices.reloadKeys()
            await settle()
            do { try await say(voices, "One.", .fish, calls) } catch { calls.made.append("\(error)") }
            await settle()
            calls.made.append("\(later.asked) asked")
        }, "ask One. | oldKey | 2 asked") }
        await row("a missing key is looked for", { voices, _, calls in
            calls.made.append("\(voices.hasKey(.speechify))")
            later.missing = []
            later.now += 61
            voices.reloadKeys()
            await settle()
            calls.made.append("\(voices.hasKey(.speechify))")
        }, "false | true")
        missing = []
        await row("the mac voices: its own names, then the installed", { voices, _, calls in
            calls.made.append(voices.voices(of: .system).map { "\($0.name) \($0.lang?.rawValue ?? "-")" }.joined(separator: ", "))
        }, "Spoken Content voice (Siri) en, best installed uk, best installed ru, Planted uk")
        return check("voices", rows)
    }
}

// answers every request the same; `call` hears each one asked and each one dropped
// a kokoro server an older x-speak started: no marks route, the plain one answers `plain`
final class KokoroOldServer: Net, @unchecked Sendable {
    private let plain: Int
    private let lock = NSLock()
    private var paths: [String] = []
    var asked: [String] { lock.withLock { paths } }
    init(plain: Int) { self.plain = plain }

    func open(_ request: URLRequest) async throws -> (status: Int, body: AsyncThrowingStream<Data, Error>) {
        let (status, body) = try await whole(request)
        return (status, AsyncThrowingStream { $0.yield(body); $0.finish() })
    }

    func whole(_ request: URLRequest) async throws -> (status: Int, body: Data) {
        let path = request.url?.path ?? ""
        lock.withLock { paths.append(path) }
        return path.hasSuffix("/marks") ? (404, Data(#"{"detail":"Not Found"}"#.utf8)) : (plain, Data([1, 2]))
    }
}

// one line of kokoro's marks route, as `daemon/kokoro-marks.py` writes it
func kokoroLine(_ audio: [UInt8], words: String = "") -> Data {
    Data((#"{"pcm":"\#(Data(audio).base64EncodedString())","rate":24000,"words":[\#(words)]}"# + "\n").utf8)
}

final class PlantedNet: Net, @unchecked Sendable {
    private let lock = NSLock()
    var status: Int
    var body: [Data]
    private let breaks: Error?
    var hangs = false
    // the line stays open so long after its last piece
    var idles: Duration?
    var call: @Sendable (String) -> Void = { _ in }
    private var lines: [String] = []
    var asked: [String] { lock.withLock { lines } }

    init(status: Int = 200, body: [Data] = [], breaks: Error? = nil) {
        (self.status, self.body, self.breaks) = (status, body, breaks)
    }

    func open(_ request: URLRequest) async throws -> (status: Int, body: AsyncThrowingStream<Data, Error>) {
        try await ask(request)
        return (status, AsyncThrowingStream { continuation in
            body.forEach { continuation.yield($0) }
            guard let idles else { return continuation.finish(throwing: breaks) }
            Task { try? await Task.sleep(for: idles); continuation.finish() }
        })
    }

    func whole(_ request: URLRequest) async throws -> (status: Int, body: Data) {
        try await ask(request)
        if let breaks { throw breaks }
        return (status, body.reduce(Data(), +))
    }

    private func ask(_ request: URLRequest) async throws {
        let headers = (request.allHTTPHeaderFields ?? [:]).map { ($0.key.lowercased(), $0.value) }.filter { $0 != ("content-type", "application/json") }.sorted { $0.0 < $1.0 }
        let json = request.httpBody.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
        let sorted = json.flatMap { try? JSONSerialization.data(withJSONObject: $0, options: [.sortedKeys, .withoutEscapingSlashes]) }.map { String(decoding: $0, as: UTF8.self) }
        let parts = [request.httpMethod ?? "", request.url?.absoluteString ?? ""] + headers.map { "\($0.0)=\($0.1)" } + [sorted ?? ""]
        // every body is json, and says so
        if json != nil, request.value(forHTTPHeaderField: "content-type") != "application/json" { throw EngineError.status(415) }
        lock.withLock { lines.append(parts.filter { !$0.isEmpty }.joined(separator: " ")) }
        let text = (json?["text"] ?? json?["input"]) as? String ?? ""
        call("ask \(text)")
        guard hangs else { return }
        let call = call
        do { try await Task.sleep(for: .seconds(1)) } catch {
            call("dropped \(text)")
            throw error
        }
    }
}

@MainActor
func bestInstalledFailures() -> Int {
    let pick = { (voices: [(String, Bool, Int)]) in bestInstalled(voices) { ($0.1, $0.2) }?.0 ?? "none" }
    return check("best installed", [
        ("a female one before a better male one", pick([("Yuri", false, 3), ("Milena", true, 1)]), "Milena"),
        ("the best of the female ones", pick([("Milena", true, 1), ("Katya", true, 2), ("Yuri", false, 3)]), "Katya"),
        ("a male one alone", pick([("Yuri", false, 1)]), "Yuri"),
        ("none", pick([]), "none"),
    ])
}

struct PlantedMac: MacVoices {
    func installed() -> [Voice] { [Voice(id: "p", name: "Planted", lang: .uk)] }
    func render(_ chunk: Chunk, _ settings: EngineConfig) -> Pieces {
        Pieces { $0.yield(Rendered(pcm: Data([7, 7]))); $0.finish() }
    }
}
