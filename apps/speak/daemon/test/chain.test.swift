// the read path's rules, one row per hostile order. the answers are the ones the daemon gave before the rules moved here
import Foundation

enum ChainTest {
    static let now = Date(timeIntervalSince1970: 1_000_000)
    static let start = ContinuousClock.now

    static func failures() -> Int {
        candidateFailures() + firstAudioFailures() + kokoroAheadFailures() + benchFailures() + refusalNoteFailures() + quotaBodyFailures() + chunkFailures() + litFailures()
    }

    // an engine's mark, in the chunk's text, lights the grabbed word through the word map
    static func litFailures() -> Int {
        let text = "ask cc to ship cc"
        let chunk = spokenChunks(of: text, .shipped, Cleaner(dictionary: [Cleaner.Entry(word: "cc", say: "Claude Code")]))[0]
        let at = { (word: String, from: Int) in
            let said = (chunk.text as NSString).range(of: word, range: NSRange(location: from, length: chunk.text.utf16.count - from))
            return lit(Mark(range: said.location..<said.location + said.length, seconds: 0), in: chunk).map { (text as NSString).substring(with: NSRange($0)) + " \($0.lowerBound)" } ?? "none"
        }
        return check("lit", [
            ("a word lights its own", at("ship", 0), "ship 10"),
            ("each spoken word of an entry lights its word", at("Code", 0), "cc 4"),
            ("a repeated entry lights its own place", at("Claude", 12), "cc 15"),
            ("a variation selector is not lit", { () -> String in
                let text = "I \u{2764}\u{FE0F}love it"
                let chunk = spokenChunks(of: text)[0]
                return chunk.words.map { (text as NSString).substring(with: NSRange($0.source)) }.joined(separator: "|")
            }(), "I|love|it"),
            ("a decomposed letter is lit whole", { () -> String in
                let text = "the cafe\u{301} opens"
                let chunk = spokenChunks(of: text)[0]
                return chunk.words.map { (text as NSString).substring(with: NSRange($0.source)) }.joined(separator: "|")
            }(), "the|cafe\u{301}|opens"),
            ("a mark on no word lights none", lit(Mark(range: 900..<901, seconds: 0), in: chunk).map { "\($0)" } ?? "none", "none"),
        ])
    }

    static func candidateFailures() -> Int {
        let chain: [Lang: [Engine]] = [.en: [.fish, .kokoro, .system], .uk: [.elevenlabs, .kokoro, .system], .ru: []]
        let past = now.addingTimeInterval(-1), later = now.addingTimeInterval(60)
        let row = { (lang: Lang, benched: [Engine: Date], lead: Engine?, only: Engine?) in
            candidates(chain: chain, lang: lang, only: only, benched: benched, lead: lead, now: now)
        }
        return check("candidate", [
            ("the chain's own order", row(.en, [:], nil, nil), [.fish, .kokoro, .system]),
            ("an empty chain", row(.ru, [:], nil, nil), []),
            ("a language with no chain", candidates(chain: [.en: [.fish]], lang: .uk, only: nil, benched: [:], lead: nil, now: now), []),
            ("an engine that does not speak the language", row(.uk, [:], nil, nil), [.elevenlabs, .system]),
            ("every engine benched", row(.en, [.fish: later, .kokoro: later, .system: later], nil, nil), []),
            ("a last resort is a local server, never a benched cloud voice", lastResorts(chain: chain, lang: .en, only: nil, after: [.system]), [.kokoro]),
            ("a last resort speaks the language", lastResorts(chain: chain, lang: .uk, only: nil, after: []), []),
            ("--engine has no other last resort", lastResorts(chain: chain, lang: .en, only: .fish, after: []), []),
            ("a bench that ended", row(.en, [.fish: past], nil, nil), [.fish, .kokoro, .system]),
            ("a bench that ends this moment still holds", row(.en, [.fish: now], nil, nil), [.kokoro, .system]),
            ("the lead goes first, the rest keep their order", row(.en, [:], .system, nil), [.system, .fish, .kokoro]),
            ("the lead benched mid-read", row(.en, [.kokoro: later], .kokoro, nil), [.fish, .system]),
            ("the lead absent from the chain", row(.en, [:], .speechify, nil), [.fish, .kokoro, .system]),
            ("the lead that does not speak the next language", row(.uk, [:], .kokoro, nil), [.elevenlabs, .system]),
            ("--engine alone", row(.en, [:], nil, .speechify), [.speechify]),
            ("--engine on an empty chain", row(.ru, [:], nil, .system), [.system]),
            ("--engine benched", row(.en, [.speechify: later], nil, .speechify), []),
            ("--engine that does not speak the language", row(.uk, [:], nil, .kokoro), []),
        ])
    }

