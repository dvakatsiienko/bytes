// the daemon's tests, one binary. golden.json is dima's real text (tickets, commits, a url and a path
// mid-sentence) and what a voice should receive for it; the argv cases guard the launchd job's flags; the
// config cases guard the load line; config, chain and seams.test.swift hold the rest of the core. usage: daemon-test <golden.json> <config.json> <contract folder>
import Foundation

struct Golden: Decodable {
    let cases: [Case]
}

struct Case: Decodable {
    let `in`: String
    let out: [[String]]
    // the cleaner's rules this case turns off; such a case reads otherwise with every rule on
    var off: [String]?
    var dictionary: [String: String]?
    // the next list item's marker accessibility says the selection only touched
    var next: String?
    // each spoken word, in order, and the part of `in` it lights
    var words: [Word]?

    struct Word: Decodable, Equatable, CustomStringConvertible {
        let say: String
        let from: Int
        let to: Int
        var description: String { "\(say)→\(from)..<\(to)" }
    }

    var cleaner: Cleaner {
        Cleaner(off: Set((off ?? []).compactMap(CleanerRule.init)), dictionary: (dictionary ?? [:]).map { Cleaner.Entry(word: $0.key, say: $0.value) })
    }

    static func load(_ path: String) throws -> [Case] { try JSONDecoder().decode(Golden.self, from: Data(contentsOf: URL(fileURLWithPath: path))).cases }
}

@main
struct DaemonTest {
    @MainActor
    static func main() async throws {
        var failed = try goldenFailures(CommandLine.arguments[1]) + DictionaryTest.failures(Case.load(CommandLine.arguments[1])) + sourceFailures() + growthFailures() + otherDigitFailures() + argvFailures() + PillTest.failures() + LitTimingTest.failures() + configFailures(CommandLine.arguments[2]) + PathsTest.failures() + SchemaTest.failures(CommandLine.arguments[3] + "/config.schema.json") + ConfigTest.failures() + StoreTest.failures() + ChainTest.failures() + WordListsTest.failures()
        failed += try WireTest.failures(CommandLine.arguments[3] + "/wire.schema.json")
        failed += await PillSavesTest.failures() + SeamsTest.failures() + SpeakerTest.failures() + SpeakerTest.noticeFailures() + KokoroStaysTest.failures() + KokoroLifeTest.failures() + LanguagesTest.failures() + EnginesTest.failures() + StartTest.failures()
        exit(failed == 0 ? 0 : 1)
    }

