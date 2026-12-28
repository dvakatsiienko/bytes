// the read path's rules, as functions over values: which engine speaks a chunk, how long it may take, what a failure
// costs it, and how a text is cut. the clock and «is anything playing» are handed in
import Foundation

struct Chunk {
    let lang: Lang
    let text: String
    // where in the grabbed text it came from, in utf-16 units
    var source = 0..<0
    // a code block cut from the text: no engine reads it, the pill tells of it in its place
    var isCodeBlock = false
    // each word it says, in order, and the grabbed word it came from: a mark on one lights that word
    var words: [SpokenWord] = []
    // a sentence cut at a comma: the quiet at the join is held to the comma's own pause (core/play.swift)
    var isCutAtEnd = false
    var isCutAtStart = false
    // a first sentence cut between two words: the quiet at the join is held to a word's own spacing
    var isWordCutAtEnd = false
    var isWordCutAtStart = false
    // a later piece of the sentence before it: the voice that covers a sentence reads all its pieces
    var isRestOfSentence = false
    // what the cleaner cut from the whole read, on its first chunk alone
    var cuts = CutCount()
}

// a word in a chunk's text, and the word of the grabbed text it says, both in utf-16 units
struct SpokenWord: Equatable {
    let said: Range<Int>
    var source: Range<Int>
}

// the grabbed word an engine's mark lights: the first spoken word its range touches; nil for a mark on no word
func lit(_ mark: Mark, in chunk: Chunk) -> Range<Int>? {
    chunk.words.first { $0.said.overlaps(mark.range) }?.source
}

enum EngineError: Error {
    case noKey, noVoice, noSound, status(Int), timeout
    // it rendered, and the mac's sound output would not start
    case noOutput
    // its line went silent in the middle of a chunk
    case stalled
    // refused with a key that was changed while it was asked
    case oldKey
    // too many asks at once: a wait, never an empty balance
    case busy
    // the provider's own words, e.g. «you have 14 credits remaining, while 203 are required»
    case quota(String)

    // said of the account behind the key
    var isOfKey: Bool {
        switch self {
        case .quota: true
        case .status(let code): [401, 402, 403, 429].contains(code)
        default: false
        }
    }
}

// `chain` names each language's lead engine: only a local server's lead gets the word cut. none: every lead does
func spokenChunks(of text: String, _ lists: WordLists = .shipped, _ cleaner: Cleaner = Cleaner(), nextMarker: String? = nil, chain: [Lang: [Engine]]? = nil) -> [Chunk] {
    let grabbed = Array(text.utf16)
    let cutsLead = { (lang: Lang) in chain.map { leadIsLocal($0, lang) } ?? true }
    let counter = CutCounter()
    var result = chunks(normalize(text, lists, cleaner, nextMarker: nextMarker, counting: counter), cutsLead: cutsLead, grabbed: grabbed).map { chunk in
        var chunk = chunk
        for index in chunk.words.indices { chunk.words[index].source = wholeWord(chunk.words[index].source, in: grabbed) }
        return chunk
    }
    if !result.isEmpty { result[0].cuts = counter.count }
    return result
}

// what a spoken word lights: the whole grabbed word it came from, between spaces, without the marks at its ends;
// «dot» in «exa dot md» lights «exa.md», each word of «a markdown file link» the link
func wholeWord(_ part: Range<Int>, in text: [UInt16]) -> Range<Int> {
    let isSpace = { (unit: UInt16) in Unicode.Scalar(unit).map(CharacterSet.whitespacesAndNewlines.contains) ?? false }
    let isWordy = { (unit: UInt16) in Unicode.Scalar(unit).map { $0.properties.isAlphabetic || $0.properties.numericType != nil } ?? false }
    guard !part.isEmpty, part.upperBound <= text.count else { return part }
    var from = part.lowerBound, to = part.upperBound
    while from > 0, !isSpace(text[from - 1]) { from -= 1 }
    while to < text.count, !isSpace(text[to]) { to += 1 }
    let whole = from..<to
    while from < to, !isWordy(text[from]) { from += 1 }
    // a combining mark after a letter is the letter's: a decomposed «café» lights whole
    let isMark = { (unit: UInt16) -> Bool in
        guard let scalar = Unicode.Scalar(unit), scalar.value != 0xFE0F else { return false }
        return [Unicode.GeneralCategory.nonspacingMark, .spacingMark, .enclosingMark].contains(scalar.properties.generalCategory)
    }
    while to > from, !isWordy(text[to - 1]), !(isMark(text[to - 1]) && to - 1 > from && (isWordy(text[to - 2]) || isMark(text[to - 2]))) { to -= 1 }
    return from < to ? from..<to : whole
}

