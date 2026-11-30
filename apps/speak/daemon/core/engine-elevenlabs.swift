import Foundation

struct ElevenLabs: VoiceEngine {
    // female only (dima's blind test). premades answered 200 on the restricted key; charlotte and aria are library
    // voices, which answer 402 on free and restricted keys (2026-09-29)
    static let facts = EngineFacts(label: "ElevenLabs", keyName: "ELEVENLABS_API_KEY", streams: true, voices: [
        Voice(id: "EXAVITQu4vr4xnSDxMaL", name: "Sarah"),
        Voice(id: "FGY2WhTYpPnrIDTdsKH5", name: "Laura"),
        Voice(id: "Xb7hH8MSUJpSbSDYk0k2", name: "Alice"),
        Voice(id: "XrExE9yKIg1WjnnlVkGX", name: "Matilda"),
        Voice(id: "cgSgspJ2msm6clMCkdW9", name: "Jessica"),
        Voice(id: "pFZP5JQG7iQjIQuC4Bku", name: "Lily"),
    ])
    private let net: any Net

    init(_ parts: EngineParts) { net = parts.net }

    func render(_ chunk: Chunk, _ settings: EngineConfig, key: String?) throws -> Pieces {
        guard let key else { throw EngineError.noKey }
        guard let voice = settings.voice(for: chunk.lang) else { throw EngineError.noVoice }
        return streamedLines(try post(
            "https://api.elevenlabs.io/v1/text-to-speech/\(voice)/stream/with-timestamps?output_format=pcm_24000",
            ["language_code": chunk.lang.rawValue, "model_id": settings.model ?? "eleven_v4_turbo", "text": chunk.text],
            headers: ["xi-api-key": key]
        ), net, reader: { [text = chunk.text] in ElevenLabsLines(text: text).read })
    }

    // needs the key's «User» permission (user_read); a key without it answers 401 and the card keeps its last state
    func balance(key: String?, _ settings: EngineConfig) async -> Balance? {
        guard let key else { return nil }
        var request = URLRequest(url: URL(string: "https://api.elevenlabs.io/v1/user/subscription")!)
        request.setValue(key, forHTTPHeaderField: "xi-api-key")
        guard let json = await jsonObject(request, net), let used = json["character_count"] as? Int, let limit = json["character_limit"] as? Int else { return nil }
        let left = limit - used
        let refills = (json["next_character_count_reset_unix"] as? Double).map(Date.init(timeIntervalSince1970:))
        let when = refills.map { ", refills \($0.formatted(.dateTime.month(.abbreviated).day()))" } ?? ""
        // a sentence costs 30–200 credits, so under 100 left a press fails more often than it plays
        return Balance(left: Double(left), refills: refills, empty: left < 100 ? "\(left) of \(limit) credits left\(when)" : nil)
    }
}

// the with-timestamps stream: a json line per piece, its sound as base64 s16le and the characters of the text it says,
// each with its start from the stream's start (recorded 30 Nov, cut down in `test/elevenlabs.test.swift`). a word
// is marked at its first letter or digit. each character is matched against the text's next one past any space: a
// space it collapsed moves no later word, and a letter it says otherwise never drags the place ahead
final class ElevenLabsLines {
    private struct Line: Decodable {
        let audio_base64: String?
        let alignment: Alignment?
        struct Alignment: Decodable {
            let characters: [String]
            let character_start_times_seconds: [Double]
        }
    }
    private let text: String
    // where the next character is looked for
    private var after: String.Index
    private var isInWord = false
    // a sample cut between two lines
    private var carry = Data()

    init(text: String) {
        self.text = text
        after = text.startIndex
    }

    func read(_ line: Data) throws -> Rendered {
        guard let row = try? JSONDecoder().decode(Line.self, from: line) else { throw EngineError.noSound }
        let sound = carry + (row.audio_base64.flatMap { Data(base64Encoded: $0) } ?? Data())
        let pcm = Data(sound.prefix(sound.count & ~1))
        carry = Data(sound.dropFirst(pcm.count))
        var marks: [Mark] = []
        if let alignment = row.alignment {
            for (character, start) in zip(alignment.characters, alignment.character_start_times_seconds) {
                let isWordy = character.contains { $0.isLetter || $0.isNumber }
                defer { isInWord = isWordy }
                // the text's next character past any space; a letter the engine says otherwise is passed by, the place kept
                let at = text[after...].firstIndex { !$0.isWhitespace } ?? text.endIndex
                guard at < text.endIndex, String(text[at]).compare(character, options: .caseInsensitive) == .orderedSame else { continue }
                let found = at..<text.index(after: at)
                after = found.upperBound
                guard isWordy, !isInWord else { continue }
                let units = text.utf16
                marks.append(Mark(range: units.distance(from: units.startIndex, to: found.lowerBound)..<units.distance(from: units.startIndex, to: found.upperBound), seconds: start))
            }
        }
        return Rendered(pcm: pcm, marks: marks)
    }
}
