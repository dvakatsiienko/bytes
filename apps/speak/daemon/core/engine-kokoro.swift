import Foundation

struct Kokoro: VoiceEngine {
    // every af_ and bf_ voice answered on the warm server (2026-09-29)
    static let facts = EngineFacts(
        label: "Kokoro (local)", languages: [.en], isLocalServer: true,
        voices: [
            "af_heart", "af_bella", "af_nicole", "af_sarah", "af_sky", "af_nova", "af_river", "af_jessica", "af_alloy", "af_aoede", "af_kore",
            "bf_emma", "bf_isabella", "bf_alice", "bf_lily",
        ].map { Voice(id: $0, name: $0) }
    )
    // clear of chords' worktree daemon on :7383
    static let port = 7385
    // the saved model only: a miss in its cache never pulls another revision
    static let serverEnvironment = ["HF_HUB_OFFLINE": "1"]
    private static let url = "http://127.0.0.1:\(port)"
    private let net: any Net

    init(_ parts: EngineParts) { net = parts.net }

    // read once the whole chunk is rendered: its words only start a piece of the pill, never the sound. a server started
    // without speak's file (one an older x-speak left running) has no marks route: the chunk reads from the plain one,
    // with no word lit
    func render(_ chunk: Chunk, _ settings: EngineConfig, key: String?) throws -> Pieces {
        let (text, net) = (chunk.text, net)
        let marked = try Self.request(text, settings), plain = try Self.plainRequest(text, settings)
        return pieces { continuation in
            let (status, body) = try await net.whole(marked)
            if status == 404 {
                log("kokoro: its server has no marks route, so this chunk lights no word — a restart of the server brings it")
                let (status, body) = try await net.whole(plain)
                guard status == 200 else { throw engineError(status: status, body: body) }
                continuation.yield(Rendered(pcm: body))
                return
            }
            guard status == 200 else { throw engineError(status: status, body: body) }
            continuation.yield(try kokoroAnswer(body, of: text))
        }
    }

    // the route speak adds to kokoro's server (`daemon/kokoro-marks.py`): the sound and each word's start
    static func request(_ text: String, _ settings: EngineConfig) throws -> URLRequest {
        try post("\(url)/v1/audio/speech/marks", ["input": text, "model": model, "voice": voice(settings)])
    }

    // mlx-audio's own route: the sound alone
    static func plainRequest(_ text: String, _ settings: EngineConfig) throws -> URLRequest {
        try post("\(url)/v1/audio/speech", ["input": text, "model": model, "response_format": "pcm", "voice": voice(settings)])
    }

    private static let model = "mlx-community/Kokoro-82M-bf16"
    private static func voice(_ settings: EngineConfig) -> String { settings.voice(for: .en) ?? facts.voices[0].id }

    // answered by a server that is up
    static func readyRequest() -> URLRequest {
        var request = URLRequest(url: URL(string: "\(url)/docs")!)
        request.timeoutInterval = 1
        return request
    }
}

// the marks route's answer: a json line per segment, its sound as base64 s16le at 24 kHz and the words that begin in
// it. each word is found in the chunk's text within three words of the one before; one kokoro spelled otherwise («2»
// said «two») gets no mark, so the word before it stays lit
func kokoroAnswer(_ body: Data, of text: String) throws -> Rendered {
    struct Line: Decodable {
        let pcm: String
        let rate: Int
        let words: [Word]
        struct Word: Decodable {
            let text: String
            let start: Double
        }
    }
    var pcm = Data(), marks: [Mark] = []
    var after = text.startIndex
    for row in body.split(separator: UInt8(ascii: "\n")) where !row.isEmpty {
        guard let line = try? JSONDecoder().decode(Line.self, from: Data(row)), line.rate == 24000, let sound = Data(base64Encoded: line.pcm) else {
            throw EngineError.noSound
        }
        pcm.append(sound)
        for word in line.words {
            guard let found = nearby(word.text, in: text, after: after, within: 3) else { continue }
            let units = text.utf16
            marks.append(Mark(range: units.distance(from: units.startIndex, to: found.lowerBound)..<units.distance(from: units.startIndex, to: found.upperBound), seconds: word.start))
            after = found.upperBound
        }
    }
    return Rendered(pcm: pcm, marks: marks)
}