    static func firstAudioFailures() -> Int {
        let chain: [Engine] = [.fish, .elevenlabs, .kokoro]
        let wait = { (engine: Engine, among: [Engine], lead: Engine?, budget: Int, isPlaying: Bool, passed: Int) in
            firstAudioWait(
                for: engine, among: among, lead: lead, firstAudioMs: budget,
                budgetEnds: firstAudioBudgetEnds(isPlaying: isPlaying, firstAudioMs: budget, now: start),
                now: start + .milliseconds(passed)
            )
        }
        return check("first audio", [
            ("a cloud engine gets the budget", wait(.fish, chain, nil, 900, false, 0), .atMost(.milliseconds(900))),
            ("the next cloud engine gets what is left", wait(.elevenlabs, chain, nil, 900, false, 700), .atMost(.milliseconds(200))),
            ("the budget spent to the last ms", wait(.elevenlabs, chain, nil, 900, false, 900), .skip),
            ("the budget overspent", wait(.elevenlabs, chain, nil, 900, false, 1500), .skip),
            ("a budget of zero", wait(.fish, chain, nil, 0, false, 0), .skip),
            ("a budget of zero, the last candidate", wait(.fish, [.fish], nil, 0, false, 0), .asLongAsItTakes),
            ("a cloud engine that is last", wait(.elevenlabs, [.kokoro, .elevenlabs], nil, 900, false, 1500), .asLongAsItTakes),
            ("a cloud lead gets 3 s, never the budget", wait(.fish, chain, .fish, 900, false, 1500), .atMost(.seconds(3))),
            ("a cloud lead while audio plays: its 3 s wait for the quiet", wait(.fish, chain, .fish, 900, true, 0), .atMost(.seconds(3))),
            ("a lead that is the mac voice", wait(.system, [.system, .fish], .system, 900, false, 1500), .asLongAsItTakes),
            ("a cloud lead that is last", wait(.fish, [.kokoro, .fish], .fish, 900, false, 1500), .asLongAsItTakes),
            ("a non-cloud lead leaves the cloud its budget", wait(.fish, [.kokoro, .fish, .system], .kokoro, 900, false, 300), .atMost(.milliseconds(600))),
            ("audio already playing: the budget waits for the quiet", wait(.fish, chain, nil, 900, true, 0), .atMost(.milliseconds(900))),
            ("audio already playing, the last candidate", wait(.fish, [.kokoro, .fish], nil, 900, true, 0), .asLongAsItTakes),
            ("kokoro first gets 3 s, never the budget", wait(.kokoro, [.kokoro, .fish], nil, 900, false, 0), .atMost(.seconds(3))),
            ("kokoro leading gets 3 s", wait(.kokoro, [.kokoro, .fish], .kokoro, 900, false, 1500), .atMost(.seconds(3))),
            ("kokoro behind a cloud engine gets 3 s", wait(.kokoro, [.fish, .kokoro, .system], nil, 900, false, 1500), .atMost(.seconds(3))),
            ("kokoro, a budget of zero", wait(.kokoro, [.kokoro, .fish], nil, 0, false, 0), .atMost(.seconds(3))),
            ("kokoro last waits as long as it takes", wait(.kokoro, [.fish, .kokoro], nil, 900, false, 1500), .asLongAsItTakes),
            ("kokoro while audio plays: its 3 s wait for the quiet", wait(.kokoro, [.kokoro, .fish], nil, 900, true, 0), .atMost(.seconds(3))),
            ("the mac voice has no budget", wait(.system, [.system, .fish], nil, 0, false, 0), .asLongAsItTakes),
        ])
    }

