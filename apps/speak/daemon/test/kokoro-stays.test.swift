// a slow kokoro costs the sentence it was slow on, and no other: who reads what, who is asked for what, what it costs
import Foundation

@MainActor
enum KokoroStaysTest {
    static func failures() async -> Int { await readerFailures() + askFailures() + costFailures() }

    private static let slow = Step.after(4000)
    private static let five = Stage.chunks("One. Two. Three. Four. Five.")
    // cut at its comma: «She said it was green,» and «but it never ran.»
    private static let cut = spokenChunks(of: "She said it was green, but it never ran. Two. Three.")

    private static func stage(_ script: [Engine: [Step]], _ chain: [Engine] = [.kokoro, .fish, .system]) -> Stage {
        let stage = Stage()
        stage.chain = chain
        stage.namesEngines = true
        stage.voices.script = script
        return stage
    }

    // the voice of each chunk in turn, a new read after a bar
    private static func readers(_ stage: Stage) -> String {
        stage.calls.compactMap { call in
            if call.hasPrefix("pill "), Int(call.dropFirst(5)).map({ $0 > 1 }) == true { return "|" }
            return call.hasPrefix("«read ") && call.contains(" → ") ? String(call.dropLast().split(separator: " ").last!) : nil
        }.joined(separator: " ")
    }

    // every ask, and what was asked ahead
    private static func asks(_ stage: Stage) -> String {
        stage.calls.filter { call in Engine.allCases.contains { call.hasPrefix("\($0.rawValue) ") || call.hasPrefix("ahead \($0.rawValue) ") } }.joined(separator: " | ")
    }

