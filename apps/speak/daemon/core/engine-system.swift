import Foundation

// a female one whatever its quality, the best of those; another only where no female one is installed
func bestInstalled<Installed>(_ voices: [Installed], of: (Installed) -> (isFemale: Bool, quality: Int)) -> Installed? {
    voices.max { one, other in
        let (one, other) = (of(one), of(other))
        return one.isFemale == other.isFemale ? one.quality < other.quality : other.isFemale
    }
}

struct MacVoice: VoiceEngine {
    // with none named, en is macos's Spoken Content voice, which no voice list exposes, and uk and ru the best installed
    static let facts = EngineFacts(label: "macOS voice", voices: Lang.allCases.map {
        Voice(id: "", name: $0 == .en ? "Spoken Content voice (Siri)" : "best installed", lang: $0)
    })
    private let mac: any MacVoices

    init(_ parts: EngineParts) { mac = parts.mac }

    func voices() -> [Voice] { Self.facts.voices + mac.installed() }
    func render(_ chunk: Chunk, _ settings: EngineConfig, key: String?) -> Pieces { mac.render(chunk, settings) }
}