// a local server renders a chunk whole before its first sound, and a cloud engine may refuse a long one
private let longestChunk = 300

// sentences, and the read's first sentence cut at its first pause, so kokoro answers a shorter first chunk (its answer
// grows with the chunk: 177 ms for 5 words against 521 for the sentence, 30 Nov): a comma with three words on each
// side, or in a sentence past 100 characters the first comma past the 40th (dima's ear on the cut, 1 Dec: «mostly
// same»). a first sentence of 8 words or more with no such comma is cut after its 5th word, when its language's lead
// is a local server: a cloud engine streams, and keeps its own cut (FRM-732)
func chunks(_ runs: [Run], cutsLead: (Lang) -> Bool = { _ in true }, grabbed: [UInt16] = []) -> [Chunk] {
    var result: [Chunk] = []
    for run in runs {
        if let block = run.block {
            result.append(Chunk(lang: run.lang, text: "", source: block, isCodeBlock: true))
            continue
        }
        // a rewritten end of one and start of the next may come from the same character: it is the first one's
        var isRest = false
        let add = { (piece: SourcedText, seam: Seam) in
            let from = max(piece.source.lowerBound, result.last?.source.upperBound ?? 0)
            result.append(Chunk(
                lang: run.lang, text: piece.text, source: from..<max(from, piece.source.upperBound), words: piece.words.map { SpokenWord(said: $0.said, source: $0.source) },
                isCutAtEnd: seam == .comma, isCutAtStart: result.last?.isCutAtEnd == true,
                isWordCutAtEnd: seam == .word, isWordCutAtStart: result.last?.isWordCutAtEnd == true,
                isRestOfSentence: isRest,
            ))
            isRest = true
        }
        for sentence in run.spoken.replacing("([.!?…;])\\s+", "$1\0").split(at: "\0") {
            var rest = sentence
            isRest = false
            if result.isEmpty, let comma = firstPause(rest.text) {
                add(rest[...comma], .comma)
                rest = rest[rest.text.index(after: comma)...].trimmed(.whitespaces)
            } else if result.isEmpty, cutsLead(run.lang), let gap = leadGap(rest, grabbed) {
                add(rest[..<gap], .word)
                rest = rest[gap...].trimmed(.whitespaces)
            }
            while rest.text.count > longestChunk {
                let end = endOfOpening(rest.text)
                add(rest[..<end], .none)
                rest = rest[end...].trimmed(.whitespaces)
            }
            add(rest, .none)
        }
    }
    return result
}

private enum Seam { case none, comma, word }

// one engine leads every language
func soloChain(_ engine: Engine) -> [Lang: [Engine]] { Dictionary(uniqueKeysWithValues: Lang.allCases.map { ($0, [engine]) }) }

func leadIsLocal(_ chain: [Lang: [Engine]], _ lang: Lang) -> Bool {
    chain[lang]?.first { $0.speaks(lang) }?.facts.isLocalServer == true
}

// where a first sentence of 8 words or more splits after its 5th word: the first safe gap after word 5, 4, 6 or 7, or
// none. a gap is never inside a quote, after a number or a lone sign («3.5 GB», «- 12»), or between two capitalised
// words («New York»), nor inside what the cleaner said in a grabbed word's place («a markdown file link»)
private func leadGap(_ piece: SourcedText, _ grabbed: [UInt16]) -> String.Index? {
    let text = piece.text
    let words = text.split(whereSeparator: \.isWhitespace)
    guard words.count >= 8 else { return nil }
    let open = { (units: [UInt16]) in units.indices.filter { isQuote(units, $0) }.count }
    let source = { (at: String.Index) in
        let unit = text.utf16.distance(from: text.startIndex, to: at)
        return piece.words.first { $0.said.contains(unit) }?.source
    }
    let isSafe = { (after: Int) -> Bool in
        let left = words[after - 1], right = words[after]
        // the cleaner says no quote mark, so a grabbed text counts its own up to the right word
        let marks = if !grabbed.isEmpty, let at = source(right.startIndex) {
            open(Array(grabbed[..<min(at.lowerBound, grabbed.count)]))
        } else {
            open(Array(text[..<left.endIndex].utf16))
        }
        if marks % 2 == 1 { return false }
        if left.contains(where: \.isNumber) || ["-", "+", "−", "–"].contains(String(left)) { return false }
        let isCapital = { (word: Substring) in word.first(where: \.isLetter)?.isUppercase == true }
        if isCapital(left) && isCapital(right) { return false }
        let whole = { (at: String.Index) in source(at).map { grabbed.isEmpty ? $0 : wholeWord($0, in: grabbed) } }
        let before = whole(text.index(before: left.endIndex)), after = whole(right.startIndex)
        return before == nil || before != after
    }
    return [5, 4, 6, 7].first(where: isSafe).map { words[$0 - 1].endIndex }
}

