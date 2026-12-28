// one read, driven whole with no sound: planted engines, a planted audio device, a planted pill, and every call in order
import Foundation

@MainActor
enum SpeakerTest {
    static func failures() async -> Int {
        await readFailures() + loudnessFailures() + ownPushFailures() + recordFailures() + playStateFailures() + playerFailures() + playClockFailures() + deadlineFailures()
    }

    // a voice taken out of the table: 30 s of speech in three reads, its number kept for the next start
    static func loudnessFailures() async -> Int {
        let path = FileManager.default.temporaryDirectory.appendingPathComponent("x-speak-loudness-\(ProcessInfo.processInfo.processIdentifier).json").path
        defer { try? FileManager.default.removeItem(atPath: path) }
        let voices = { (find: @escaping @Sendable (Data) async -> Double?) in VoiceLoudness(measured: ["fish/a": 12, "fish/b": 6, "fish/c": 8, "kokoro/af_heart": 3, "system/en": 9], path: path, find: find) }
        let push = { (loudness: VoiceLoudness, engine: Engine, voice: String) in Int((20 * log10(loudness.gain(of: engine, .en, EngineConfig(voice: ["*": voice])))).rounded()) }
        let loudness = voices { sound in sound.count >= 30 * 48000 ? 20 : nil }
        let says = { (seconds: Int, level: Int16) in
            let sound = Data((0..<seconds * 24000).flatMap { _ in withUnsafeBytes(of: level.littleEndian) { Array($0) } })
            loudness.rendered([Rendered(pcm: sound)], by: .fish, .en, EngineConfig(voice: ["*": "new"]))
            await settle()
        }
        var got: [Int] = [push(loudness, .fish, "a"), push(loudness, .fish, "new"), push(loudness, .speechify, "new")]
        for (seconds, level) in [(20, 9000), (40, 10), (9, 9000), (2, 9000)] as [(Int, Int16)] {
            loudness.readBegins()
            await says(seconds, level)
            got.append(push(loudness, .fish, "new"))
        }
        loudness.readBegins()
        got.append(push(loudness, .fish, "new"))
        got.append(push(voices { _ in nil }, .fish, "new"))
        let unnamed = { (engine: Engine) in Int((20 * log10(loudness.gain(of: engine, .en, EngineConfig()))).rounded()) }
        return check("a voice's own loudness", [
            ("with no voice named: kokoro's first, the mac's own by its language", [unnamed(.kokoro), unnamed(.system)], [3, 9]),
            ("a measured one; a new one at its engine's least; an engine with too few at the least of all; three reads and their quiet on that; then its own, and after a start", got, [12, 6, 3, 6, 6, 6, 6, 20, 20]),
        ])
    }