    static func kokoroAheadFailures() -> Int {
        check("kokoro ahead", [
            ("a cloud engine first, kokoro behind it", rendersAhead([.fish, .kokoro], lead: nil, isPlaying: false), .kokoro),
            ("kokoro not among the candidates", rendersAhead([.fish, .system], lead: nil, isPlaying: false), nil),
            ("kokoro itself first", rendersAhead([.kokoro, .fish], lead: nil, isPlaying: false), nil),
            ("the mac voice first", rendersAhead([.system, .kokoro], lead: nil, isPlaying: false), nil),
            ("a lead is set", rendersAhead([.fish, .kokoro], lead: .fish, isPlaying: false), nil),
            ("audio already playing", rendersAhead([.fish, .kokoro], lead: nil, isPlaying: true), nil),
            ("no candidate", rendersAhead([], lead: nil, isPlaying: false), nil),
        ])
    }

    static func benchFailures() -> Int {
        let seconds = { (error: Error) in bench(for: error, from: .elevenlabs).seconds }
        let effects = { (error: Error, engine: Engine) in
            let decision = bench(for: error, from: engine)
            return "\(decision.quota ?? "-") \(decision.isDown)"
        }
        return check("bench", [
            ("no key", seconds(EngineError.noKey), nil),
            ("no voice", seconds(EngineError.noVoice), nil),
            ("timeout", seconds(EngineError.timeout), nil),
            ("a line that died in mid-chunk", seconds(EngineError.stalled), 60),
            ("no sound", seconds(EngineError.noSound), nil),
            ("too many asks at once", seconds(EngineError.busy), nil),
            ("a key changed meanwhile", seconds(EngineError.oldKey), nil),
            ("404", seconds(EngineError.status(404)), 60),
            ("401", seconds(EngineError.status(401)), 3600),
            ("402", seconds(EngineError.status(402)), 3600),
            ("403", seconds(EngineError.status(403)), 3600),
            ("429", seconds(EngineError.status(429)), 3600),
            ("400", seconds(EngineError.status(400)), nil),
            ("422", seconds(EngineError.status(422)), nil),
            ("500", seconds(EngineError.status(500)), 60),
            ("no status", seconds(EngineError.status(0)), 60),
            ("offline", seconds(URLError(.notConnectedToInternet)), 60),
            ("a quota refusal", seconds(EngineError.quota("14 left")), 3600),
        ]) + check("bench effect", [
            ("a quota refusal carries the provider's words", effects(EngineError.quota("14 left"), .elevenlabs), "14 left false"),
            ("fish's empty balance", effects(EngineError.status(402), .fish), "no api balance — top up at fish.audio false"),
            ("another engine's 402, a voice its plan lacks", effects(EngineError.status(402), .elevenlabs), "- false"),
            ("kokoro's server gone", effects(URLError(.cannotConnectToHost), .kokoro), "- true"),
            ("kokoro slow", effects(URLError(.timedOut), .kokoro), "- false"),
            ("a cloud host gone", effects(URLError(.cannotConnectToHost), .fish), "- false"),
        ])
    }

    static func refusalNoteFailures() -> Int {
        let note = { (engine: Engine, status: Int, model: String?) in engine.type.refusalNote(status: status, model: model) ?? "-" }
        let said = { (words: String) in "⚠️ FISH REFUSED \(words): the free tier may have ended; the chain falls through for an hour; check fish.audio" }
        return check("refusal note", [
            ("fish 402", note(.fish, 402, nil), said("s2.1-pro-free (402)")),
            ("fish 429, another model", note(.fish, 429, "s2.1-pro"), said("s2.1-pro (429)")),
            ("fish 401", note(.fish, 401, nil), "-"),
            ("elevenlabs 429", note(.elevenlabs, 429, nil), "-"),
        ])
    }