    // the load line is the switch's proof that the right file is in use: what it prints, and what a bad path says
    @MainActor
    static func configFailures(_ shipped: String) throws -> Int {
        let fixture = FileManager.default.temporaryDirectory.appendingPathComponent("x-speak-test-\(ProcessInfo.processInfo.processIdentifier).json")
        defer { try? FileManager.default.removeItem(at: fixture) }
        try Data(#"{"chain":{"en":["kokoro"]},"firstAudioMs":900,"engines":{"elevenlabs":{"voice":{"en":"Jessica","*":"Sarah"},"gain":1.2},"system":{}}}"#.utf8).write(to: fixture)
        let good = ConfigStore(fixture)
        let missing = ConfigStore(URL(fileURLWithPath: "/nonexistent/x-speak/config.json"))
        let cases: [(name: String, passes: Bool)] = [
            ("the fixture loads", good.refresh() == nil),
            ("the summary prints every voice, speed and gain", good.current.summary == "elevenlabs: voice *=Sarah,en=Jessica, speed 1.0, gain 1.2; system: voice -, speed 1.0, gain 1.0"),
            ("a missing file is an error the admin can show", missing.refresh() == "config.json: not readable"),
            ("the missing file's error stays on the next press", missing.refresh() == "config.json: not readable"),
            ("the shipped config.json loads", ConfigStore(URL(fileURLWithPath: shipped)).refresh() == nil),
        ]
        for item in cases where !item.passes { print("✗ config: \(item.name)") }
        let failed = cases.filter { !$0.passes }.count
        print("\(cases.count - failed)/\(cases.count) config cases pass")
        return failed
    }

    // each chunk's own part of the grabbed text
    static func sourceFailures() -> Int {
        let long = String(repeating: "word ", count: 80) + "end."
        let parts = { (text: String) in spokenChunks(of: text).map { (text as NSString).substring(with: NSRange($0.source)) }.joined(separator: " | ") }
        let nul = "one.\u{0} " + String(repeating: "x", count: 310)
        let began = ContinuousClock.now
        _ = normalize(String(repeating: " ", count: 20_000))
        return check("source", [
            ("two sentences", parts("Hello there.  And bye!"), "Hello there. | And bye!"),
            ("a line end the voice gets a dot for", parts("say «done»\nthen go. ok"), "say «done»\n | then go. | ok"),
            ("two languages", parts("Read it: «привіт» 🎉 and go."), "Read it: | привіт | and go."),
            ("a list whose lines were glued", parts("lane1. merge now.2. sleep well"), "lane | 1. merge now. | 2. sleep well"),
            ("a path, an id and a unit", parts("Open docs/test-drive/exa.md. Then FRM-266 in 5ms. Bye."), "Open docs/test-drive/exa.md. | Then FRM-266 in 5ms. | Bye."),
            ("markdown around it", parts("## **One.**\n- [two](https://x.y/z). three"), "One. | two](https://x.y/z). | three"),
            ("an end and a start that share one character", parts("a — b\n@tanstack/router"), "a — b\n | @tanstack/router"),
            ("a link of three sentences", parts("see [first. second. third](https://example.com/very/long/path) and then. ok"), "see [first. | second. | third](https://example.com/very/long/path) and then. | ok"),
            ("a link of one letter", parts("See this. [1](http://x.y) and more words. ok"), "See this. | 1](http://x.y) and more words. | ok"),
            ("a link whose last sentence is one letter", parts("[Go. И](http://x.y) так"), "Go. | И](http://x.y) так"),
            ("an emphasis of one letter", parts("done. *I* go. ok"), "done. | I* go. | ok"),
            ("a url at the end is whole", parts("Docs at https://x.y/very/long/path"), "Docs at https://x.y/very/long/path"),
            ("a NUL before a sentence makes no empty chunk", "\(spokenChunks(of: nul).filter(\.text.isEmpty).count)", "0"),
            ("a blank grab is quick", ContinuousClock.now - began < .seconds(1) ? "quick" : "slow", "quick"),
            ("a code fence first", parts("```\nlet a = 1\n```\nDone. ok"), "```\nlet a = 1\n``` | Done. | ok"),
            ("a code fence", parts("Look:\n```\nlet a = 1\n```\nDone. ok"), "Look: | ```\nlet a = 1\n``` | Done. | ok"),
            ("a cut between «number» and its digits", parts("Hi. " + String(repeating: "abcdefgh ", count: 32) + "aaaaa #123456 tail here and more words"), "Hi. | " + String(repeating: "abcdefgh ", count: 32) + "aaaaa # | 123456 tail here and more words"),
            ("a long sentence, cut", parts("Hi. " + long), "Hi. | " + String(repeating: "word ", count: 60).dropLast() + " | " + String(repeating: "word ", count: 20) + "end."),
        ])
    }

    // a long grab costs in step with its length: four times the text, at most eight times the time (the best of three).
    // a linear cost reads 4×, a square one 16×; twice the text at 3× went red twice under a loaded mac (26 Nov)
    static func growthFailures() -> Int {
        let time = { (text: String) in (0..<3).map { _ in
            let began = ContinuousClock.now
            _ = normalize(text)
            return ContinuousClock.now - began
        }.min()! }
        let grows = { (make: (Int) -> String, length: Int) in
            let whole = time(make(length)), quarter = time(make(length / 4))
            return whole <= quarter * 8 ? "in step" : "\(whole) for the whole, \(quarter) for a quarter"
        }
        return check("growth", [
            ("a 20,000-letter word", grows({ String(repeating: "a", count: $0) }, 20_000), "in step"),
            ("a 20,000-letter word of dots", grows({ String(repeating: "a.", count: $0 / 2) }, 20_000), "in step"),
            ("8,000 line ends", grows({ String(repeating: "\n", count: $0) }, 8_000), "in step"),
            ("8,000 lines", grows({ String(repeating: "x\n", count: $0) }, 8_000), "in step"),
        ])
    }

    // a pattern's `\d` takes the digits of every script, and `Int` only ours: each rule over each of its digits in another
    // one. a rule that trusts its match ends the daemon, and this run with it
    static func otherDigitFailures() -> Int {
        let texts = [
            "1. merge", "one1. merge now2. sleep3. ", "at 10:30:15", "9:05 pm", "took 3:00 min", "a 12:00 video", "2026-12-22", "the '90s", "the 1990s",
            "the 2000s", "10 MB/s", "v1.2.3", "127.0.0.1:3000", ":3000", "10.0.0.5", "FRM-774", "pid 4821", "theme.css:42", "app.ts:7", "host.dev:8080",
            "3f2a9c1e-7b4d-4e8a-9c2f-1a2b3c4d5e6f", "4b5f70f8", "abc123456789012345", "docs/v1.2/x9.md", "file:///a1/b2.html", "https://x1.dev/a2", "#522", "24.x",
        ]
        var silent: [String] = []
        for text in texts {
            let scalars = text.unicodeScalars
            let digits = scalars.indices.filter { ("0"..."9").contains(scalars[$0]) }
            // arabic, devanagari, and one past the first plane
            for zero in [0x0660, 0x0966, 0x1D7CE] as [UInt32] {
                for changed in digits.map({ [$0] }) + [digits] {
                    var other = String.UnicodeScalarView()
                    for at in scalars.indices {
                        other.append(changed.contains(at) ? Unicode.Scalar(zero + scalars[at].value - 48)! : scalars[at])
                    }
                    _ = normalize(String(other), nextMarker: "3. ", counting: CutCounter())
                    if spokenChunks(of: String(other)).isEmpty { silent.append(String(other)) }
                }
            }
        }
        return check("another script's digits", [("each text is still said", silent.joined(separator: ", "), "")])
    }

    static func goldenFailures(_ path: String) throws -> Int {
        let cases = try Case.load(path)
        var failed = 0
        let switched = Set(cases.flatMap { $0.off ?? [] })
        for rule in CleanerRule.allCases where !switched.contains(rule.rawValue) {
            failed += 1
            print("✗ no golden case turns off «\(rule.rawValue)»")
        }
        for item in cases {
            let read = { (cleaner: Cleaner) in normalize(item.in, .shipped, cleaner, nextMarker: item.next).map { [$0.lang.rawValue, $0.text] } }
            let got = read(item.cleaner)
            if got != item.out || (item.off ?? []).contains(where: { CleanerRule(rawValue: $0) == nil }) {
                failed += 1
                print("✗ \(item.in)\n  want \(item.out)\n  got  \(got)")
            }
            if item.off != nil, got == read(Cleaner()) {
                failed += 1
                print("✗ \(item.in)\n  reads the same with \(item.off ?? []) on")
            }
            // each spoken word lights a part of the text; the hard cases name which
            let chunks = spokenChunks(of: item.in, .shipped, item.cleaner, nextMarker: item.next)
            let spoken = chunks.flatMap { chunk in chunk.words.map { Case.Word(say: (chunk.text as NSString).substring(with: NSRange($0.said)), from: $0.source.lowerBound, to: $0.source.upperBound) } }
            if spoken.contains(where: { $0.from >= $0.to || $0.to > item.in.utf16.count }) || item.words.map({ $0 != spoken }) == true {
                failed += 1
                print("✗ \(item.in)\n  want words \(item.words ?? [])\n  got  \(spoken)")
            }
            // a chunk comes from inside the text, after the one before it
            let sources = spokenChunks(of: item.in, .shipped, item.cleaner, nextMarker: item.next).map(\.source)
            if !zip(sources, sources.dropFirst()).allSatisfy({ $0.upperBound <= $1.lowerBound }) || sources.contains(where: { $0.isEmpty || $0.upperBound > item.in.utf16.count }) {
                failed += 1
                print("✗ \(item.in)\n  sources \(sources)")
            }
            // and holds the words it says, those the text has
            let words = { (text: String) in Set(text.lowercased().split { !$0.isLetter }.map(String.init).filter { $0.count > 3 }) }
            for chunk in spokenChunks(of: item.in, .shipped, item.cleaner, nextMarker: item.next) {
                let gone = words(chunk.text).intersection(words(item.in)).subtracting(words((item.in as NSString).substring(with: NSRange(chunk.source))))
                if gone.isEmpty { continue }
                failed += 1
                print("✗ \(item.in)\n  «\(chunk.text)» without \(gone)")
            }
        }
        print("\(cases.count - failed)/\(cases.count) golden cases pass")
        return failed
    }

    // launchd restarts a daemon that exits, so a flag read as text to speak is a 30 s relaunch loop
    static func argvFailures() -> Int {
        let cases: [(argv: [String], want: Result<Arguments, ArgumentsError>)] = [
            (["--config", "/c.json"], .success(Arguments(configPath: "/c.json"))),
            (["--config", "/c.json", "--keys-run", "/op-run.sh"], .success(Arguments(configPath: "/c.json", keysRunPath: "/op-run.sh"))),
            (["--keys-run", "/op-run.sh", "--config", "/c.json"], .success(Arguments(configPath: "/c.json", keysRunPath: "/op-run.sh"))),
            (["--config", "/c.json", "--engine", "kokoro", "hello", "there"], .success(Arguments(configPath: "/c.json", engine: "kokoro", text: ["hello", "there"]))),
            (["hello", "--config", "/c.json", "there"], .success(Arguments(configPath: "/c.json", text: ["hello", "there"]))),
            ([], .failure(.missingConfig)),
            (["hello"], .failure(.missingConfig)),
            (["--config"], .failure(.missingValue("--config"))),
            (["--config", "--keys-run", "/op-run.sh"], .failure(.missingValue("--config"))),
            (["--config", "/c.json", "--keys-run"], .failure(.missingValue("--keys-run"))),
            (["--config", "/c.json", "--keysrun", "/op-run.sh"], .failure(.unknownFlag("--keysrun"))),
            (["--config", "/c.json", "--engine", "kokoro"], .failure(.engineWithoutText)),
            (["--config", "/c.json", "-keys-run", "/op-run.sh"], .failure(.unknownFlag("-keys-run"))),
            (["--config", ""], .failure(.missingValue("--config"))),
            (["--pill", "paused"], .success(Arguments(configPath: "", pill: .paused))),
            (["--pill", "long-line", "--print-model"], .success(Arguments(configPath: "", pill: .longLine, printsModel: true))),
            (["--pill"], .failure(.missingValue("--pill"))),
            (["--pill", "nope"], .failure(.unknownPill("nope"))),
            (["--pill", "paused", "hello"], .failure(.pillWithMore)),
            (["--pill", "paused", "--config", "/c.json"], .failure(.pillWithMore)),
            (["--config", "/c.json", "--print-model"], .failure(.modelWithoutPill)),
        ]
        var failed = 0
        for item in cases {
            let got = Result { try Arguments.parse(item.argv) }.mapError { $0 as? ArgumentsError ?? .missingConfig }
            if got != item.want {
                failed += 1
                print("✗ argv \(item.argv)\n  want \(item.want)\n  got  \(got)")
            }
        }
        print("\(cases.count - failed)/\(cases.count) argv cases pass")
        return failed + kokoroStartFailures()
    }

    static func kokoroStartFailures() -> Int {
        let cases: [(argv: [String], want: Bool)] = [
            (["--config", "/c.json"], true),
            (["--config", "/c.json", "--keys-run", "/op-run.sh"], true),
            (["--config", "/c.json", "hello"], false),
            (["--config", "/c.json", "--keys-run", "/op-run.sh", "hello"], false),
            (["--config", "/c.json", "--engine", "kokoro", "hello"], false),
            (["--pill", "reading"], false),
        ]
        let failing = cases.filter { (try? Arguments.parse($0.argv))?.mayStartKokoro != $0.want }
        for item in failing { print("✗ kokoro start \(item.argv)\n  want \(item.want)") }
        print("\(cases.count - failing.count)/\(cases.count) kokoro start cases pass")
        return failing.count
    }
}