// a quote mark, double or single; a single one between two letters is an apostrophe («don’t»)
private func isQuote(_ units: [UInt16], _ at: Int) -> Bool {
    let doubles: Set<UInt16> = Set("\"“”«»„".utf16), singles: Set<UInt16> = Set("'‘’".utf16)
    if doubles.contains(units[at]) { return true }
    guard singles.contains(units[at]) else { return false }
    let isLetter = { (index: Int) in units.indices.contains(index) && Unicode.Scalar(units[index]).map { $0.properties.isAlphabetic } == true }
    return !(isLetter(at - 1) && isLetter(at + 1))
}

private func firstPause(_ text: String) -> String.Index? {
    let words = { (part: Substring) in part.split(whereSeparator: \.isWhitespace).count }
    let opening = text.prefix(longestChunk)
    let early = opening.indices.first { pauses(text, at: $0) && words(text[..<$0]) >= 3 && words(text[text.index(after: $0)...]) >= 3 }
    return early ?? (text.count > 100 ? opening.dropFirst(40).indices.first { pauses(text, at: $0) } : nil)
}

// a comma, one inside a number aside
private func pauses(_ text: String, at: String.Index) -> Bool {
    let after = text.index(after: at)
    return text[at] == "," && !(after < text.endIndex && text[text.index(before: at)].isNumber && text[after].isNumber)
}

// up to its last comma past the half, else its last space
private func endOfOpening(_ text: String) -> String.Index {
    let half = text.index(text.startIndex, offsetBy: longestChunk / 2), end = text.index(text.startIndex, offsetBy: longestChunk)
    return text[half..<end].indices.last { pauses(text, at: $0) }.map(text.index(after:)) ?? text[...end].lastIndex(of: " ") ?? end
}

// `only` is --engine: one engine, no chain. the lead a language has in this read goes first on each of its chunks
func candidates(chain: [Lang: [Engine]], lang: Lang, only: Engine?, benched: [Engine: Date], lead: Engine?, now: Date) -> [Engine] {
    var result = speakers(chain: chain, lang: lang, only: only).filter { (benched[$0] ?? .distantPast) < now }
    if let lead, let at = result.firstIndex(of: lead) { result.insert(result.remove(at: at), at: 0) }
    return result
}

// a local server that is benched, or was only slow, beats a silent chunk: waited for once every candidate failed
func lastResorts(chain: [Lang: [Engine]], lang: Lang, only: Engine?, after candidates: [Engine], slow: Set<Engine> = []) -> [Engine] {
    speakers(chain: chain, lang: lang, only: only).filter { $0.facts.isLocalServer && (!candidates.contains($0) || slow.contains($0)) }
}

private func speakers(chain: [Lang: [Engine]], lang: Lang, only: Engine?) -> [Engine] {
    (only.map { [$0] } ?? chain[lang] ?? []).filter { $0.speaks(lang) }
}

// a cloud engine racing its deadline: a local server renders the same chunk meanwhile, so a miss costs nothing
func rendersAhead(_ candidates: [Engine], lead: Engine?, isPlaying: Bool) -> Engine? {
    guard lead == nil, candidates.first?.isCloud == true, !isPlaying else { return nil }
    return candidates.first { $0.facts.isLocalServer }
}

// one first-audio budget per chunk, shared by every cloud engine: misses never stack
func firstAudioBudgetEnds(isPlaying: Bool, firstAudioMs: Int, now: ContinuousClock.Instant) -> ContinuousClock.Instant? {
    isPlaying ? nil : now + .milliseconds(firstAudioMs)
}