    // the whole way from a rendered chunk to the next read's level: fish voice «a», with no number, speaks 31 s, and «b»
    // is saved while it does
    static func ownPushFailures() async -> Int {
        var voice = "a", levels: [Int] = []
        let sound = Data((0..<31 * 24000).flatMap { _ in withUnsafeBytes(of: Int16(9000).littleEndian) { Array($0) } })
        let device = EndingAudio(), player = Player(device: device, settling: .zero, log: { _ in })
        let runner = PlantedRunner(), keys = Keys(run: { try await runner.run($0) }, log: { _ in })
        await keys.load()
        let loudness = VoiceLoudness(measured: ["fish/x": 0], find: { _ in 20 })
        let voices = Voices(EngineParts(net: PlantedNet(body: [sound]), mac: PlantedMac()), player: player, keys: keys, servers: [:], loudness: loudness)
        let settings = { try! JSONDecoder().decode(Config.self, from: Data(#"{"chain":{"en":["fish"]},"firstAudioMs":900,"engines":{"fish":{"voice":{"*":"\#(voice)"}}}}"#.utf8)) }
        let speaker = Speaker(player: player, voices: voices, pill: PlantedPill { _ in }, settings: settings, loudness: loudness, toChunks: { spokenChunks(of: $0, chain: $1.map(soloChain)) }, log: { _ in })
        device.onSound = { gain in
            levels.append(Int((20 * log10(gain)).rounded()))
            voice = "b"
        }
        for next in ["a", "b", "a"] {
            voice = next
            speaker.read(Stage.chunks("Hello."), from: nil, pressed: .now)
            for _ in 0..<500 where speaker.isSpeaking { try? await Task.sleep(for: .milliseconds(2)) }
            await settle()
        }
        return check("a voice's own push, read by read", [("«a» unknown, «b» still unknown, «a» at its own", levels, [0, 0, 20])])
    }

    static func readFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        let row = { (name: String, setup: (Stage) -> Void, act: (Stage) async -> Void, want: String) in
            let stage = Stage()
            setup(stage)
            await act(stage)
            await settle()
            rows.append((name, stage.transcript, want))
        }
        let plain = { (_: Stage) in }
        await row("a read, chunk by chunk, then the pill leaves", plain, { $0.read("Hello. Bye.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | kokoro Hello. in 3000 | start | «first audio: kokoro N ms» | «read 1: chunk 2/2» | kokoro Bye. in 3000 | drop ahead | rest | pill -")
        let named = { (script: [Engine: [Step]]) in { (stage: Stage) in
            stage.namesEngines = true
            stage.voices.script = script
        } }
        await row("a chunk names its engine, once it spoke", named([:]), { $0.read("Hello. Bye.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | kokoro Hello. in 3000 | start | «first audio: kokoro N ms» | «read 1: chunk 1/2 → kokoro» | «read 1: chunk 2/2» | kokoro Bye. in 3000 | «read 1: chunk 2/2 → kokoro» | drop ahead | rest | pill -")
        await row("a cloud line that died in mid-chunk: the next voice reads on at once", { $0.chain = [.fish, .elevenlabs, .system]; $0.voices.script[.fish] = [.failsMidChunk(EngineError.stalled)]; $0.namesEngines = true }, { $0.read("One. Two.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | fish One. in 900 | start | «first audio: fish N ms» | ahead fish Two. | «read 1: chunk 1/2 → fish, cut off» | «fish skipped: stalled, off for 60 s» | «read 1: chunk 2/2» | elevenlabs Two. in 900 | «read 1: chunk 2/2 → elevenlabs» | drop ahead | rest | pill -")
        await row("a chunk that was cut off is one voice's, and no other's", named([.kokoro: [.failsMidChunk(EngineError.status(500))]]), { $0.read("Hello.") },
                  "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | «first audio: kokoro N ms» | «read 1: chunk 1/1 → kokoro, cut off» | «kokoro skipped: status(500)» | drop ahead | rest | pill -")
        await row("a chunk stopped in its sound names its engine too", named([.kokoro: [.soundsOn]]), { stage in
            stage.read("Hello.")
            await settle()
            stage.calls = []
            stage.speaker.silence()
            await settle()
            stage.calls.removeAll { !$0.hasPrefix("«") }
        }, "«read 1: stopped» | «read 1: chunk 1/1 → kokoro, stopped»")
        await row("and one whose voice returns normally from the stop", named([.kokoro: [.soundsIgnoringStop]]), { stage in
            stage.read("Hello.")
            await settle()
            stage.calls = []
            stage.speaker.silence()
            await settle()
            stage.calls.removeAll { !$0.hasPrefix("«") }
        }, "«read 1: stopped» | «read 1: chunk 1/1 → kokoro, stopped»")
        await row("a chunk stopped unheard names none", named([.kokoro: [.waits]]), { stage in
            stage.read("Hello.")
            await settle()
            stage.calls = []
            stage.speaker.silence()
        }, "«read 1: stopped» | drop ahead | stop | pill - | rest")
        await row("a voice that failed unheard is not named", named([.kokoro: [.fails(EngineError.status(400))]]), { $0.read("Hello.") },
                  "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | «kokoro skipped: status(400)» | system Hello. | «first audio: system N ms» | «read 1: chunk 1/1 → system» | «read 1: 1 sentence covered, silence before each N ms» | drop ahead | rest | pill -")
        await row("nor one with nothing to say", named([.kokoro: [.saysNothing]]), { $0.read("….") },
                  "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro …. in 3000 | start | drop ahead | rest | pill -")
        await row("an engine that fails before its first sound hands the chunk on", { $0.voices.script[.kokoro] = [.fails(EngineError.status(400))] }, { $0.read("Hello. Bye.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | kokoro Hello. in 3000 | start | «kokoro skipped: status(400)» | system Hello. | «first audio: system N ms» | ahead kokoro Bye. | «read 1: chunk 2/2» | kokoro Bye. in 3000 | «read 1: 1 sentence covered, silence before each N ms» | drop ahead | rest | pill -")
        await row("an engine that fails after its first sound ends the chunk: no second voice reads it", { $0.voices.script[.kokoro] = [.failsMidChunk(EngineError.status(500))] }, { $0.read("Hello. Bye.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | kokoro Hello. in 3000 | start | «first audio: kokoro N ms» | «kokoro skipped: status(500)» | «read 1: chunk 2/2» | kokoro Bye. in 3000 | drop ahead | rest | pill -")
        await row("a stream that says «cancelled» on its own ends no read", { $0.voices.script[.kokoro] = [.fails(CancellationError())] }, { $0.read("Hello.") },
                  "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | «kokoro skipped: timeout» | system Hello. | «first audio: system N ms» | «read 1: 1 sentence covered, silence before each N ms» | drop ahead | rest | pill -")
        // a code block's place: its sounds end one by one, by hand, so the transcript shows where the notice falls
        let block = Chunk(lang: .en, text: "", isCodeBlock: true), one = Chunk(lang: .en, text: "One."), two = Chunk(lang: .en, text: "Two.")
        let slowly = { (parts: [Chunk]) in { (stage: Stage) async in
            stage.read(parts)
            for _ in 0..<3 {
                await settle()
                stage.calls.append("sound ends")
                stage.audio.endsNext()
            }
        } }
        let sounding = { (stage: Stage) in stage.voices.script[.kokoro] = [.sounds, .sounds, .sounds] }
        await row("a code block is told after the sound before it, before the next is asked", sounding, slowly([one, block, two]),
                  "pill 1 | «read 1: chunk 1/3 (1 word)» | kokoro One. in 3000 | start | speed 1.0 | play | sound | «first audio: kokoro N ms» | sound ends | «read 1: chunk 2/3: a code block, skipped» | pill: a code block. skipped. | «read 1: chunk 3/3» | kokoro Two. in 3000 | speed 1.0 | «silence: N ms mid-read» | sound | sound ends | drop ahead | rest | pill - | sound ends")
        await row("a text that is only a code block asks no engine and ends as a read", sounding, { $0.read(spokenChunks(of: "```\nlet a = 1\n```")) },
                  "pill 1 | «read 1: chunk 1/1: a code block, skipped» | pill: a code block. skipped. | drop ahead | rest | pill -")
        await row("a leading code block", sounding, slowly([block, one]),
                  "pill 1 | «read 1: chunk 1/2: a code block, skipped» | pill: a code block. skipped. | «read 1: chunk 2/2 (1 word)» | kokoro One. in 3000 | start | speed 1.0 | play | sound | «first audio: kokoro N ms» | sound ends | drop ahead | rest | pill - | sound ends | sound ends")
        await row("a trailing code block", sounding, slowly([one, block]),
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | kokoro One. in 3000 | start | speed 1.0 | play | sound | «first audio: kokoro N ms» | sound ends | «read 1: chunk 2/2: a code block, skipped» | pill: a code block. skipped. | drop ahead | rest | pill - | sound ends | sound ends")
        await row("two code blocks side by side, each in its place", sounding, slowly([one, block, block, two]),
                  "pill 1 | «read 1: chunk 1/4 (1 word)» | kokoro One. in 3000 | start | speed 1.0 | play | sound | «first audio: kokoro N ms» | sound ends | «read 1: chunk 2/4: a code block, skipped» | pill: a code block. skipped. | «read 1: chunk 3/4: a code block, skipped» | pill: a code block. skipped. | «read 1: chunk 4/4» | kokoro Two. in 3000 | speed 1.0 | «silence: N ms mid-read» | sound | sound ends | drop ahead | rest | pill - | sound ends")
        await row("a stop before a code block's turn tells none", sounding, { stage in
            stage.read([one, block, two])
            await settle()
            stage.speaker.silence()
        }, "pill 1 | «read 1: chunk 1/3 (1 word)» | kokoro One. in 3000 | start | speed 1.0 | play | sound | «first audio: kokoro N ms» | «read 1: stopped» | drop ahead | stop | pill - | rest")
        await row("a read ends with its last sound, not before", { $0.voices.script[.kokoro] = [.sounds] }, { stage in
            stage.read("Hello.")
            await settle()
            stage.calls.append("\(stage.speaker.playback)")
            stage.audio.endsNext()
        }, "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | speed 1.0 | play | sound | «first audio: kokoro N ms» | reading(1, isPaused: false) | drop ahead | rest | pill -")
        await row("the audio engine starts when chunk 1 is asked, before its answer lands", { $0.voices.script[.kokoro] = [.sounds] }, { stage in
            stage.read("Hello.")
            await settle()
            stage.audio.endsNext()
        }, "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | speed 1.0 | play | sound | «first audio: kokoro N ms» | drop ahead | rest | pill -")
        await row("a read stopped while chunk 1 is asked warms nothing", { stage in stage.voices.script[.kokoro] = [.waits]; stage.voices.onAsk = { stage.speaker.silence() } }, { stage in
            stage.read("Hello.")
            await settle()
        }, "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | «read 1: stopped» | drop ahead | stop | pill - | rest")
        await row("a read whose chunk 1 finds no voice rests the engine its ask started", { $0.voices.script = [.kokoro: [.fails(EngineError.status(400))], .fish: [.fails(EngineError.status(500))], .system: [.fails(EngineError.status(500))], .elevenlabs: [.fails(EngineError.status(500))]] }, { stage in
            stage.read("Hello.")
            await settle()
        }, "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | «kokoro skipped: status(400)» | system Hello. | «system skipped: status(500), off for 60 s» | drop ahead | rest | pill -")
        await row("a stop while the last sound plays ends it once", { $0.voices.script[.kokoro] = [.sounds] }, { stage in
            stage.read("Hello.")
            await settle()
            stage.calls = []
            stage.speaker.silence()
        }, "«read 1: stopped» | drop ahead | stop | pill - | rest")
        await row("a new read while the last sound plays is not ended by the old one", { $0.voices.script[.kokoro] = [.sounds, .waits] }, { stage in
            stage.read("Hello.")
            await settle()
            stage.calls = []
            stage.read("New.")
            await settle()
            stage.calls.append("\(stage.speaker.playback)")
        }, "«read 1: stopped» | drop ahead | stop | pill 2 | rest | «read 2: chunk 1/1 (1 word)» | kokoro New. in 3000 | start | reading(2, isPaused: false)")
        await row("a stopped read asks for no second chunk", { $0.voices.script[.kokoro] = [.ignoresStop] }, { stage in
            await stage.readThen("Hello. Bye.") { $0.silence() }
            try? await Task.sleep(for: .milliseconds(60))
        }, "pill 1 | «read 1: chunk 1/2 (1 word)» | kokoro Hello. in 3000 | start | «read 1: stopped» | drop ahead | stop | pill - | rest")
        await row("a read after a preview hears the saved settings", plain, { stage in
            _ = stage.speaker.preview("Sample.", with: .kokoro, settings: EngineConfig())
            await settle()
            stage.calls = []
            stage.read("Hello.")
        }, "pill 2 | «read 2: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | «first audio: kokoro N ms» | drop ahead | rest | pill -")
        await row("a read over a preview hears the saved settings", { $0.voices.script[.kokoro] = [.waits] }, { stage in
            _ = stage.speaker.preview("Sample.", with: .kokoro, settings: EngineConfig())
            await settle()
            stage.calls = []
            stage.read("Hello.")
        }, "«read 1: stopped» | drop ahead | stop | pill 2 | rest | «read 2: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | «first audio: kokoro N ms» | drop ahead | rest | pill -")
        await row("kokoro's hang takes none of the cloud's budget", { $0.chain = [.kokoro, .fish, .system]; $0.budget = 100; $0.voices.script[.kokoro] = [.failsLate(EngineError.timeout)] }, { stage in
            stage.read("Hello.")
            try? await Task.sleep(for: .milliseconds(300))
        }, "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | «kokoro skipped: timeout» | fish Hello. in 100 | «first audio: fish N ms» | «read 1: 1 sentence covered, silence before each N ms» | drop ahead | rest | pill -")
        await row("a hang under sound leaves the next engine its budget", { $0.chain = [.kokoro, .fish, .system]; $0.budget = 100; $0.voices.script[.kokoro] = [.sounds, .failsLate(EngineError.timeout)] }, { stage in
            stage.read("Hello. Bye.")
            await settle()
            stage.audio.endsNext()
            try? await Task.sleep(for: .milliseconds(300))
        }, "pill 1 | «read 1: chunk 1/2 (1 word)» | kokoro Hello. in 3000 | start | speed 1.0 | play | sound | «first audio: kokoro N ms» | «read 1: chunk 2/2» | kokoro Bye. in 3000 | «kokoro skipped: timeout» | fish Bye. in 100 | «read 1: 1 sentence covered, silence before each N ms» | drop ahead | rest | pill -")
        await row("a cloud lead's hang leaves the next engine its budget", { $0.chain = [.fish, .elevenlabs, .system]; $0.budget = 100; $0.voices.script[.fish] = [.plays, .failsLate(EngineError.timeout)] }, { stage in
            stage.read("Hello. Bye.")
            try? await Task.sleep(for: .milliseconds(300))
        }, "pill 1 | «read 1: chunk 1/2 (1 word)» | fish Hello. in 100 | start | «first audio: fish N ms» | ahead fish Bye. | «read 1: chunk 2/2» | fish Bye. in 3000 | «fish skipped: timeout» | elevenlabs Bye. in 100 | «voice switch: fish → elevenlabs mid-read» | drop ahead | rest | pill -")
        await row("a cloud voice behind the read's own, under sound, gets the budget", { $0.chain = [.kokoro, .fish, .system]; $0.budget = 100; $0.voices.script[.kokoro] = [.sounds, .fails(EngineError.status(400))] }, { $0.read("Hello. Bye.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | kokoro Hello. in 3000 | start | speed 1.0 | play | sound | «first audio: kokoro N ms» | «read 1: chunk 2/2» | kokoro Bye. in 3000 | «kokoro skipped: status(400)» | fish Bye. in 100")
        await row("two cloud misses under sound share one budget, from the moment nothing plays", { $0.chain = [.kokoro, .fish, .elevenlabs, .system]; $0.budget = 100; $0.voices.script = [.kokoro: [.sounds, .fails(EngineError.status(400))], .fish: [.failsLate(EngineError.timeout)]] }, { stage in
            stage.read("Hello. Bye.")
            await settle()
            stage.calls = []
            stage.audio.endsNext()
            try? await Task.sleep(for: .milliseconds(300))
        }, "«fish skipped: timeout» | system Bye. | «read 1: 1 sentence covered, silence before each N ms» | drop ahead | rest | pill -")
        await row("the output goes away under sound: the budget runs from there", { $0.chain = [.kokoro, .fish, .elevenlabs, .system]; $0.budget = 100; $0.voices.script = [.kokoro: [.sounds, .fails(EngineError.status(400))], .fish: [.failsLate(EngineError.timeout)]] }, { stage in
            stage.read("Hello. Bye.")
            await settle()
            stage.audio.onGone("gone")
            await settle()
            stage.calls = []
            try? await Task.sleep(for: .milliseconds(300))
        }, "«fish skipped: timeout» | system Bye. | «read 1: 1 sentence covered, silence before each N ms» | drop ahead | rest | pill -")
        await row("a stop before the read is not its quiet", { $0.chain = [.kokoro, .fish, .elevenlabs, .system]; $0.budget = 100; $0.voices.script = [.kokoro: [.sounds, .fails(EngineError.status(400))], .fish: [.fails(EngineError.status(500))]] }, { stage in
            stage.speaker.silence()
            try? await Task.sleep(for: .milliseconds(150))
            stage.read("Hello. Bye.")
            await settle()
            stage.calls = [stage.calls.last { $0.hasPrefix("elevenlabs") } ?? "-"]
        }, "elevenlabs Bye. in 100")
        await row("a pause in the quiet is not part of the budget", { $0.chain = [.kokoro, .fish, .elevenlabs, .system]; $0.budget = 900; $0.voices.script = [.kokoro: [.sounds, .fails(EngineError.status(400))], .fish: [.failsWhenTold(EngineError.status(500))]] }, { stage in
            stage.read("Hello. Bye.")
            await settle()
            stage.audio.endsNext()
            await settle()
            stage.speaker.togglePause()
            try? await Task.sleep(for: .milliseconds(1000))
            stage.speaker.togglePause()
            stage.voices.tellToFail()
            await settle()
            stage.calls = [stage.calls.contains { $0.hasPrefix("elevenlabs") } ? "asked" : "skipped"]
        }, "asked")
        await row("a cloud miss under sound leaves the next one the whole budget", { $0.chain = [.kokoro, .fish, .elevenlabs, .system]; $0.budget = 100; $0.voices.script = [.kokoro: [.sounds, .fails(EngineError.status(400))], .fish: [.fails(EngineError.status(500))]] }, { stage in
            stage.read("Hello. Bye.")
            await settle()
            stage.calls = [stage.calls.last { $0.hasPrefix("elevenlabs") } ?? "-"]
        }, "elevenlabs Bye. in 100")
        await row("two cloud misses share one budget", { $0.chain = [.elevenlabs, .fish, .system]; $0.budget = 100; $0.voices.script[.elevenlabs] = [.failsLate(EngineError.timeout)] }, { stage in
            stage.read("Hello.")
            try? await Task.sleep(for: .milliseconds(300))
        }, "pill 1 | «read 1: chunk 1/1 (1 word)» | elevenlabs Hello. in 100 | start | «elevenlabs skipped: timeout» | system Hello. | «first audio: system N ms» | drop ahead | rest | pill -")
        for (name, step) in [("refusal", Step.fails(EngineError.status(400))), ("hang", .failsLate(EngineError.timeout))] {
            let words = name == "hang" ? "timeout" : "status(400)"
            await row("a spent budget stays spent after kokoro's \(name)", { $0.chain = [.elevenlabs, .kokoro, .fish, .system]; $0.budget = 100; $0.voices.script = [.elevenlabs: [.failsLate(EngineError.timeout)], .kokoro: [step]] }, { stage in
                stage.read("Hello.")
                try? await Task.sleep(for: .milliseconds(450))
            }, "pill 1 | «read 1: chunk 1/1 (1 word)» | ahead kokoro Hello. | elevenlabs Hello. in 100 | start | «elevenlabs skipped: timeout» | kokoro Hello. in 3000 | «kokoro skipped: \(words)» | system Hello. | «first audio: system N ms» | «read 1: 1 sentence covered, silence before each N ms» | drop ahead | rest | pill -")
        }
        await row("a press looks for the keys that were missing", plain, { $0.speaker.read(Stage.chunks("Hello."), from: "com.example.app", pressed: .now) },
                  "pill 1 | reload keys | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | «first audio: kokoro N ms» | drop ahead | rest | pill -")
        await row("a preview opens its own next chunk ahead, whatever the chain", plain, { _ = $0.speaker.preview("Hello there. Bye now.", with: .fish, settings: EngineConfig()) },
                  "drop ahead | stop | pill 1 | rest | «read 1: chunk 1/2 (2 words)» | fish Hello there. | start | «first audio: fish N ms» | ahead fish Bye now. | «read 1: chunk 2/2» | fish Bye now. | drop ahead | rest | pill -")
        await row("nothing is opened ahead in a language the engine does not lead", { $0.chain = [.fish, .system] }, { $0.read([Chunk(lang: .en, text: "Hello."), Chunk(lang: .uk, text: "Привіт.")]) },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | fish Hello. in 900 | start | «first audio: fish N ms» | «read 1: chunk 2/2» | system Привіт. | drop ahead | rest | pill -")
        await row("a benched kokoro is asked once no other voice spoke", { $0.voices.script = [.kokoro: [.fails(URLError(.cannotConnectToHost))], .system: [.fails(EngineError.noVoice), .fails(EngineError.noVoice)]] }, { $0.read("Hello. Bye.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | kokoro Hello. in 3000 | start | revive kokoro | «kokoro skipped: URLError, off until its server answers» | system Hello. | «system skipped: noVoice» | «read 1: chunk 2/2» | system Bye. | «system skipped: noVoice» | kokoro Bye. | «first audio: kokoro N ms» | drop ahead | rest | pill -")
        await row("on the next press too", { $0.chain = [.kokoro, .fish]; $0.voices.script = [.kokoro: [.fails(URLError(.cannotConnectToHost))], .fish: [.fails(EngineError.noKey), .fails(EngineError.noKey)]] }, { stage in
            stage.read("Hello.")
            await settle()
            stage.calls = []
            stage.read("Bye.")
        }, "pill 2 | «read 2: chunk 1/1 (1 word)» | fish Bye. | start | «fish skipped: noKey» | kokoro Bye. | «first audio: kokoro N ms» | drop ahead | rest | pill -")
        await row("every voice benched: kokoro is waited for", { $0.chain = [.kokoro, .fish]; $0.voices.script = [.kokoro: [.fails(URLError(.cannotConnectToHost))], .fish: [.fails(EngineError.status(500))]] }, { stage in
            stage.read("Hello.")
            await settle()
            stage.calls = []
            stage.read("Bye.")
        }, "pill 2 | «read 2: chunk 1/1 (1 word)» | kokoro Bye. | start | «first audio: kokoro N ms» | drop ahead | rest | pill -")
        await row("a benched kokoro that spoke leads the read, live again", { $0.chain = [.kokoro, .fish]; $0.voices.script = [.kokoro: [.fails(URLError(.cannotConnectToHost))], .fish: [.fails(EngineError.status(422)), .fails(EngineError.status(422))]] }, { stage in
            stage.read("Hello.")
            await settle()
            stage.calls = []
            stage.read("One. Two.")
        }, "pill 2 | «read 2: chunk 1/2 (1 word)» | fish One. | start | «fish skipped: status(422)» | kokoro One. | «first audio: kokoro N ms» | «read 2: chunk 2/2» | kokoro Two. in 3000 | drop ahead | rest | pill -")
        await row("a fall-through is said once a voice, not each chunk", { $0.chain = [.elevenlabs, .system]; $0.voices.script[.elevenlabs] = [.fails(EngineError.quota("14 left"))] }, { $0.read("Hello. Bye.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | elevenlabs Hello. in 900 | start | «elevenlabs skipped: quota(\"14 left\"), off for 3600 s» | system Hello. | balances | «first audio: system N ms» | pill: elevenlabs is out of quota. system reads. | «read 1: chunk 2/2» | system Bye. | drop ahead | rest | pill -")
        await row("a refusal of the old key: the new one is asked at once, and leads on", { $0.chain = [.fish, .system]; $0.voices.script[.fish] = [.fails(EngineError.oldKey)] }, { $0.read("Hello. Bye.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | fish Hello. in 900 | start | «fish skipped: oldKey» | fish Hello. in 900 | «first audio: fish N ms» | ahead fish Bye. | «read 1: chunk 2/2» | fish Bye. in 3000 | drop ahead | rest | pill -")
        await row("no sound output: no other voice is asked, and the second sentence ends the read", { $0.chain = [.fish, .elevenlabs, .system]; $0.voices.script[.fish] = [.fails(EngineError.noOutput), .fails(EngineError.noOutput)] }, { $0.read("One. Two. Three. Four.") },
                  "pill 1 | «read 1: chunk 1/4 (1 word)» | fish One. in 900 | start | «read 1: chunk 1/4: the sound output did not start» | «read 1: chunk 2/4» | fish Two. in 900 | «read 1: chunk 2/4: the sound output did not start» | drop ahead | rest | pill -")
        await row("an output that was only changing costs one sentence", { $0.chain = [.fish, .elevenlabs, .system]; $0.voices.script[.fish] = [.fails(EngineError.noOutput)] }, { $0.read("One. Two. Three.") },
                  "pill 1 | «read 1: chunk 1/3 (1 word)» | fish One. in 900 | start | «read 1: chunk 1/3: the sound output did not start» | «read 1: chunk 2/3» | fish Two. in 900 | «first audio: fish N ms» | ahead fish Three. | «read 1: chunk 3/3» | fish Three. in 3000 | drop ahead | rest | pill -")
        await row("both pieces of one sentence are one", { $0.chain = [.fish, .system]; $0.voices.script[.fish] = [.fails(EngineError.noOutput), .fails(EngineError.noOutput)] }, { stage in
            var pieces = Stage.chunks("One. Two. Three.")
            pieces[1].isRestOfSentence = true
            stage.read(pieces)
        }, "pill 1 | «read 1: chunk 1/3 (1 word)» | fish One. in 900 | start | «read 1: chunk 1/3: the sound output did not start» | «read 1: chunk 2/3» | fish Two. in 900 | «read 1: chunk 2/3: the sound output did not start» | «read 1: chunk 3/3» | fish Three. in 900 | «first audio: fish N ms» | drop ahead | rest | pill -")
        await row("a quota refusal asks the provider", { $0.chain = [.elevenlabs, .system]; $0.voices.script[.elevenlabs] = [.fails(EngineError.quota("14 left"))] }, { $0.read("Hello.") },
                  "pill 1 | «read 1: chunk 1/1 (1 word)» | elevenlabs Hello. in 900 | start | «elevenlabs skipped: quota(\"14 left\"), off for 3600 s» | system Hello. | balances | «first audio: system N ms» | pill: elevenlabs is out of quota. system reads. | drop ahead | rest | pill -")
        let refused = { (stage: Stage) in
            stage.chain = [.elevenlabs, .system]
            stage.voices.balance = [.elevenlabs: Balance(left: 150)]
            stage.voices.script[.elevenlabs] = [.fails(EngineError.quota("needs 203"))]
        }
        let again: @MainActor (Stage) async -> Void = { stage in
            await settle()
            stage.calls = []
            stage.read("Bye.")
        }
        await row("a refusal with credits left holds: the next read is not refused again", refused, { stage in
            stage.read("Hello.")
            await again(stage)
        }, "pill 2 | «read 2: chunk 1/1 (1 word)» | system Bye. | start | «first audio: system N ms» | pill: elevenlabs is out of quota. system reads. | drop ahead | rest | pill -")
        await row("a balance that grew lifts it", refused, { stage in
            stage.read("Hello.")
            await settle()
            stage.voices.balance = [.elevenlabs: Balance(left: 10_000)]
            await stage.speaker.probeQuota()
            await again(stage)
        }, "pill 2 | «read 2: chunk 1/1 (1 word)» | elevenlabs Bye. in 900 | start | «first audio: elevenlabs N ms» | drop ahead | rest | pill -")
        await row("a balance asked for before the refusal lifts nothing", { stage in
            refused(stage)
            stage.voices.balance = [.elevenlabs: Balance(left: 99, empty: "99 left")]
            stage.voices.balanceWaits = [.milliseconds(60)]
        }, { stage in
            let early = Task { await stage.speaker.probeQuota() }
            await settle()
            stage.voices.balance = [.elevenlabs: Balance(left: 150)]
            stage.read("Hello.")
            await early.value
            await settle()
            stage.calls = [stage.speaker.health()["elevenlabs"]?.note ?? "-"]
        }, "needs 203")
        await row("a cloud voice with nothing to say leads nothing", { $0.chain = [.fish, .kokoro, .system]; $0.voices.script[.fish] = [.saysNothing] }, { $0.read("… Hello.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | ahead kokoro … | fish … in 900 | start | «read 1: chunk 2/2» | ahead kokoro Hello. | fish Hello. in 900 | «first audio: fish N ms» | drop ahead | rest | pill -")
        await row("the mac voice leads, a word heard or not", { $0.chain = [.fish, .system]; $0.voices.script = [.fish: [.fails(EngineError.timeout)], .system: [.saysNothing]] }, { $0.read("… Hello.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | fish … in 900 | start | «fish skipped: timeout» | system … | «read 1: chunk 2/2» | system Hello. | «first audio: system N ms» | drop ahead | rest | pill -")
        await row("a refusal's own note is logged", { $0.chain = [.fish, .system]; $0.voices.script[.fish] = [.fails(EngineError.status(402))] }, { $0.read("Hello.") },
                  "pill 1 | «read 1: chunk 1/1 (1 word)» | fish Hello. in 900 | start | «fish skipped: status(402), off for 3600 s» | «⚠️ FISH REFUSED s2.1-pro-free (402): the free tier may have ended; the chain falls through for an hour; check fish.audio» | system Hello. | balances | «first audio: system N ms» | pill: fish is out of quota. system reads. | drop ahead | rest | pill -")
        await row("of two balance calls at once the newer one's answer stays", { stage in
            stage.voices.balance = [.fish: Balance(left: 0, empty: "$0")]
            stage.voices.balanceWaits = [.milliseconds(60)]
        }, { stage in
            let early = Task { await stage.speaker.probeQuota() }
            await settle()
            stage.voices.balance = [.fish: Balance(left: 5)]
            await stage.speaker.probeQuota()
            await early.value
            stage.calls = [stage.speaker.health()["fish"]?.state.rawValue ?? "-"]
        }, "live")
        await row("one engine's refusal leaves the other its balance", { stage in
            refused(stage)
            stage.voices.balance = [.elevenlabs: Balance(left: 150), .fish: Balance(left: 0, empty: "$0")]
            stage.voices.balanceWaits = [.milliseconds(60)]
        }, { stage in
            stage.read("Hello.")
            await settle()
            _ = stage.speaker.preview("Hi.", with: .elevenlabs, settings: EngineConfig())
            try? await Task.sleep(for: .milliseconds(120))
            stage.calls = [.elevenlabs, .fish].map { (engine: Engine) in stage.speaker.health()[engine.rawValue]?.state.rawValue ?? "-" }
        }, "live | no quota")
        await row("a balance asked for before the engine spoke again holds nothing", { stage in
            refused(stage)
            stage.voices.balance = [:]
        }, { stage in
            stage.read("Hello.")
            await settle()
            stage.voices.balance = [.elevenlabs: Balance(left: 0, empty: "0 left")]
            stage.voices.balanceWaits = [.milliseconds(60)]
            let early = Task { await stage.speaker.probeQuota() }
            await settle()
            _ = stage.speaker.preview("Hi.", with: .elevenlabs, settings: EngineConfig())
            await early.value
            await settle()
            stage.calls = [stage.speaker.health()["elevenlabs"]?.state.rawValue ?? "-"]
        }, "live")
        await row("kokoro's server gone is started again", { $0.voices.script[.kokoro] = [.fails(URLError(.cannotConnectToHost))] }, { $0.read("Hello.") },
                  "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | revive kokoro | «kokoro skipped: URLError, off until its server answers» | system Hello. | «first audio: system N ms» | drop ahead | rest | pill -")
        await row("every engine fails", { $0.voices.script = [.kokoro: [.fails(EngineError.status(400))], .system: [.fails(EngineError.noVoice)]] }, { $0.read("Hello.") },
                  "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | «kokoro skipped: status(400)» | system Hello. | «system skipped: noVoice» | drop ahead | rest | pill -")
        await row("a stop while an engine works: nothing after it", { $0.voices.script[.kokoro] = [.waits] }, { await $0.readThen("Hello. Bye.") { $0.silence() } },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | kokoro Hello. in 3000 | start | «read 1: stopped» | drop ahead | stop | pill - | rest")
        await row("a new read cuts the one that plays", { $0.voices.script[.kokoro] = [.waits] }, { await $0.readThen("Hello. Bye.") { $0.read(Stage.chunks("New."), from: "com.example.app", pressed: .now) } },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | kokoro Hello. in 3000 | start | «read 1: stopped» | drop ahead | stop | pill 2 | rest | «read 2: chunk 1/1 (1 word)» | kokoro New. in 3000 | start | «first audio: kokoro N ms» | drop ahead | rest | pill -")
        await row("a stop with nothing playing still silences and hides", plain, { $0.speaker.silence() }, "drop ahead | stop | leave | rest")
        await row("a cloud engine that streams opens the next chunk ahead", { $0.chain = [.fish, .system] }, { $0.read("Hello. Bye.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | fish Hello. in 900 | start | «first audio: fish N ms» | ahead fish Bye. | «read 1: chunk 2/2» | fish Bye. in 3000 | drop ahead | rest | pill -")
        await row("kokoro renders behind a cloud engine's race", { $0.chain = [.fish, .kokoro] }, { $0.read("Hello.") },
                  "pill 1 | «read 1: chunk 1/1 (1 word)» | ahead kokoro Hello. | fish Hello. in 900 | start | «first audio: fish N ms» | drop ahead | rest | pill -")
        await row("a preview hears its card's settings, benched or not", { $0.voices.script[.kokoro] = [.fails(EngineError.status(500))] }, { stage in
            stage.read("Hello.")
            await settle()
            stage.calls = []
            stage.speaker.preview("Sample.", with: .kokoro, settings: EngineConfig())
        }, "drop ahead | stop | pill 2 | rest | «read 2: chunk 1/1 (1 word)» | kokoro Sample. | start | «first audio: kokoro N ms» | drop ahead | rest | pill -")
        await row("a read's end is named, a stopped one's is not", { $0.namesEnds = true; $0.voices.script[.kokoro] = [.plays, .waits] }, { stage in
            stage.read("Hello.")
            await settle()
            await stage.readThen("Bye.") { $0.silence() }
        }, "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | «first audio: kokoro N ms» | «read 1: ended» | drop ahead | rest | pill - | pill 2 | «read 2: chunk 1/1 (1 word)» | kokoro Bye. in 3000 | start | «read 2: stopped» | drop ahead | stop | pill - | rest")
        await row("a sentence kept from before is named", { $0.voices.script[.kokoro] = [.kept] }, { $0.read("Hello.") },
                  "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | «first audio: kokoro N ms, kept» | drop ahead | rest | pill -")
        await row("a cloud voice heard from before leads nothing", { $0.chain = [.fish, .kokoro]; $0.voices.script[.fish] = [.kept, .fails(EngineError.timeout)] }, { $0.read("Hello. Bye.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | ahead kokoro Hello. | fish Hello. in 900 | start | «first audio: fish N ms, kept» | ahead fish Bye. | «read 1: chunk 2/2» | ahead kokoro Bye. | fish Bye. in 900 | «fish skipped: timeout» | kokoro Bye. | «voice switch: fish → kokoro mid-read» | drop ahead | rest | pill -")
        await row("a cloud voice heard from before keeps the read from the one that missed", { $0.chain = [.elevenlabs, .fish, .kokoro]; $0.voices.script = [.elevenlabs: [.fails(EngineError.timeout)], .fish: [.kept]] }, { $0.read("Hello. Bye.") },
                  "pill 1 | «read 1: chunk 1/2 (1 word)» | ahead kokoro Hello. | elevenlabs Hello. in 900 | start | «elevenlabs skipped: timeout» | fish Hello. in 900 | «first audio: fish N ms, kept» | ahead fish Bye. | «read 1: chunk 2/2» | ahead kokoro Bye. | fish Bye. in 900 | drop ahead | rest | pill -")
        await row("a cloud voice that answered and is then heard from before leads on", { $0.chain = [.fish, .kokoro]; $0.voices.script[.fish] = [.plays, .kept, .fails(EngineError.timeout)] }, { $0.read("Hello. Bye. End.") },
                  "pill 1 | «read 1: chunk 1/3 (1 word)» | ahead kokoro Hello. | fish Hello. in 900 | start | «first audio: fish N ms» | ahead fish Bye. | «read 1: chunk 2/3» | fish Bye. in 3000 | ahead fish End. | «read 1: chunk 3/3» | fish End. in 3000 | «fish skipped: timeout» | kokoro End. | «voice switch: fish → kokoro mid-read» | drop ahead | rest | pill -")
        await row("a voice heard from before after another answered is not trusted as that one", { $0.chain = [.fish, .elevenlabs, .kokoro]; $0.voices.script = [.fish: [.plays, .fails(EngineError.timeout)], .elevenlabs: [.kept, .plays]] }, { $0.read("Hello. Bye. End.") },
                  "pill 1 | «read 1: chunk 1/3 (1 word)» | ahead kokoro Hello. | fish Hello. in 900 | start | «first audio: fish N ms» | ahead fish Bye. | «read 1: chunk 2/3» | fish Bye. in 3000 | «fish skipped: timeout» | elevenlabs Bye. in 900 | ahead elevenlabs End. | «voice switch: fish → elevenlabs mid-read» | «read 1: chunk 3/3» | ahead kokoro End. | elevenlabs End. in 900 | drop ahead | rest | pill -")
        await row("a voice heard from before that misses spends the budget of the next", { $0.budget = 100; $0.chain = [.fish, .elevenlabs, .kokoro]; $0.voices.script[.fish] = [.kept, .failsLate(EngineError.timeout)] }, { stage in
            stage.read("Hello. Bye.")
            try? await Task.sleep(for: .milliseconds(250))
        }, "pill 1 | «read 1: chunk 1/2 (1 word)» | ahead kokoro Hello. | fish Hello. in 100 | start | «first audio: fish N ms, kept» | ahead fish Bye. | «read 1: chunk 2/2» | ahead kokoro Bye. | fish Bye. in 100 | «fish skipped: timeout» | kokoro Bye. | «voice switch: fish → kokoro mid-read» | drop ahead | rest | pill -")
        await row("a preview of a benched engine looks ahead, and its refusal ends it", { $0.chain = [.fish, .system]; $0.voices.script[.fish] = [.fails(EngineError.status(500)), .plays, .fails(EngineError.status(500))] }, { stage in
            stage.read("Hello.")
            await settle()
            stage.calls = []
            _ = stage.speaker.preview("One. Two. Three.", with: .fish, settings: EngineConfig())
        }, "drop ahead | stop | pill 2 | rest | «read 2: chunk 1/3 (1 word)» | fish One. | start | «first audio: fish N ms» | ahead fish Two. | «read 2: chunk 2/3» | fish Two. | «fish skipped: status(500), off for 60 s» | «read 2: chunk 3/3» | drop ahead | rest | pill -")
        await row("a voice's own push, the volume left to the output", { $0.volume = 50; $0.voice = "af_bella" }, { $0.read("Hello.") },
                  "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 gain 4.00 | start | «first audio: kokoro N ms» | drop ahead | rest | pill -")
        await row("a preview plays as loud as a read", { $0.volume = 50 }, { _ = $0.speaker.preview("Hello.", with: .kokoro, settings: EngineConfig(voice: ["*": "af_bella"])) },
                  "drop ahead | stop | pill 1 | rest | «read 1: chunk 1/1 (1 word)» | kokoro Hello. gain 4.00 | start | «first audio: kokoro N ms» | drop ahead | rest | pill -")
        await row("a preview of a failing engine falls to nobody", { $0.voices.script[.kokoro] = [.fails(EngineError.status(400))] }, { stage in
            stage.speaker.preview("Sample.", with: .kokoro, settings: EngineConfig())
        }, "drop ahead | stop | pill 1 | rest | «read 1: chunk 1/1 (1 word)» | kokoro Sample. | start | «kokoro skipped: status(400)» | drop ahead | rest | pill -")
        await row("pause and resume reach the player", { $0.voices.script[.kokoro] = [.waits] }, { await $0.readThen("Hello.") { $0.togglePause(); $0.togglePause() } },
                  "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | pause | pill 1 paused | pill 1")
        await row("a chunk that lands under a pause waits for the resume", { $0.voices.script[.kokoro] = [.waits] }, { stage in
            await stage.readThen("Hello.") { $0.togglePause() }
            try? stage.player.schedule(pcm, EngineConfig())
            stage.calls.append("\(stage.speaker.playback)")
            stage.speaker.togglePause()
        }, "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | pause | pill 1 paused | speed 1.0 | sound | reading(1, isPaused: true) | play | pill 1")
        await row("a read over a paused one is not paused", { $0.voices.script[.kokoro] = [.waits, .waits] }, { stage in
            await stage.readThen("Hello.") { $0.togglePause(); $0.read(Stage.chunks("New."), from: "com.example.app", pressed: .now) }
            await settle()
            try? stage.player.schedule(pcm, EngineConfig())
        }, "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | pause | pill 1 paused | «read 1: stopped» | drop ahead | stop | pill 2 | rest | «read 2: chunk 1/1 (1 word)» | kokoro New. in 3000 | start | speed 1.0 | play | sound")
        await row("a stop under a pause leaves nothing paused", { $0.voices.script[.kokoro] = [.waits] }, { stage in
            await stage.readThen("Hello.") { $0.togglePause(); $0.silence() }
            await settle()
            try? stage.player.schedule(pcm, EngineConfig())
        }, "pill 1 | «read 1: chunk 1/1 (1 word)» | kokoro Hello. in 3000 | start | pause | pill 1 paused | «read 1: stopped» | drop ahead | stop | pill - | rest | speed 1.0 | start | play | sound")
        await row("pause with nothing playing", plain, { $0.speaker.togglePause() }, "")
        let orders = { (act: (Speaker) -> Void) -> Int in
            let stage = Stage()
            act(stage.speaker)
            return stage.speaker.order
        }
        let queued = { (parts: [Chunk]) async -> String in
            let stage = Stage()
            sounding(stage)
            await slowly(parts)(stage)
            return stage.pill.queued.joined(separator: " | ")
        }
        let lit = { () async -> String in
            let stage = Stage()
            sounding(stage)
            stage.voices.marks = [Mark(range: 0..<3, seconds: 0.01)]
            await slowly(spokenChunks(of: "One. Two."))(stage)
            return stage.pill.lit.joined(separator: " | ")
        }
        let hello = Stage.chunks("Hello.")
        var failed = check("read", rows) + check("the pill's sentences", [
            ("each chunk from where its sound starts", await queued([one, two]), "One. @0.00000 | Two. @0.00008"),
            ("a code block is no sentence", await queued([one, block, two]), "One. @0.00000 | Two. @0.00008"),
            ("each mark lit from its own chunk's start", await lit(), "One @0.01000 | Two @0.01008"),
        ]) + check("order", [
            ("a read takes one", orders { $0.read(hello, from: "com.example.app", pressed: .now) }, 1),
            ("a read over a read takes one more", orders { $0.read(hello, from: "com.example.app", pressed: .now); $0.read(hello, from: "com.example.app", pressed: .now) }, 2),
            ("the socket's read", orders { $0.readGiven(hello) }, 1),
            ("a preview", orders { _ = $0.preview("Hi.", with: .kokoro, settings: EngineConfig()) }, 1),
            ("a stop with nothing playing", orders { $0.silence() }, 1),
            ("a pause takes none", orders { $0.read(hello, from: "com.example.app", pressed: .now); $0.togglePause() }, 1),
        ])
        failed += await healthFailures()
        return failed
    }

    static func healthFailures() async -> Int {
        let state = { (setup: @MainActor (Stage) -> Void, act: @MainActor (Stage) async -> Void, engine: Engine) async -> String in
            let stage = Stage()
            setup(stage)
            await act(stage)
            await settle()
            let health = stage.speaker.health()[engine.rawValue]
            return [health.map { $0.state.rawValue + ($0.until == nil ? "" : ", back") }, health?.note].compactMap { $0 }.joined(separator: " ")
        }
        return check("health", [
            ("untouched", await state({ _ in }, { _ in }, .kokoro), "live"),
            ("a cloud engine with no key", await state({ $0.voices.keyless = [.fish] }, { _ in }, .fish), "no key"),
            ("a failure benches", await state({ $0.voices.script[.kokoro] = [.fails(URLError(.cannotConnectToHost))] }, { $0.read("Hello.") }, .kokoro), "benched"),
            ("a warm kokoro is live again", await state({ $0.voices.script[.kokoro] = [.fails(URLError(.cannotConnectToHost))] }, { $0.read("Hello."); await settle(); $0.speaker.serverIsWarm(of: .kokoro) }, .kokoro), "live"),
            ("a full balance ends no other bench", await state({ $0.chain = [.fish, .system]; $0.voices.balance = [.fish: Balance(left: 5)]; $0.voices.script[.fish] = [.fails(EngineError.status(500))] }, { stage in
                stage.read("Hello.")
                await settle()
                await stage.speaker.probeQuota()
            }, .fish), "benched, back"),
            ("an empty balance", await state({ $0.voices.balance = [.fish: Balance(left: 0, empty: "$0")] }, { await $0.speaker.probeQuota() }, .fish), "no quota $0"),
            ("an answer that says the balance is empty", await state({ $0.chain = [.fish, .system]; $0.voices.script[.fish] = [.fails(EngineError.status(402))] }, { $0.read("Hello.") }, .fish), "no quota no api balance — top up at fish.audio"),
            ("a refused key", await state({ $0.chain = [.fish, .system]; $0.voices.script[.fish] = [.fails(EngineError.status(401))] }, { $0.read("Hello.") }, .fish), "benched, back"),
            ("a refused key, then another one", await state({ $0.chain = [.fish, .system]; $0.voices.script[.fish] = [.fails(EngineError.status(401))] }, { $0.read("Hello."); await settle(); $0.speaker.keyChanged(of: .fish) }, .fish), "live"),
            ("out of quota, then another key", await state({ $0.chain = [.fish, .system]; $0.voices.script[.fish] = [.fails(EngineError.status(402))] }, { $0.read("Hello."); await settle(); $0.speaker.keyChanged(of: .fish) }, .fish), "live"),
            ("too little for one sentence: an hour off, never «back» at the month's refill", await state({ $0.chain = [.elevenlabs, .system]; $0.voices.balance = [.elevenlabs: Balance(left: 150, refills: Date() + 2_000_000)]; $0.voices.script[.elevenlabs] = [.fails(EngineError.quota("needs 203"))] }, { $0.read("Hello.") }, .elevenlabs), "no quota needs 203"),
            ("an empty balance past its refill", await state({ $0.voices.balance = [.fish: Balance(left: 0, refills: Date() + 0.03, empty: "$0")] }, { stage in
                await stage.speaker.probeQuota()
                try? await Task.sleep(for: .milliseconds(60))
            }, .fish), "live"),
            ("an empty balance before its refill", await state({ $0.voices.balance = [.fish: Balance(left: 0, refills: Date() + 60, empty: "$0")] }, { await $0.speaker.probeQuota() }, .fish), "no quota, back $0"),
            ("a balance that came back", await state({ $0.voices.balance = [.fish: Balance(left: 0, empty: "$0")] }, { stage in
                await stage.speaker.probeQuota()
                stage.voices.balance = [.fish: Balance(left: 5)]
                await stage.speaker.probeQuota()
            }, .fish), "live"),
            ("a stopped voice that returns normally proves nothing", await state({ $0.voices.balance = [.fish: Balance(left: 0, empty: "$0")]; $0.voices.script[.fish] = [.ignoresStop] }, { stage in
                await stage.speaker.probeQuota()
                _ = stage.speaker.preview("Hi.", with: .fish, settings: EngineConfig())
                await settle()
                stage.speaker.silence()
                try? await Task.sleep(for: .milliseconds(60))
            }, .fish), "no quota $0"),
            ("a sentence kept from before lifts no quota", await state({ $0.voices.balance = [.fish: Balance(left: 0, empty: "$0")]; $0.voices.script[.fish] = [.kept] }, { stage in
                await stage.speaker.probeQuota()
                _ = stage.speaker.preview("Hi.", with: .fish, settings: EngineConfig())
            }, .fish), "no quota $0"),
            ("a sentence kept from before lifts no server's bench", await state({ $0.chain = [.kokoro]; $0.voices.script = [.kokoro: [.fails(URLError(.cannotConnectToHost)), .kept]] }, { stage in
                stage.read("Hello. Bye.")
            }, .kokoro), "benched"),
            ("a preview kept from before lifts no bench", await state({ $0.chain = [.fish, .system]; $0.voices.script[.fish] = [.fails(EngineError.status(403)), .kept] }, { stage in
                stage.read("Hello.")
                await settle()
                _ = stage.speaker.preview("Hi.", with: .fish, settings: EngineConfig())
            }, .fish), "benched, back"),
            ("a preview that was asked and spoke does", await state({ $0.chain = [.fish, .system]; $0.voices.script[.fish] = [.fails(EngineError.status(403))] }, { stage in
                stage.read("Hello.")
                await settle()
                _ = stage.speaker.preview("Hi.", with: .fish, settings: EngineConfig())
            }, .fish), "live"),
            ("a provider that did not answer keeps its last word", await state({ $0.voices.balance = [.fish: Balance(left: 0, empty: "$0")] }, { stage in
                await stage.speaker.probeQuota()
                stage.voices.balance = [:]
                await stage.speaker.probeQuota()
            }, .fish), "no quota $0"),
        ])
    }

    static func deadlineFailures() async -> Int {
        let outcome = { (deadline: Duration?, quiet: @escaping @Sendable () async -> Void, work: @escaping @Sendable () async throws -> Int) async -> String in
            let task = Task { try await work() }
            do { return "\(try await answer(of: task, within: deadline, after: quiet))" } catch {
                return "\(error)\(task.isCancelled ? ", cancelled" : "")"
            }
        }
        let cancelled = Task { try await Task.sleep(for: .seconds(60)); return 1 }
        let waiter = Task { try await answer(of: cancelled, within: .seconds(60)) }
        await settle()
        waiter.cancel()
        // a drain does not end on a cancel
        let longQuiet = { @Sendable () async -> Void in
            await withCheckedContinuation { done in DispatchQueue.global().asyncAfter(deadline: .now() + 4) { done.resume() } }
        }
        let began = ContinuousClock.now
        _ = try? await waiter.value
        return check("deadline", [
            ("an answer in time", await outcome(.seconds(60), {}) { 1 }, "1"),
            ("no deadline", await outcome(nil, {}) { 1 }, "1"),
            ("too late: the task ends too", await outcome(.milliseconds(10), {}) { try await Task.sleep(for: .seconds(60)); return 1 }, "timeout, cancelled"),
            ("an answer that came after it was cut is late", await outcome(.milliseconds(10), {}) {
                await withCheckedContinuation { done in DispatchQueue.global().asyncAfter(deadline: .now() + 0.06) { done.resume() } }
                return 1
            }, "timeout, cancelled"),
            ("the deadline waits for the quiet", await outcome(.milliseconds(1), { try? await Task.sleep(for: .seconds(60)) }) { try await Task.sleep(for: .milliseconds(30)); return 1 }, "1"),
            ("a failure before the quiet does not wait for it", "\(await outcome(.seconds(60), longQuiet) { throw EngineError.status(500) }), \(ContinuousClock.now - began < .seconds(2) ? "at once" : "late")", "status(500), at once"),
            ("a failure of its own", await outcome(.seconds(60), {}) { throw EngineError.status(500) }, "status(500)"),
            ("a wait that is cancelled cancels the task", cancelled.isCancelled ? "cancelled" : "runs on", "cancelled"),
        ])
    }

    static let pcm = Data(repeating: 0, count: 4)

    // what the pill says of the voices a read could not use
    static func noticeFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        func row(_ name: String, chain: [Engine] = [.kokoro, .fish, .system], isBroken: Bool = true, _ act: (Stage) async -> Void, _ want: String) async {
            let stage = Stage()
            stage.chain = chain
            if isBroken {
                stage.speaker.serverIsDown(of: .kokoro)
                stage.speaker.serverIsBroken(of: .kokoro)
            }
            await act(stage)
            await settle()
            rows.append((name, stage.calls.filter { $0.hasPrefix("pill: ") }.map { String($0.dropFirst(6)) }.joined(separator: " | "), want))
        }
        let fishReads = "kokoro can't read right now. fish reads."
        await row("two sentences of a broken kokoro: said once", { $0.read("One. Two.") }, fishReads)
        await row("the next read says it again", { stage in
            stage.read("One. Two.")
            await settle()
            stage.read("Three. Four.")
        }, "\(fishReads) | \(fishReads)")
        await row("the voice named is the one that reads", { stage in
            stage.voices.script[.fish] = [.fails(EngineError.status(500))]
            stage.read("One. Two.")
        }, "kokoro can't read right now. system reads.")
        await row("once a read, though the voice changes in it", { stage in
            stage.voices.script[.fish] = [.plays, .fails(EngineError.status(500))]
            stage.read("One. Two. Three.")
        }, fishReads)
        await row("found broken inside a read: said from that sentence on", isBroken: false, { stage in
            stage.voices.script[.kokoro] = Array(repeating: .fails(EngineError.status(500)), count: 3)
            var asks = 0
            stage.voices.onAsk = {
                asks += 1
                // kokoro twice, fish, kokoro's third failure in a row, fish
                if asks == 5 { stage.speaker.serverIsBroken(of: .kokoro) }
            }
            stage.read("One. Two. Three.")
        }, fishReads)
        await row("one that only restarts is quiet", isBroken: false, { stage in
            stage.speaker.serverIsDown(of: .kokoro)
            stage.read("One. Two.")
        }, "")
        await row("one restarted again is quiet", { stage in
            stage.speaker.serverRestarted(of: .kokoro)
            stage.read("One.")
        }, "")
        await row("one that healed reads, and says nothing", { stage in
            stage.speaker.serverIsWarm(of: .kokoro)
            stage.read("One. Two.")
        }, "")
        await row("a preview of another voice says nothing", { _ = $0.speaker.preview("Sample.", with: .fish, settings: EngineConfig()) }, "")
        await row("a voice before it in the chain takes nobody's place", chain: [.fish, .kokoro, .system], { $0.read("One.") }, "")
        await row("nor does one of a chain without it", { $0.read([Chunk(lang: .uk, text: "Привіт.")]) }, "")
        await row("nor in a language kokoro does not speak, whatever the chain says", { stage in
            stage.cyrillic = [.kokoro, .system]
            stage.read([Chunk(lang: .uk, text: "Привіт.")])
        }, "")
        let noQuota = { (stage: Stage) in stage.voices.script[.fish] = [.fails(EngineError.quota("empty"))] }
        await row("a voice before it out of quota: each said once", chain: [.fish, .kokoro, .system], { stage in
            noQuota(stage)
            stage.read("One. Two. Three.")
        }, "fish is out of quota. system reads. | kokoro can't read right now. system reads.")
        await row("another language's voice out of quota: each said once", { stage in
            stage.cyrillic = [.elevenlabs, .system]
            stage.voices.script[.elevenlabs] = [.fails(EngineError.quota("empty"))]
            stage.read([Chunk(lang: .en, text: "One."), Chunk(lang: .uk, text: "Два."), Chunk(lang: .en, text: "Three.")])
        }, "\(fishReads) | elevenlabs is out of quota. system reads.")
        return check("the pill's notices", rows)
    }

    // what a read leaves: one record, its numbers against numbers written here
    static func recordFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        let sentence = Chunk(lang: .en, text: "One two three four five six seven eight."), short = Chunk(lang: .en, text: "One two three — four.")
        func row(_ name: String, _ script: [Engine: [Step]], _ parts: [Chunk]? = nil, _ act: (Stage, (Double) -> Void) async -> Void, _ want: String) async {
            let stage = Stage()
            stage.hand.passed = 0
            stage.voices.script = script
            if let parts { stage.read(parts) }
            await settle()
            await act(stage) { stage.hand.passed! += $0 }
            await settle()
            let got = stage.records.map { "\($0.app ?? "-") \($0.wordsHeard) \(String(format: "%.1f", $0.secondsHeard)) \($0.engines.map(\.rawValue).joined(separator: ",")) \($0.outcome)" }
            rows.append((name, got.joined(separator: " | "), want))
        }
        await row("stopped after 10 s of 20", [.kokoro: [.soundsLasting(20)]], [sentence], { stage, wait in wait(10); stage.speaker.silence() }, "com.example.app 4 10.0 kokoro stopped")
        await row("a pause of 5 s inside is not heard", [.kokoro: [.soundsLasting(20)]], [sentence], { stage, wait in
            wait(4); stage.speaker.togglePause(); wait(5); stage.speaker.togglePause(); wait(6); stage.speaker.silence()
        }, "com.example.app 4 10.0 kokoro stopped")
        await row("stopped in a pause", [.kokoro: [.soundsLasting(20)]], [sentence], { stage, wait in wait(5); stage.speaker.togglePause(); wait(9); stage.speaker.silence() }, "com.example.app 2 5.0 kokoro stopped")
        await row("10 s at 1.5× are 15 of the sound", [.kokoro: [.soundsLasting(20, speed: 1.5)]], [sentence], { stage, wait in wait(10); stage.speaker.silence() }, "com.example.app 6 10.0 kokoro stopped")
        await row("stopped in the second sentence", [.kokoro: [.soundsLasting(5), .soundsLasting(8)]], [short, sentence], { stage, wait in wait(8); stage.speaker.silence() }, "com.example.app 7 8.0 kokoro stopped")
        await row("to its end", [.kokoro: [.soundsLasting(5), .soundsLasting(5)]], [short, sentence], { stage, wait in
            wait(5); stage.audio.endsNext(); await settle(); wait(5); stage.audio.endsNext()
        }, "com.example.app 12 10.0 kokoro finished")
        await row("an end a moment early on the clock has every word", [.kokoro: [.soundsLasting(5)]], [short], { stage, wait in wait(4.6); stage.audio.endsNext() }, "com.example.app 4 4.6 kokoro finished")
        await row("stopped before a sound", [.kokoro: [.waits]], [sentence], { stage, wait in wait(2); stage.speaker.silence() }, "com.example.app 0 0.0  stopped")
        await row("no engine spoke", [.kokoro: [.fails(EngineError.status(400))], .system: [.fails(EngineError.noVoice)]], [sentence], { _, _ in }, "com.example.app 0 0.0  unspoken")
        await row("two engines, in the order they were heard", [.kokoro: [.soundsLasting(5), .fails(EngineError.status(400))], .system: [.soundsLasting(8)]], [short, sentence], { stage, wait in wait(9); stage.speaker.silence() }, "com.example.app 8 9.0 kokoro,system stopped")
        await row("a newer read takes over", [.kokoro: [.soundsLasting(20), .soundsLasting(20)]], [sentence], { stage, wait in
            wait(10); stage.read([sentence]); await settle(); wait(5); stage.speaker.silence()
        }, "com.example.app 4 10.0 kokoro overtaken | com.example.app 2 5.0 kokoro stopped")
        await row("the socket's read takes over", [.kokoro: [.soundsLasting(20), .soundsLasting(20)]], [sentence], { stage, wait in
            wait(10); stage.speaker.readGiven([sentence]); await settle(); wait(5); stage.speaker.silence()
        }, "com.example.app 4 10.0 kokoro overtaken | - 2 5.0 kokoro stopped")
        await row("a preview takes over, and leaves none", [.kokoro: [.soundsLasting(20), .soundsLasting(20)]], [sentence], { stage, wait in
            wait(10); _ = stage.speaker.preview("Sample.", with: .kokoro, settings: EngineConfig()); await settle(); wait(5); stage.speaker.silence()
        }, "com.example.app 4 10.0 kokoro overtaken")
        await row("a preview to its end", [.kokoro: [.soundsLasting(5)]], nil, { stage, wait in
            _ = stage.speaker.preview("Sample.", with: .kokoro, settings: EngineConfig()); await settle(); wait(5); stage.audio.endsNext()
        }, "")
        await row("a one-shot", [.kokoro: [.soundsLasting(5)]], nil, { stage, wait in
            stage.speaker.speak([sentence], only: nil, pressed: .now); await settle(); wait(5); stage.audio.endsNext()
        }, "")
        await row("the socket's read has no app", [.kokoro: [.soundsLasting(5)]], nil, { stage, wait in
            stage.speaker.readGiven([short]); await settle(); wait(5); stage.audio.endsNext()
        }, "- 4 5.0 kokoro finished")
        await row("a stop with nothing playing", [:], nil, { stage, _ in stage.speaker.silence() }, "")
        await row("a stop after the end", [.kokoro: [.soundsLasting(5)]], [short], { stage, wait in wait(5); stage.audio.endsNext(); await settle(); stage.speaker.silence() }, "com.example.app 4 5.0 kokoro finished")
        await row("the output went away: what never sounded is not heard", [.kokoro: [.soundsLasting(20), .soundsLasting(4)]], [sentence], { stage, wait in
            wait(5); stage.audio.onGone("gone")
        }, "com.example.app 2 5.0 kokoro finished")
        await row("a sentence with nothing to say before a device that goes", [.kokoro: [.soundsLasting(20), .saysNothing, .soundsLasting(4)]], [sentence, Chunk(lang: .en, text: "…"), short], { stage, wait in
            wait(5); stage.audio.onGone("gone")
        }, "com.example.app 2 5.0 kokoro finished")
        // a sentence still on its way when the device went: all of it sounds
        let start = SuspendingClock.now
        var passed = 0.0
        let audio = PlantedAudio { _ in }
        let player = Player(device: audio, settling: .seconds(60), now: { start + .milliseconds(Int(passed * 1000)) }, log: { _ in })
        var tally = ReadTally(time: Date(), app: nil)
        player.readBegan()
        tally.began(sentence.text, start: player.sound)
        try? player.schedule(Data(count: 20 * 48000), EngineConfig())
        tally.ended(end: player.sound)
        tally.began(short.text, start: player.sound)
        passed = 5
        audio.onGone("gone")
        try? player.schedule(Data(count: 4 * 48000), EngineConfig())
        tally.ended(end: player.sound)
        tally.began(sentence.text, start: player.sound)
        let words = { (seconds: Double) -> String in
            passed = 5 + seconds
            return "\(tally.record(.stopped, heard: 0, position: player.played.position, sound: player.sound, dropped: player.dropped).wordsHeard)"
        }
        rows.append(("the device gone: what it had", words(0), "2"))
        rows.append(("the one on its way, by half", words(2), "4"))
        rows.append(("the pill stands where the voice is, the lost stretch past", String(format: "%.1f", player.head), "22.0"))
        rows.append(("the one on its way, whole", words(4), "6"))
        try? player.schedule(Data(count: 8 * 48000), EngineConfig())
        tally.ended(end: player.sound)
        passed += 1
        player.stop()
        // the page's meter: the sound past over the whole read's sound, the chunks not rendered yet guessed by their letters
        var at = 0.0
        let meter = Player(device: PlantedAudio { _ in }, settling: .seconds(60), now: { start + .milliseconds(Int(at * 1000)) }, log: { _ in })
        let share = { meter.heardShare.map { String(format: "%.2f", $0) } ?? "-" }
        meter.readBegan(letters: 200)
        rows.append(("the meter before any sound", share(), "-"))
        meter.chunkBegan(letters: 100, from: 0)
        try? meter.schedule(Data(count: 4 * 48000), EngineConfig())
        meter.chunkEnded(letters: 100)
        at = 1
        rows.append(("the meter a second into the first of two chunks counts the second", share(), "0.12"))
        meter.chunkBegan(letters: 100, from: 4)
        try? meter.schedule(Data(count: 4 * 48000), EngineConfig())
        meter.chunkEnded(letters: 100)
        rows.append(("the meter holds as the second chunk renders", share(), "0.12"))
        at = 6
        rows.append(("the meter six seconds into eight", share(), "0.75"))
        at = 20
        rows.append(("the meter past the end holds at one", share(), "1.00"))
        meter.stop()
        // a guess that grows never moves it back: the second chunk renders longer than its letters said
        at = 0
        meter.readBegan(letters: 200)
        meter.chunkBegan(letters: 100, from: 0)
        try? meter.schedule(Data(count: 4 * 48000), EngineConfig())
        meter.chunkEnded(letters: 100)
        at = 2
        rows.append(("the meter two seconds into a guessed eight", share(), "0.25"))
        meter.chunkBegan(letters: 100, from: 4)
        try? meter.schedule(Data(count: 8 * 48000), EngineConfig())
        meter.chunkEnded(letters: 100)
        rows.append(("the meter holds when the read turns out longer", share(), "0.25"))
        meter.stop()
        // a streaming voice: half a second of a 100-letter chunk came, the rest is guessed at 0.07 s a letter
        at = 0
        meter.readBegan(letters: 100)
        meter.chunkBegan(letters: 100, from: 0)
        try? meter.schedule(Data(count: 24000), EngineConfig())
        at = 0.3
        rows.append(("the meter of a chunk still streaming guesses its whole", share(), "0.04"))
        meter.stop()
        // a chunk no voice spoke leaves the guess
        at = 0
        meter.readBegan(letters: 200)
        meter.chunkBegan(letters: 100, from: 0)
        try? meter.schedule(Data(count: 4 * 48000), EngineConfig())
        meter.chunkEnded(letters: 100)
        meter.chunkEnded(letters: 100)
        at = 4
        rows.append(("the meter of a read whose last chunk no voice spoke ends at one", share(), "1.00"))
        meter.stop()
        var short12 = 0
        for seed in 1...2000 {
            var whole = ReadTally(time: Date(), app: nil), at = 0.0, said = 0
            for index in 0..<12 {
                let count = 1 + (seed * 7 + index * 13) % 40
                whole.began(Array(repeating: "word", count: count).joined(separator: " "), start: at)
                at += Double(1 + (seed * 7919 + index * 104_729) % 240_000) / 24000
                whole.ended(end: at)
                said += count
            }
            if whole.record(.finished, heard: at, position: at, sound: at).wordsHeard != said { short12 += 1 }
        }
        rows.append(("2000 reads to their end, every word", "\(short12) short", "0 short"))
        var ten = ReadTally(time: Date(), app: nil)
        ten.began(Array(repeating: "word", count: 10).joined(separator: " "), start: 0)
        ten.ended(end: 10)
        rows.append(("a stop at 57 % of a ten-word sentence, rounded down", "\(ten.record(.stopped, heard: 5.7, position: 5.7, sound: 10).wordsHeard)", "5"))
        rows.append(("a second one that goes takes its own alone", "\(tally.record(.stopped, heard: 0, position: player.played.position, sound: player.sound, dropped: player.dropped).wordsHeard) \(player.dropped)", "7 [Range(5.0..<20.0), Range(25.0..<32.0)]"))
        let cut = await cutRecordFailures()
        return check("read record", rows) + recordFileFailures() + cut
    }

    static func playStateFailures() async -> Int {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("x-speak-state-\(ProcessInfo.processInfo.processIdentifier)")
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }
        let path = folder.appendingPathComponent("state.json").path
        let pair = { () -> String in
            guard let data = FileManager.default.contents(atPath: path), let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return "none" }
            return "\(json["speaking"] as? Bool ?? false) \(json["paused"] as? Bool ?? false)"
        }
        let status = { (speaker: Speaker) in "\(speaker.isSpeaking) \(speaker.isPaused)" }
        var rows: [(name: String, got: String, want: String)] = []

        // a start, a pause, a resume and a silence: the file after each, and the socket's pair beside it
        let stage = Stage()
        let file = PlayStateFile(path: path) { _ in }
        stage.playFile = file
        stage.voices.script[.kokoro] = [.waits, .waits, .waits]
        var seen: [String] = []
        let note = { file.flush(); seen.append("\(pair()) = \(status(stage.speaker))") }
        await stage.readThen("Hello.") { _ in note() }
        stage.speaker.togglePause(); note()
        stage.speaker.togglePause(); note()
        stage.speaker.silence(); await settle(); note()
        rows.append(("a start, a pause, a resume and a silence", seen.joined(separator: " | "),
                     "true false = true false | true true = true true | true false = true false | false false = false false"))
        // ⏸ and ■ with nothing playing change no pair, and neither does a read over a playing one (⏸ is a toggle, so a
        // paused read never gets a second pause): the file keeps its time
        let modified = { (try? FileManager.default.attributesOfItem(atPath: path))?[.modificationDate] as? Date }
        let idle = modified()
        try? await Task.sleep(for: .milliseconds(20))
        stage.speaker.togglePause(); stage.speaker.silence(); await settle(); file.flush()
        let idleKept = idle != nil && idle == modified()
        await stage.readThen("Again.") { _ in }
        file.flush()
        let playing = modified()
        try? await Task.sleep(for: .milliseconds(20))
        stage.speaker.read(Stage.chunks("Over."), from: "com.example.app", pressed: .now); await settle(); file.flush()
        rows.append(("no change writes nothing: ⏸ and ■ at rest, a read over a playing one", "\(idleKept) \(stage.speaker.isSpeaking && playing == modified())", "true true"))
        stage.speaker.silence(); await settle()

        // a reader in a loop while the writer writes sees only whole files
        let reader = Task.detached { () -> Int in
            var broken = 0
            for _ in 0..<2000 {
                if let data = FileManager.default.contents(atPath: path), (try? JSONSerialization.jsonObject(with: data)) == nil { broken += 1 }
            }
            return broken
        }
        for index in 0..<2000 { file.write(PlayState(speaking: index % 2 == 0, paused: index % 3 == 0)) }
        file.flush()
        rows.append(("a reader never sees half a file", "\(await reader.value) broken", "0 broken"))
        rows.append(("no temp file is left", "\((try? FileManager.default.contentsOfDirectory(atPath: folder.path))?.filter { $0.hasSuffix(".tmp") }.count ?? -1)", "0"))

        // pause, resume and silence from many tasks while a short read ends: the file ends equal to the socket's pair
        var equal = 0
        for _ in 0..<20 {
            let busy = Stage()
            busy.playFile = file
            // a stale pair on disk, so a run whose writes never came reads red
            file.write(PlayState(speaking: true, paused: true))
            await busy.readThen("Hello.") { _ in }
            await withTaskGroup(of: Void.self) { group in
                for index in 0..<200 {
                    group.addTask { @MainActor in
                        switch index % 3 {
                        case 0: busy.speaker.togglePause()
                        case 1: busy.speaker.togglePause()
                        default: busy.speaker.silence()
                        }
                    }
                }
                group.addTask { @MainActor in busy.audio.endsNext() }
            }
            await settle()
            file.flush()
            if pair() == status(busy.speaker) { equal += 1 }
        }
        rows.append(("200 commands from many tasks, 20 runs: the file is the socket's pair", "\(equal) of 20", "20 of 20"))

        // a daemon killed mid-read left speaking on disk; a fresh one starts idle
        file.write(PlayState(speaking: true, paused: false))
        file.flush()
        let left = pair()
        let fresh = PlayStateFile(path: path) { _ in }
        fresh.started()
        fresh.flush()
        rows.append(("a fresh daemon starts idle on disk", "\(left) → \(pair())", "true false → false false"))

        // a folder it cannot write to: each read plays, one line names it, a read over another and a later read too
        var said: [String] = []
        let locked = Stage()
        locked.playFile = PlayStateFile(path: "/nonexistent/x-speak/state.json") { said.append($0) }
        locked.voices.script[.kokoro] = [.waits, .waits, .waits]
        await locked.readThen("Hello.") { $0.togglePause(); $0.togglePause() }
        let first = "\(locked.speaker.isSpeaking)"
        locked.speaker.read(Stage.chunks("Over."), from: "com.example.app", pressed: .now); await settle()
        locked.speaker.togglePause(); locked.speaker.silence(); await settle()
        await locked.readThen("Later.") { $0.togglePause() }
        locked.playFile?.flush()
        rows.append(("a write that fails: each read plays, one line names it", "\(first) \(said.count) \(said.allSatisfy { $0.hasPrefix("play state: not written") })", "true 3 true"))

        // a rename that fails (a folder where the file goes): the temp file it wrote is gone
        let blocked = folder.appendingPathComponent("blocked")
        try? FileManager.default.createDirectory(at: blocked.appendingPathComponent("state.json"), withIntermediateDirectories: true)
        var renames: [String] = []
        let refused = PlayStateFile(path: blocked.appendingPathComponent("state.json").path) { renames.append($0) }
        refused.started()
        refused.flush()
        rows.append(("a rename that fails leaves no temp file", "\(renames.count) \((try? FileManager.default.contentsOfDirectory(atPath: blocked.path))?.filter { $0.hasSuffix(".tmp") }.count ?? -1)", "1 0"))
        return check("play state file", rows)
    }

    static func recordFileFailures() -> Int {
        let path = FileManager.default.temporaryDirectory.appendingPathComponent("x-speak-reads-\(ProcessInfo.processInfo.processIdentifier)").path
        defer { try? FileManager.default.removeItem(atPath: path) }
        var said: [String] = []
        let records = ReadRecords(path: path) { said.append($0) }
        var tally = ReadTally(time: Date(timeIntervalSince1970: 0), app: "com.example.app")
        tally.began("Purple kettles whistle loudly.", start: 0)
        tally.heard(.kokoro)
        records.add(tally.record(.stopped, heard: 10.04, position: 10, sound: 20))
        records.add(ReadTally(time: Date(timeIntervalSince1970: 0), app: nil).record(.finished, heard: 0, position: 0, sound: 0))
        let file = (try? String(contentsOfFile: path, encoding: .utf8)) ?? ""
        let rights = (try? FileManager.default.attributesOfItem(atPath: path))?[.posixPermissions] as? Int ?? 0
        ReadRecords(path: "/nonexistent/reads.jsonl") { said.append($0) }.add(tally.record(.stopped, heard: 0, position: 0, sound: 0))
        return check("read record file", [
            ("two lines", file, """
            {"app":"com.example.app","charsCut":{},"engines":["kokoro"],"outcome":"stopped","schema":1,"secondsHeard":10,"time":"1970-01-01T00:00:00Z","timesCut":{},"wordsHeard":2}
            {"app":null,"charsCut":{},"engines":[],"outcome":"unspoken","schema":1,"secondsHeard":0,"time":"1970-01-01T00:00:00Z","timesCut":{},"wordsHeard":0}

            """),
            ("no word of the read", "\(["Purple", "kettles", "whistle"].filter { file.localizedCaseInsensitiveContains($0) })", "[]"),
            ("dima's alone", String(rights, radix: 8), "600"),
            ("a file that cannot be written is said", said.joined(separator: " | "), "read record: not written — No such file or directory"),
        ])
    }

    // a press's whole text goes through the cleaner before it is chunked: the record counts every cut, heard or not
    static func cutRecordFailures() async -> Int {
        let path = FileManager.default.temporaryDirectory.appendingPathComponent("x-speak-cuts-\(ProcessInfo.processInfo.processIdentifier)").path
        defer { try? FileManager.default.removeItem(atPath: path) }
        let text = "Open ~/projects/bytes/apps/speak/FTR.md and 123e4567-e89b-12d3-a456-426614174000, then file:///tmp/notes.md at 4b5f70f8 for pid 2365. Then 9f3c2a1b too."
        let stage = Stage()
        stage.voices.script = [.kokoro: [.soundsLasting(5), .soundsLasting(5)]]
        stage.read(spokenChunks(of: text))
        await settle()
        stage.speaker.silence()
        await settle()
        let records = ReadRecords(path: path) { _ in }
        stage.records.forEach(records.add)
        let file = (try? String(contentsOfFile: path, encoding: .utf8)) ?? ""
        let line = (try? JSONSerialization.jsonObject(with: Data(file.utf8))) as? [String: Any] ?? [:]
        let sorted = { (key: String) in ((line[key] as? [String: Int]) ?? [:]).sorted { $0.key < $1.key }.map { "\($0.key) \($0.value)" }.joined(separator: ", ") }
        let words = text.split { !$0.isLetter && !$0.isNumber }.filter { $0.count > 3 }.map(String.init)
        let ending = spokenChunks(of: "Edit ~/projects/bytes/apps/speak/FTR.md.\nThen /tmp/a/b.txt")[0].cuts
        let nested = spokenChunks(of: "See ~/.claude/projects/-Users-dima/85cdb92d-a07b-4a2c-be97-1c13746315be/tool-results/b7.txt now.")[0].cuts
        return check("read record, the cut", [
            ("characters by kind, as the matched text's length", sorted("charsCut"), "fileLinks 20, gitHashes 16, longIds 36, paths 34, pids 5"),
            ("times by kind, a sentence never heard included", sorted("timesCut"), "fileLinks 1, gitHashes 2, longIds 1, paths 1, pids 1"),
            ("no word of the text", "\(words.filter { file.range(of: "\\b\($0)\\b", options: .regularExpression) != nil })", "[]"),
            ("an id inside a path is the path's, counted once", "\(nested.chars.count) kind, \(nested.chars[.paths] ?? 0) characters, \(nested.times[.paths] ?? 0) time", "1 kind, 87 characters, 1 time"),
            ("a path that ends a sentence or a line keeps its dot out", "\(ending.chars[.paths] ?? 0) characters, \(ending.times[.paths] ?? 0) times", "46 characters, 2 times"),
        ])
    }

    static func playerFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        let row = { (name: String, act: (Player, PlantedAudio, Stage) async throws -> Void, want: String) in
            let stage = Stage()
            do { try await act(stage.player, stage.audio, stage) } catch { stage.calls.append("threw \(error)") }
            await settle()
            rows.append((name, stage.transcript, want))
        }
        await row("the first sound starts the device", { player, _, _ in try player.schedule(pcm, EngineConfig(gain: 2)) }, "speed 1.0 | start | play | sound gain 2.0")
        await row("the second finds it playing", { player, _, _ in try player.schedule(pcm, EngineConfig()); try player.schedule(pcm, EngineConfig()) },
                  "speed 1.0 | start | play | sound | speed 1.0 | sound")
        await row("half a sample is no sound", { player, _, stage in
            try player.schedule(Data([0]), EngineConfig())
            stage.calls.append("\(player.isPlaying)")
        }, "speed 1.0 | false")
        await row("a device that does not start", { player, audio, stage in
            audio.refuses = true
            do { try player.schedule(pcm, EngineConfig()) } catch { stage.calls.append("threw") }
            stage.calls.append("\(player.isPlaying)")
        }, "speed 1.0 | start | threw | false")
        await row("drained waits for the last sound", { player, audio, stage in
            try player.schedule(pcm, EngineConfig())
            try player.schedule(pcm, EngineConfig())
            Task { await player.drained(); stage.calls.append("drained") }
            await settle()
            audio.endsNext()
            await settle()
            stage.calls.append("one left")
            audio.endsNext()
        }, "speed 1.0 | start | play | sound | speed 1.0 | sound | one left | drained")
        await row("a drain whose wait is cancelled ends", { player, _, stage in
            try player.schedule(pcm, EngineConfig())
            let wait = Task { await player.drained(); stage.calls.append("over") }
            await settle()
            wait.cancel()
        }, "speed 1.0 | start | play | sound | over")
        await row("a drain asked for by a cancelled task ends at once", { player, _, stage in
            try player.schedule(pcm, EngineConfig())
            Task { await player.drained(); stage.calls.append("over") }.cancel()
        }, "speed 1.0 | start | play | sound | over")
        await row("drained with nothing scheduled", { player, _, stage in await player.drained(); stage.calls.append("drained") }, "drained")
        await row("a sound keeps its speed to its end, whatever is scheduled behind it", { player, audio, stage in
            for speed in [1, 1.5, 1.5, 1] {
                var settings = EngineConfig()
                settings.speed = speed
                try player.schedule(pcm, settings)
            }
            for _ in 0..<3 {
                stage.calls.append("sound ends")
                audio.endsNext()
                await settle()
            }
        }, "speed 1.0 | start | play | sound | sound | sound | sound | sound ends | speed 1.5 | sound ends | sound ends | speed 1.0")
        await row("a late sound after a stop never restarts the output, which rests", { _, audio, _ in
            let player = Player(device: audio, settling: .milliseconds(20), log: { _ in })
            let (pieces, line) = Pieces.makeStream()
            // the line ends when its reader goes, sooner or later
            line.onTermination = nil
            let reading = Task { _ = try await play(pieces, of: Chunk(lang: .en, text: "Hi"), into: player, settings: { EngineConfig() }, deadline: nil) {} }
            line.yield(Rendered(pcm: pcm))
            await settle()
            line.yield(Rendered(pcm: pcm))
            reading.cancel()
            player.stop()
            _ = await reading.result
            try? await Task.sleep(for: .milliseconds(60))
        }, "speed 1.0 | start | play | sound | stop | rest")
        await row("a gap mid-read is named", { player, audio, _ in
            try player.schedule(pcm, EngineConfig())
            audio.endsNext()
            await settle()
            try player.schedule(pcm, EngineConfig())
        }, "speed 1.0 | start | play | sound | speed 1.0 | «silence: N ms mid-read» | sound")
        await row("a gap between reads is not", { player, audio, _ in
            try player.schedule(pcm, EngineConfig())
            audio.endsNext()
            await settle()
            player.idle()
            try player.schedule(pcm, EngineConfig())
        }, "speed 1.0 | start | play | sound | rest | speed 1.0 | start | play | sound")
        await row("a stop ends the wait and drops what is scheduled", { _, audio, stage in
            // it rests after the row's end: the two orders of the rest and the wait's end are both right
            let player = Player(device: audio, settling: .seconds(60), log: { _ in })
            try player.schedule(pcm, EngineConfig())
            Task { await player.drained(); stage.calls.append("drained") }
            await settle()
            player.stop()
            stage.calls.append("\(player.isPlaying)")
        }, "speed 1.0 | start | play | sound | stop | false | drained")
        await row("a stop's late rest leaves the output the next read warmed", { _, audio, _ in
            let player = Player(device: audio, settling: .milliseconds(20), log: { _ in })
            try player.schedule(pcm, EngineConfig())
            player.stop()
            player.warm()
            try? await Task.sleep(for: .milliseconds(60))
        }, "speed 1.0 | start | play | sound | stop")
        await row("a stopped sound's late end is not the next one's", { player, audio, stage in
            try player.schedule(pcm, EngineConfig())
            player.stop()
            try player.schedule(pcm, EngineConfig())
            audio.endsNext()
            await settle()
            stage.calls.append("\(player.isPlaying)")
        }, "speed 1.0 | start | play | sound | stop | speed 1.0 | play | sound | true")
        await row("idle while something is scheduled holds on", { player, _, _ in try player.schedule(pcm, EngineConfig()); player.idle() }, "speed 1.0 | start | play | sound")
        await row("the output went away", { player, audio, _ in try player.schedule(pcm, EngineConfig()); audio.onGone("gone") },
                  "speed 1.0 | start | play | sound | «audio: gone, engine released» | stop | release | rest")
        await row("paused mid-sound: the next one waits", { player, _, _ in
            try player.schedule(pcm, EngineConfig())
            player.pause()
            try player.schedule(pcm, EngineConfig())
            player.resume()
        }, "speed 1.0 | start | play | sound | pause | speed 1.0 | sound | play")
        await row("paused before the first sound", { player, _, _ in
            player.pause()
            try player.schedule(pcm, EngineConfig())
            player.resume()
        }, "pause | speed 1.0 | start | sound | play")
        await row("resumed before the first sound: a resting device is not played", { player, _, _ in player.pause(); player.resume() }, "pause")
        await row("a pause between two sounds is no gap", { player, audio, _ in
            try player.schedule(pcm, EngineConfig())
            audio.endsNext()
            await settle()
            player.pause()
            try? await Task.sleep(for: .milliseconds(400))
            player.resume()
            try player.schedule(pcm, EngineConfig())
        }, "speed 1.0 | start | play | sound | pause | speed 1.0 | play | «silence: N ms mid-read» | sound")
        return check("player", rows)
    }

    // a planted second hand: the sounds below last as long as it is moved between their start and their end
    static func playClockFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        func row(_ name: String, _ act: (Player, PlantedAudio, (Double) -> Void) async throws -> Void, _ want: String) async {
            let start = SuspendingClock.now
            var passed = 0.0
            let audio = PlantedAudio { _ in }
            let player = Player(device: audio, settling: .seconds(60), now: { start + .milliseconds(Int(passed * 1000)) }, log: { _ in })
            player.readBegan()
            do { try await act(player, audio) { passed += $0 } } catch { rows.append((name, "\(error)", want)); return }
            rows.append((name, String(format: "%.1f %.1f", player.played.heard, player.played.position), want))
        }
        let at = { (speed: Double) in
            var settings = EngineConfig()
            settings.speed = speed
            return settings
        }
        await row("ten seconds", { player, _, wait in try player.schedule(pcm, at(1)); wait(10) }, "10.0 10.0")
        await row("ten seconds at 1.5×", { player, _, wait in try player.schedule(pcm, at(1.5)); wait(10) }, "10.0 15.0")
        await row("a pause of 5 s inside is not heard", { player, _, wait in
            try player.schedule(pcm, at(1))
            wait(4); player.pause(); wait(5); player.resume(); wait(6)
        }, "10.0 10.0")
        await row("what is scheduled in a pause is not heard yet", { player, _, wait in
            player.pause()
            try player.schedule(pcm, at(1))
            wait(3); player.resume(); wait(2)
        }, "2.0 2.0")
        await row("nothing scheduled: a resume starts no clock", { player, _, wait in player.pause(); player.resume(); wait(3) }, "0.0 0.0")
        await row("a resume of what plays loses nothing", { player, _, wait in try player.schedule(pcm, at(1)); wait(3); player.resume(); wait(2) }, "5.0 5.0")
        await row("a gap between two sounds is not heard", { player, audio, wait in
            try player.schedule(pcm, at(1))
            wait(2); audio.endsNext(); await settle(); wait(7)
            try player.schedule(pcm, at(1))
            wait(3)
        }, "5.0 5.0")
        await row("two sounds in a row are one run", { player, audio, wait in
            try player.schedule(pcm, at(1)); try player.schedule(pcm, at(1))
            wait(2); audio.endsNext(); await settle(); wait(2); audio.endsNext(); await settle(); wait(9)
        }, "4.0 4.0")
        await row("a speed changed on the way counts once its sound begins", { player, audio, wait in
            try player.schedule(pcm, at(1))
            wait(4)
            try player.schedule(pcm, at(2))
            wait(1); audio.endsNext(); await settle(); wait(2)
        }, "7.0 9.0")
        await row("a speed set in a gap runs nothing", { player, audio, wait in
            try player.schedule(pcm, at(1))
            wait(1); audio.endsNext(); await settle(); wait(5)
            try player.schedule(Data(), at(2))
            wait(5)
        }, "1.0 1.0")
        await row("a stop holds it", { player, _, wait in try player.schedule(pcm, at(1)); wait(4); player.stop(); wait(6) }, "4.0 4.0")
        await row("an output that went away holds it", { player, audio, wait in try player.schedule(pcm, at(1)); wait(4); audio.onGone("gone"); wait(6) }, "4.0 4.0")
        await row("a read that begins starts over", { player, _, wait in try player.schedule(pcm, at(1)); wait(4); player.stop(); player.readBegan() }, "0.0 0.0")
        let stage = Stage()
        stage.voices.script[.kokoro] = [.sounds]
        stage.read("Hello.")
        await settle()
        try? await Task.sleep(for: .milliseconds(30))
        let first = stage.player.played.heard
        stage.read("Bye.")
        rows.append(("a read that takes over starts over", "\(first > 0.02) \(stage.player.played.heard < first)", "true true"))
        return check("play clock", rows)
    }
}

// the tasks in flight run until they wait on something