    static func quotaBodyFailures() -> Int {
        let read = { (status: Int, body: String) in "\(engineError(status: status, body: Data(body.utf8)))" }
        return check("quota body", [
            ("the status key", read(401, #"{"detail":{"status":"quota_exceeded","message":"14 left"}}"#), #"quota("14 left")"#),
            ("the code key", read(401, #"{"detail":{"code":"quota_exceeded","message":"14 left"}}"#), #"quota("14 left")"#),
            ("no words of its own", read(401, #"{"detail":{"code":"quota_exceeded"}}"#), #"quota("out of quota")"#),
            ("too many asks at once is no quota (22 Dec)", read(429, #"{"detail":{"type":"rate_limit_error","code":"concurrent_limit_exceeded","message":"Too many concurrent requests."}}"#), "busy"),
            ("another refusal", read(401, #"{"detail":{"status":"invalid_api_key"}}"#), "status(401)"),
            ("a detail that is a word", read(422, #"{"detail":"quota_exceeded"}"#), "status(422)"),
            ("not json", read(500, "oops"), "status(500)"),
            ("an empty body", read(502, ""), "status(502)"),
        ])
    }

    static func chunkFailures() -> Int {
        let cut = { (runs: [(Lang, String)]) in chunks(runs.map { Run(lang: $0.0, text: $0.1) }).map { "\($0.lang.rawValue): \($0.text)" } }
        // a streaming lead: no word cut, the comma rules alone
        let streamed = { (runs: [(Lang, String)]) in chunks(runs.map { Run(lang: $0.0, text: $0.1) }, cutsLead: { _ in false }).map { "\($0.lang.rawValue): \($0.text)" } }
        let five = String(repeating: "word ", count: 5).trimmingCharacters(in: .whitespaces)
        let words = String(repeating: "word ", count: 24).trimmingCharacters(in: .whitespaces)
        let late = String(repeating: "word ", count: 12) + "here, " + String(repeating: "more ", count: 12) + "end."
        let hundred = String(repeating: "a", count: 50) + ", " + String(repeating: "b", count: 48)
        let six = { (count: Int) in Array(repeating: "abcde", count: count).joined(separator: " ") }
        // thirty characters with the space after
        let thirty = { (count: Int) in six(count * 5) }
        let long = String(repeating: "word ", count: 400).trimmingCharacters(in: .whitespaces)
        return check("chunk", [
            ("one sentence", cut([(.en, "Hello there.")]), ["en: Hello there."]),
            ("two sentences", cut([(.en, "Hello there. And bye!")]), ["en: Hello there.", "en: And bye!"]),
            ("every end mark", cut([(.en, "a. b! c? d… e; f")]), ["en: a.", "en: b!", "en: c?", "en: d…", "en: e;", "en: f"]),
            ("a mark inside a word", cut([(.en, "v1.2 is out")]), ["en: v1.2 is out"]),
            ("a long first sentence with a comma", cut([(.en, late)]), [
                "en: " + String(repeating: "word ", count: 12) + "here,", "en: " + String(repeating: "more ", count: 12) + "end.",
            ]),
            ("a long first sentence, its comma before the 40th character", streamed([(.en, "Well, " + words)]), ["en: Well, " + words]),
            ("its comma before the 40th character, the lead cut after the 5th word", cut([(.en, "Well, " + words)]), ["en: Well, " + String(repeating: "word ", count: 3) + "word", "en: " + String(repeating: "word ", count: 19) + "word"]),
            ("a comma that is the 41st character", cut([(.en, String(repeating: "a", count: 40) + ", " + words)]), [
                "en: " + String(repeating: "a", count: 40) + ",", "en: " + words,
            ]),
            ("a comma that is the 40th character", streamed([(.en, String(repeating: "a", count: 39) + ", " + words)]), [
                "en: " + String(repeating: "a", count: 39) + ", " + words,
            ]),
            ("a long first sentence with no comma, a streaming lead", streamed([(.en, words)]), ["en: " + words]),
            ("a long first sentence with no comma is cut after its 5th word", cut([(.en, words)]), ["en: " + five, "en: " + String(repeating: "word ", count: 18) + "word"]),
            ("a first sentence of 7 words stays whole", cut([(.en, "Open the file and change the speed.")]), ["en: Open the file and change the speed."]),
            ("a number keeps its unit: the gap after word 4", cut([(.en, "yesterday the build grew 3.5 GB on every mac")]), ["en: yesterday the build grew", "en: 3.5 GB on every mac"]),
            ("a quote stays whole: the gap after word 7", cut([(.en, "then he said \"the build never ran\" today at noon")]), ["en: then he said \"the build never ran\"", "en: today at noon"]),
            ("two capitalised words stay together: the gap after word 4", cut([(.en, "the team flew to New York last week for the launch")]), ["en: the team flew to", "en: New York last week for the launch"]),
            ("no safe gap keeps the sentence whole", cut([(.en, "we saw 1 2 3 4 5 6 7 8")]), ["en: we saw 1 2 3 4 5 6 7 8"]),
            ("a comma that is the 40th character, the lead cut after the 5th word", cut([(.en, String(repeating: "a", count: 39) + ", " + words)]), [
                "en: " + String(repeating: "a", count: 39) + ", " + String(repeating: "word ", count: 3) + "word", "en: " + String(repeating: "word ", count: 19) + "word",
            ]),
            ("a lone sign keeps its number: the gap after word 4", cut([(.en, "the rate fell by - 12 on every mac")]), ["en: the rate fell by", "en: - 12 on every mac"]),
            ("a grabbed quote stays whole once the cleaner drops its marks", spokenChunks(of: "then he said \"the build never ran\" today at noon").map(\.text), ["then he said the build never ran", "today at noon"]),
            ("a single-quoted span stays whole", spokenChunks(of: "then he said ‘the build never ran’ today at noon").map(\.text), ["then he said ‘the build never ran’", "today at noon"]),
            ("a plain single-quoted span stays whole", spokenChunks(of: "then he said 'the build never ran' today at noon").map(\.text), ["then he said 'the build never ran'", "today at noon"]),
            ("an apostrophe opens no quote", spokenChunks(of: "we don’t think the build ever ran on main").map(\.text), ["we don’t think the build", "ever ran on main"]),
            ("a link said as words stays whole", spokenChunks(of: "please open file:///tmp/cc.md now and then check it").map(\.text), ["please open a markdown file link", "now and then check it"]),
            ("a streaming lead keeps a long first sentence whole", spokenChunks(of: words, chain: soloChain(.elevenlabs)).map(\.text), [words]),
            ("kokoro's lead cuts it", ["\(spokenChunks(of: words, chain: soloChain(.kokoro)).count)"], ["2"]),
            ("a local server's lead takes the word cut, a cloud lead and a missing chain do not", [[Engine.kokoro, .elevenlabs], [.elevenlabs, .kokoro], []].map { "\(leadIsLocal([.en: $0], .en))" }, ["true", "false", "false"]),
            ("the two halves of a word cut know it", chunks([Run(lang: .en, text: words)]).map { "\($0.isWordCutAtEnd) \($0.isWordCutAtStart) \($0.isCutAtEnd) \($0.isCutAtStart)" }, [
                "true false false false", "false true false false",
            ]),
            ("a short first sentence with a comma", cut([(.en, "One, two.")]), ["en: One, two."]),
            ("a first sentence of 100 characters, a comma past the 40th", cut([(.en, hundred)]), ["en: " + hundred]),
            ("a first sentence of 101 characters, a comma past the 40th", cut([(.en, hundred + "!")]), [
                "en: " + String(repeating: "a", count: 50) + ",", "en: " + String(repeating: "b", count: 48) + "!",
            ]),
            ("a first sentence's comma with three words each side cuts it", cut([(.en, "She said it was green, but it never ran. Then more.")]), [
                "en: She said it was green,", "en: but it never ran.", "en: Then more.",
            ]),
            ("the two halves of a cut know it", chunks([Run(lang: .en, text: "She said it was green, but it never ran. Then more.")]).map { "\($0.isCutAtEnd) \($0.isCutAtStart)" }, [
                "true false", "false true", "false false",
            ]),
            ("a comma two words in cuts nothing", cut([(.en, "Once more, and then we go home.")]), ["en: Once more, and then we go home."]),
            ("a comma two words before the end cuts nothing", streamed([(.en, "We walked down to the harbour, slowly now.")]), ["en: We walked down to the harbour, slowly now."]),
            ("a pause with no comma cuts nothing", streamed([(.en, "Open the settings file and change the speed.")]), ["en: Open the settings file and change the speed."]),
            ("the second comma when the first is too early", cut([(.en, "Yes, she said the build was green, but it never ran.")]), [
                "en: Yes, she said the build was green,", "en: but it never ran.",
            ]),
            ("a second sentence's comma cuts nothing", cut([(.en, "Hi. She said it was green, but it never ran.")]), ["en: Hi.", "en: She said it was green, but it never ran."]),
            ("a long second sentence is whole", cut([(.en, "Hi. " + late)]), ["en: Hi.", "en: " + late]),
            ("several languages", cut([(.en, "Hello."), (.uk, "Привіт. Бувай."), (.ru, "Да")]), ["en: Hello.", "uk: Привіт.", "uk: Бувай.", "ru: Да"]),
            ("no punctuation at all", cut([(.en, "just some words")]), ["en: just some words"]),
            ("a sentence over 300 characters is cut at its last comma past the half", cut([(.en, "Hi. " + thirty(8) + ", " + thirty(4))]), ["en: Hi.", "en: " + thirty(8) + ",", "en: " + thirty(4)]),
            ("a comma before the half cuts nothing", cut([(.en, "Hi. One, " + thirty(12))]), ["en: Hi.", "en: One, " + thirty(9) + " " + six(4), "en: " + six(1) + " " + thirty(2)]),
            ("an opening whose first comma is past 300 characters", streamed([(.en, long.dropLast(1600) + "here, then more.")]).map { "\($0.count - 4)" }, ["299", "115"]),
            ("a comma with no space after it cuts too, one inside a number never", cut([(.en, "Hi. " + String(repeating: "x", count: 200) + ",1,000" + String(repeating: "y", count: 200))]).map { "\($0.count - 4)" }, ["3", "201", "205"]),
            ("an opening is never cut inside a number", cut([(.en, String(repeating: "x", count: 50) + " 1,000 " + String(repeating: "y", count: 60) + ", z")]).map { "\($0.count - 4)" }, ["118", "1"]),
            ("an opening that ends on a digit and a comma", cut([(.en, words + " 5,")]).prefix(1).map { $0 }, ["en: " + words + " 5,"]),
            ("a comma that is the 150th character cuts nothing, the 151st cuts", [149, 150].map { at in "\(cut([(.en, "Hi. " + String(repeating: "x", count: at) + ", " + String(repeating: "y ", count: 99))])[1].count - 4)" }, ["300", "151"]),
            ("300 characters are one", cut([(.en, "Hi. " + thirty(10) + "!")]), ["en: Hi.", "en: " + thirty(10) + "!"]),
            ("a space right after the 300th", cut([(.en, "Hi. x" + thirty(10) + " tail")]).map { "\($0.count - 4)" }, ["3", "300", "4"]),
            ("301 are two", cut([(.en, "Hi. " + thirty(10) + "e!")]), ["en: Hi.", "en: " + thirty(9) + " " + six(4), "en: abcdee!"]),
            ("a text with no space is cut hard", cut([(.en, String(repeating: "x", count: 700))]).map { "\($0.count - 4)" }, ["300", "300", "100"]),
            ("2,000 characters with no comma, joined, are the text", [cut([(.en, long)]).map { String($0.dropFirst(4)) }.joined(separator: " ") == long ? "same" : "other", "\(cut([(.en, long)]).map { $0.count - 4 }.max() ?? 0 <= 300)"], ["same", "true"]),
            ("an empty text", cut([(.en, "")]), []),
            ("no run", cut([]), []),
        ])
    }
}
