// how hard each voice is pushed, so all of them sound equally loud: what script/loudness.sh measured, and for a voice it
// did not, a number found from the first 30 s it speaks
import Foundation

@MainActor
final class VoiceLoudness {
    private let measured: [String: Double]
    // the numbers voices found by themselves, kept across starts; none: a run that keeps nothing
    private let path: String?
    private let find: @Sendable (Data) async -> Double?
    private let write: (String) -> Void
    private var found: [String: Double] = [:]
    // found while a read plays: a voice never changes its loudness inside one
    private var waiting: [String: Double] = [:]
    private var speech: [String: (sound: Data, seconds: Double)] = [:]

    init(measured: [String: Double] = LoudnessTable.pushes, path: String? = nil, find: @escaping @Sendable (Data) async -> Double? = { _ in nil }, log write: @escaping (String) -> Void = { _ in }) {
        self.measured = measured
        self.path = path
        self.find = find
        self.write = write
        guard let path, let data = FileManager.default.contents(atPath: path) else { return }
        do { found = try JSONDecoder().decode([String: Double].self, from: data) } catch { write("loudness: \(path) is not readable, its voices are measured again") }
    }

    func readBegins() {
        guard !waiting.isEmpty else { return }
        found.merge(waiting) { $1 }
        waiting = [:]
    }

    func gain(of engine: Engine, _ lang: Lang, _ settings: EngineConfig) -> Double {
        let voice = Self.name(engine, lang, settings)
        return pow(10, (measured[voice] ?? found[voice] ?? safePush(of: engine)) / 20)
    }

    // a rendered chunk of a voice with no number; past 30 s of speech its number is looked for once, off the read's way
    func rendered(_ sound: [Rendered], by engine: Engine, _ lang: Lang, _ settings: EngineConfig) {
        let voice = Self.name(engine, lang, settings)
        guard measured[voice] == nil, found[voice] == nil, waiting[voice] == nil else { return }
        var (kept, seconds) = speech[voice] ?? (Data(), 0)
        for piece in sound {
            kept += piece.pcm
            seconds += piece.spokenSeconds
        }
        guard seconds >= 30 else { return speech[voice] = (kept, seconds) }
        speech[voice] = nil
        Task { [find, kept] in
            guard let push = await find(kept) else { return write("loudness: \(voice) could not be measured") }
            waiting[voice] = push
            write("loudness: \(voice) is pushed \(push) dB from the next read on")
            save()
        }
    }

    private func save() {
        guard let path else { return }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        do { try encoder.encode(found.merging(waiting) { $1 }).write(to: URL(fileURLWithPath: path), options: .atomic) } catch { write("loudness: not saved — \(error.localizedDescription)") }
    }

    // the least its engine's voices need, so a new one is never too loud; one or two voices say little of the next, so
    // then it is the least of all
    private func safePush(of engine: Engine) -> Double {
        let own = measured.filter { $0.key.hasPrefix("\(engine.rawValue)/") }.values
        return (own.count > 2 ? own.min() : measured.values.min()) ?? 0
    }

    // a voice nobody named is the engine's first, and the mac's own goes by its language
    private static func name(_ engine: Engine, _ lang: Lang, _ settings: EngineConfig) -> String {
        let id = [settings.voice(for: lang), engine.facts.voices.first?.id].compactMap { $0 }.first { !$0.isEmpty }
        return "\(engine.rawValue)/\(id ?? lang.rawValue)"
    }
}