    static func readerFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        func row(_ name: String, _ script: [Engine: [Step]], chain: [Engine] = [.kokoro, .fish, .system], _ reads: [[Chunk]], _ want: String) async {
            let stage = stage(script, chain)
            for parts in reads {
                stage.read(parts)
                await settle()
            }
            let off = stage.calls.contains { $0.contains(", off ") } ? ", benched" : ""
            rows.append((name, readers(stage) + off, want))
        }
        let next = Stage.chunks("Next.")
        await row("slow on the first sentence", [.kokoro: [slow]], [five, next], "fish kokoro kokoro kokoro kokoro | kokoro")
        await row("slow on a middle sentence", [.kokoro: [.plays, .plays, slow]], [five, next], "kokoro kokoro fish kokoro kokoro | kokoro")
        await row("slow on the last sentence", [.kokoro: [.plays, .plays, .plays, .plays, slow]], [five, next], "kokoro kokoro kokoro kokoro fish | kokoro")
        await row("slow on the first piece of a cut sentence: the cover reads both", [.kokoro: [slow]], [cut, next], "fish fish kokoro kokoro | kokoro")
        await row("slow on the second piece: the cover reads that one alone", [.kokoro: [.plays, slow]], [cut, next], "kokoro fish kokoro kokoro | kokoro")
        await row("slow on both pieces: asked for the first alone", [.kokoro: [slow, slow]], [cut, next], "fish fish fish kokoro | kokoro")
        await row("a cover that breaks between the pieces: kokoro is asked again", [.kokoro: [slow], .fish: [.plays, .fails(EngineError.status(422))]], [cut], "fish kokoro kokoro kokoro")
        let long = spokenChunks(of: "Hi. " + Array(repeating: "word", count: 150).joined(separator: " ") + ". End.")
        await row("slow on a sentence of three pieces: the cover reads them all", [.kokoro: [.plays, slow]], [long], "kokoro fish fish fish kokoro")
        await row("slow on ten sentences: each is asked of it, none turns it off", [.kokoro: Array(repeating: slow, count: 10)], [Stage.chunks("A. B. C. D. E. F. G. H. I. J."), next], Array(repeating: "fish", count: 10).joined(separator: " ") + " | kokoro")
        await row("slow on every second sentence", [.kokoro: [slow, .plays, slow, .plays, slow]], [five], "fish kokoro fish kokoro fish")
        await row("behind a cloud voice that missed, it leads from its cover on", [.kokoro: [slow], .fish: [.fails(EngineError.timeout)]], chain: [.fish, .kokoro, .system], [five], "system kokoro kokoro kokoro kokoro")
        await row("a cover kept from before hands back too", [.kokoro: [slow], .fish: [.kept]], [five], "fish kokoro kokoro kokoro kokoro")
        await row("its server gone as the read begins: the cover keeps the read", [.kokoro: [.fails(URLError(.cannotConnectToHost))]], [five], "fish fish fish fish fish, benched")
        await row("its server gone in the read: the read goes on", [.kokoro: [.plays, .fails(URLError(.cannotConnectToHost))]], [five], "kokoro fish fish fish fish, benched")
        return check("kokoro stays", rows)
    }

    static func askFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        func row(_ name: String, _ script: [Engine: [Step]], chain: [Engine] = [.kokoro, .fish, .system], keyless: Set<Engine> = [], _ parts: [Chunk], _ want: String) async {
            let stage = stage(script, chain)
            stage.voices.keyless = keyless
            stage.read(parts)
            await settle()
            rows.append((name, asks(stage).replacingOccurrences(of: "in (8[0-9][0-9]|900)", with: "in 900", options: .regularExpression).replacingOccurrences(of: "in 299[0-9]", with: "in 3000", options: .regularExpression), want))
        }
        let two = Stage.chunks("One. Two.")
        await row("kokoro first, nothing before it", [:], two, "kokoro One. in 3000 | kokoro Two. in 3000")
        await row("the cover asks for its sentence alone, kokoro for the next while it plays", [.kokoro: [slow]], two,
                  "kokoro One. in 3000 | fish One. in 900 | ahead kokoro Two. | kokoro Two. in 3000")
        await row("the cover asks for the second piece of its sentence", [.kokoro: [slow]], Array(cut.prefix(3)),
                  "kokoro She said it was green, in 3000 | fish She said it was green, in 900 | ahead fish but it never ran. | fish but it never ran. in 3000 | ahead kokoro Two. | kokoro Two. in 3000")
        await row("no voice after it has a key: it is waited for", [.kokoro: [slow]], chain: [.kokoro, .fish], keyless: [.fish], [two[0]], "kokoro One.")
        await row("every cover fails: it is asked again and waited for", [.kokoro: [slow, slow], .fish: [.fails(EngineError.status(500))], .system: [.fails(EngineError.noVoice)]], [two[0]],
                  "kokoro One. in 3000 | fish One. in 900 | system One. | kokoro One.")
        await row("a text it refused is not asked again", [.kokoro: [.fails(EngineError.status(400))], .fish: [.fails(EngineError.status(422))], .system: [.fails(EngineError.noVoice)]], [two[0]],
                  "kokoro One. in 3000 | fish One. in 900 | system One.")
        await row("its server dies on the first sentence: the cover leads the read", [.kokoro: [.fails(URLError(.networkConnectionLost)), .fails(URLError(.cannotConnectToHost))]], two,
                  "kokoro One. in 3000 | kokoro One. in 3000 | fish One. in 900 | ahead fish Two. | fish Two. in 3000")
        await row("its server gone in the read: the voice that stands in is steady, and asks ahead", [.kokoro: [.plays, .fails(URLError(.cannotConnectToHost))], .fish: [.plays, .after(1500)]], Stage.chunks("One. Two. Three. Four."),
                  "kokoro One. in 3000 | kokoro Two. in 3000 | fish Two. in 900 | ahead fish Three. | fish Three. in 3000 | ahead fish Four. | fish Four. in 3000")
        // a break 150 ms in: the second ask gets what is left of the one wait
        let late = stage([.kokoro: [.failsLate(EngineError.status(500))]])
        late.read("One.")
        try? await Task.sleep(for: .milliseconds(250))
        let waits = asks(late).matches(of: #/in (\d+)/#).map { Int($0.output.1)! }
        rows.append(("a late break: its second ask gets what is left of the 3 s", "\(waits.count) \(waits.first ?? 0) \((2500...2850).contains(waits.last ?? 0))", "2 3000 true"))
        return check("kokoro's asks", rows)
    }

    // each error of kokoro, and what it costs: one read of three sentences, then one of one
    static func costFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        func row(_ name: String, _ steps: [Step], _ want: String) async {
            let stage = stage([.kokoro: steps])
            stage.read("One. Two. Three.")
            await settle()
            stage.read("Next.")
            await settle()
            let restarts = stage.calls.filter { $0 == "revive kokoro" }.count
            let state = stage.speaker.health()["kokoro"]!.state.rawValue
            rows.append((name, "\(readers(stage)), \(state)\(restarts > 0 ? ", revived \(restarts)" : "")", want))
        }
        let status = { Step.fails(EngineError.status($0)) }, lost = Step.fails(URLError(.networkConnectionLost))
        await row("3 s run out", [.fails(EngineError.timeout)], "fish kokoro kokoro | kokoro, live")
        await row("the request's own timeout", [.fails(URLError(.timedOut))], "fish kokoro kokoro | kokoro, live")
        await row("a cancel nobody asked for", [.fails(CancellationError())], "fish kokoro kokoro | kokoro, live")
        await row("a refused text", [status(400)], "fish kokoro kokoro | kokoro, live")
        await row("an answer with no sound", [.fails(EngineError.noSound)], "fish kokoro kokoro | kokoro, live")
        await row("one 5xx: asked once more", [status(500)], "kokoro kokoro kokoro | kokoro, live")
        await row("one lost connection: asked once more", [lost], "kokoro kokoro kokoro | kokoro, live")
        await row("two in a row cost the sentence", [status(500), lost], "fish kokoro kokoro | kokoro, live")
        await row("the third in a row benches", [status(500), lost, status(503)], "fish fish fish | fish, benched, revived 1")
        await row("a sentence it spoke starts the count again", [status(500), status(500), .plays, status(500), status(500)], "fish kokoro fish | kokoro, live")
        await row("a slow one between leaves the count", [status(500), status(500), slow, status(500)], "fish fish fish | fish, benched, revived 1")
        await row("a refused connection restarts and benches at once", [.fails(URLError(.cannotConnectToHost))], "fish fish fish | fish, benched, revived 1")
        await row("a sentence broken off in its middle is read by nobody again", [.failsMidChunk(EngineError.status(500))], "off kokoro kokoro | kokoro, live")
        for (name, step) in [("5xx", status(500)), ("hang", .fails(EngineError.timeout)), ("refused connection", .fails(URLError(.cannotConnectToHost)))] {
            let stage = stage([.kokoro: [step, step, step, step]])
            for _ in 0..<3 {
                _ = stage.speaker.preview("Sample.", with: .kokoro, settings: EngineConfig())
                await settle()
            }
            rows.append(("a preview's \(name) counts for nothing", stage.speaker.health()["kokoro"]!.state.rawValue, "live"))
        }
        func tells(_ name: String, _ steps: [Step], _ reads: [[Chunk]], _ want: String) async {
            let stage = stage([.kokoro: steps])
            for parts in reads {
                stage.read(parts)
                await settle()
            }
            rows.append((name, stage.calls.filter { $0.contains("covered") }.joined(separator: " | ").replacingOccurrences(of: "[0-9]+ ms", with: "N ms", options: .regularExpression), want))
        }
        await tells("the log counts each read's own", [slow, .plays, slow, .plays, slow], [Stage.chunks("One. Two. Three. Four."), Stage.chunks("Five.")],
                    "«read 1: 2 sentences covered, silence before each N ms, N ms» | «read 2: 1 sentence covered, silence before each N ms»")
        await tells("a cut sentence covered whole counts once", [slow], [cut], "«read 1: 1 sentence covered, silence before each N ms»")
        await tells("and so does one whose second piece alone was", [.plays, slow], [cut], "«read 1: 1 sentence covered, silence before each N ms»")
        return check("kokoro's costs", rows)
    }
}