// the good voices of ukrainian and russian are all in the cloud, and past them there is the mac's own alone: they get as
// long as a hang does (dima, 14 Dec: «a very ugly voice», after a 0.9 s miss)
func firstAudioMs(_ saved: Int, for lang: Lang) -> Int { lang == .en ? saved : max(saved, 3000) }

func isOnBudget(_ engine: Engine, lead: Engine?) -> Bool { engine.isCloud && engine != lead }

enum FirstAudioWait: Equatable {
    case asLongAsItTakes, atMost(Duration), skip

    // a local server, and the read's own voice, are not on the budget: only a hang hands their chunk on. far over
    // kokoro's 0.8 s for the longest chunk (24 Nov)
    static let hang = Duration.seconds(3)
}

// the last candidate that can speak has nothing to yield to, so it waits as long as it takes. a local server's and the lead's waits run from the
// moment nothing plays, the budget from its chunk's start or, under sound, from that moment too
func firstAudioWait(for engine: Engine, among candidates: [Engine], lead: Engine?, firstAudioMs: Int, budgetEnds: ContinuousClock.Instant?, now: ContinuousClock.Instant, hang: Duration = FirstAudioWait.hang) -> FirstAudioWait {
    guard engine != candidates.last, !candidates.isEmpty else { return .asLongAsItTakes }
    if engine.facts.isLocalServer { return .atMost(hang) }
    guard engine.isCloud else { return .asLongAsItTakes }
    if engine == lead { return .atMost(hang) }
    guard let budgetEnds else { return .atMost(.milliseconds(firstAudioMs)) }
    return budgetEnds > now ? .atMost(budgetEnds - now) : .skip
}

struct BenchDecision: Equatable {
    // how long the engine sits out; nil costs only this sentence
    var seconds: TimeInterval?
    // a local server that broke may answer the same sentence the next moment
    var asksAgain = false
    // the provider's words for an empty balance
    var quota: String?
    // a local server that is down: off until it answers, and started again. ours to keep alive
    var isDown = false
}

// how a local server failed: late, on this text alone, by breaking, or with nothing listening
enum ServerFailure { case slow, refusedText, broke, gone }

func serverFailure(_ error: Error) -> ServerFailure {
    switch error {
    case EngineError.timeout, URLError.timedOut: .slow
    case EngineError.noSound, EngineError.noVoice: .refusedText
    case EngineError.status(let code) where (400..<500).contains(code): .refusedText
    case URLError.cannotConnectToHost: .gone
    default: .broke
    }
}

// a cloud engine: quota or auth → an hour off; 5xx or offline → a minute off. a refused text costs only this chunk; a
// line that died in mid-chunk, a minute: the next sentence would wait on it again. a slow start and a missing key only
// this press: benching on a slow start turned one miss into a minute of kokoro (dima,
// 2026-09-29). a local server is never off for being slow (FRM-774): it sits out once it is gone, or broke three times
// in a row, `breaks` with this one
func bench(for error: Error, from engine: Engine, breaks: Int = 1) -> BenchDecision {
    if engine.facts.isLocalServer {
        let failure = serverFailure(error)
        let isOut = failure == .gone || failure == .broke && breaks >= 3
        return BenchDecision(asksAgain: failure == .broke && !isOut, isDown: isOut)
    }
    var decision = BenchDecision()
    decision.seconds = switch error {
    case EngineError.noKey, EngineError.noVoice, EngineError.noSound, EngineError.timeout, EngineError.busy, EngineError.oldKey: nil
    case EngineError.status(400), EngineError.status(422): nil
    case let refusal as EngineError where refusal.isOfKey: 3600
    default: 60
    }
    if case EngineError.quota(let message) = error { decision.quota = message }
    if case EngineError.status(let code) = error, let empty = engine.facts.noBalance, code == empty.status { decision.quota = empty.note }
    return decision
}

// a quota answer (elevenlabs says `quota_exceeded` in its json) is told apart from a plain status
func engineError(status: Int, body: Data) -> EngineError {
    let detail = (try? JSONSerialization.jsonObject(with: body) as? [String: Any])?["detail"] as? [String: Any]
    if detail?["code"] as? String == "concurrent_limit_exceeded" { return .busy }
    guard detail?["status"] as? String == "quota_exceeded" || detail?["code"] as? String == "quota_exceeded" else { return .status(status) }
    return .quota(detail?["message"] as? String ?? "out of quota")
}
