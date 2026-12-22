// a read of two languages or three: where it is split, who reads each part, and how long its voice is waited for
import Foundation

@MainActor
enum LanguagesTest {
    static func failures() async -> Int { await splitFailures() + readerFailures() }

    private static let ukrainian = "White bean is біла квасоля, the common one"
    private static let russian = "White bean is белая фасоль, это обычная"

    static func splitFailures() -> Int {
        let split = { (text: String) in spokenChunks(of: text).map { "\($0.lang.rawValue) \($0.text)" }.joined(separator: " | ") }
        return check("languages", [
            ("a ukrainian phrase inside english", split(ukrainian), "en White bean is | uk біла квасоля | en the common one"),
            ("a russian one, told by its second half", split(russian), "en White bean is | ru белая фасоль, это обычная"),
            ("no letter that tells, alone", split("White bean is белая фасоль"), "en White bean is | uk белая фасоль"),
            ("no letter that tells, a russian part after it", split("One фасоль two это three"), "en One | ru фасоль | en two | ru это | en three"),
            ("no letter that tells, a russian part before it", split("One это two фасоль three"), "en One | ru это | en two | ru фасоль | en three"),
            ("no letter that tells, a ukrainian part after it", split("One фасоль two біла three"), "en One | uk фасоль | en two | uk біла | en three"),
            ("no letter that tells between two languages: the one before it", split("One это two фасоль three біла"), "en One | ru это | en two | ru фасоль | en three | uk біла"),
            ("the same, turned around", split("One біла two фасоль three это"), "en One | uk біла | en two | uk фасоль | en three | ru это"),
            ("each language keeps its own part", split("это one біла two это"), "ru это | en one | uk біла | en two | ru это"),
            ("the same words twice", split("One фасоль two фасоль three это"), "en One | ru фасоль | en two | ru фасоль | en three | ru это"),
            ("one letter inside a long line", split("The word и joins two words, and є is a verb"), "en The word | uk и | en joins two words, and | uk є | en is a verb"),
            ("a capital that tells", split("One Фасоль two Ёлка"), "en One | ru Фасоль | en two | ru Ёлка"),
            ("letters of both in one part: ukrainian, as before", split("One біла и это two"), "en One | uk біла и это | en two"),
            ("a part told by one past a code block", split("One фасоль.\n```\nlet a = 1\n```\nTwo это"), "en One | ru фасоль. | en  | en Two | ru это"),
        ])
    }

    static func readerFailures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        func row(_ name: String, _ script: [Engine: [Step]], cyrillic: [Engine] = [.elevenlabs, .system], _ texts: [String], _ want: String) async {
            let stage = Stage()
            stage.chain = [.kokoro, .fish, .system]
            stage.cyrillic = cyrillic
            stage.namesEngines = true
            stage.voices.script = script
            for text in texts {
                stage.read(spokenChunks(of: text))
                await settle()
                if script.values.joined().contains(where: { if case .failsLate = $0 { true } else { false } }) { try? await Task.sleep(for: .milliseconds(200)) }
            }
            // each voice as it speaks, and each wait a cyrillic part was given
            let heard = stage.calls.compactMap { call -> String? in
                if call.hasPrefix("«read "), call.contains(" → ") { return String(call.dropLast().split(separator: " ").last!) }
                let isCyrillic = call.unicodeScalars.contains { (0x0400...0x04FF).contains($0.value) }
                return isCyrillic && !call.hasPrefix("ahead") ? call.range(of: "in [0-9]+$", options: .regularExpression).map { "(\(call[$0]))".replacingOccurrences(of: "299[0-9]", with: "3000", options: .regularExpression).replacingOccurrences(of: "28[0-9][0-9]", with: "28NN", options: .regularExpression) } : nil
            }
            rows.append((name, heard.joined(separator: " "), want))
        }
        let after = { (ms: Int) in Step.after(ms) }
        await row("the english goes on with kokoro", [:], [ukrainian], "kokoro (in 3000) elevenlabs kokoro")
        await row("and in the next press", [:], [ukrainian, "Next."], "kokoro (in 3000) elevenlabs kokoro kokoro")
        await row("a russian phrase", [:], [russian], "kokoro (in 3000) elevenlabs")
        await row("a read that opens in ukrainian", [:], ["біла квасоля is the bean, біла it is"], "(in 3000) elevenlabs kokoro (in 3000) elevenlabs kokoro")
        await row("elevenlabs after 0.9 s, inside 3 s", [.elevenlabs: [after(1500)]], [ukrainian], "kokoro (in 3000) elevenlabs kokoro")
        await row("elevenlabs past 3 s: the mac's voice, once", [.elevenlabs: [after(3500)]], [ukrainian], "kokoro (in 3000) system kokoro")
        await row("past 3 s, a read that opens in ukrainian", [.elevenlabs: [after(3500)]], ["біла is white"], "(in 3000) system kokoro")
        await row("elevenlabs out of quota: the next voice, the english still kokoro's", [.elevenlabs: [.fails(EngineError.quota("14 left"))]], [ukrainian], "kokoro (in 3000) system kokoro")
        await row("a key that is missing", [.elevenlabs: [.fails(EngineError.noKey)]], [ukrainian], "kokoro (in 3000) system kokoro")
        await row("one miss leaves the good voice its next part", [.elevenlabs: [after(3500)]], ["One біла two біла three"], "kokoro (in 3000) system kokoro (in 3000) elevenlabs kokoro")
        await row("kokoro slow on the english after the phrase", [.kokoro: [.plays, after(4000)]], [ukrainian + ". Next."], "kokoro (in 3000) elevenlabs fish kokoro")
        let two: [Engine] = [.elevenlabs, .fish, .system]
        await row("two good voices share the 3 s, the read's own voice among them", [.elevenlabs: [.plays, .failsLate(EngineError.timeout)], .fish: [after(2900)]], cyrillic: two, ["біла two біла"], "(in 3000) elevenlabs kokoro (in 3000) (in 28NN) system")
        await row("a phrase the mac's voice alone speaks", [:], cyrillic: [.system], [ukrainian], "kokoro system kokoro")
        let stage = Stage()
        stage.chain = [.kokoro, .fish, .system]
        stage.cyrillic = [.elevenlabs, .system]
        stage.read(spokenChunks(of: ukrainian))
        await settle()
        let asks = stage.calls.filter { $0.contains(" in ") && !$0.hasPrefix("«") || $0.hasPrefix("ahead") }
        rows.append(("kokoro first with nothing before it, and asked ahead under the phrase", asks.joined(separator: " | ").replacingOccurrences(of: "299[0-9]", with: "3000", options: .regularExpression),
                     "kokoro White bean is in 3000 | ahead elevenlabs біла квасоля | elevenlabs біла квасоля in 3000 | ahead kokoro the common one | kokoro the common one in 3000"))
        return check("languages read", rows)
    }
}
