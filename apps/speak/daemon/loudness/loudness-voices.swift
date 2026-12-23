// measures voices through the daemon's own graph, into memory: no sound, no daemon. script/loudness.sh runs it
// usage: loudness-voices <lines folder> [<engine>/<voice> …]      each voice's push, and what the limiter does with it
//        loudness-voices --render <lines folder> <kokoro port> <engine>/<voice> …   the lines a voice has no sound of yet
//        loudness-voices --pair <sound.pcm> <its push> <the old gain> <folder>   old.wav and new.wav, equally loud, for an ear
import AVFoundation

// hard starts and a shout; under 500 characters, a cloud voice is asked for them once
private let english = [
    "Bob bought a big blue boat.", "Peter picked ten tests to repeat.", "STOP! Don't press that button!", "Take the top ticket, then tell the team.",
    "The build passed, and the pull request is out.", "Put both plates back, please.", "Good news: both parts are done.",
    "It broke twice, but the third try held.", "Every voice reads this line the same way.", "Press play, pause it, and pick up where you stopped.",
]
private let ukrainian = [
    "Богдан купив білий будинок.", "Петро поклав папери поруч.", "СТОП! Не тисни на цю кнопку!", "Тихо, тут працюють люди.",
    "Збірка пройшла, усе добре.", "Постав тарілки на полицю.", "Добрі новини: дві частини готові.", "Двічі зламалося, третя спроба вдала.",
    "Кожен голос читає цей рядок.", "Прочитай, зупини і почни знову.",
]

private struct Refused: Error, CustomStringConvertible { let description: String }

// kokoro's requests go to the script's own server, never the live one
private struct ScratchNet: Net {
    let port: Int
    private func moved(_ request: URLRequest) -> URLRequest {
        var request = request
        request.url = request.url.flatMap { URL(string: $0.absoluteString.replacingOccurrences(of: ":\(Kokoro.port)/", with: ":\(port)/")) }
        return request
    }
    func open(_ request: URLRequest) async throws -> (status: Int, body: AsyncThrowingStream<Data, Error>) { try await LiveNet().open(moved(request)) }
    func whole(_ request: URLRequest) async throws -> (status: Int, body: Data) { try await LiveNet().whole(moved(request)) }
}

@main
struct LoudnessVoices {
    static func main() async {
        do {
            var arguments = Array(CommandLine.arguments.dropFirst())
            if arguments.first == "--render", arguments.count > 3, let port = Int(arguments[2]) {
                for voice in arguments[3...] { await renderLines(of: voice, into: arguments[1], port: port) }
                return
            }
            if arguments.first == "--pair", arguments.count == 5, let push = Double(arguments[2]), let old = Double(arguments[3]) {
                return try pair(of: Data(contentsOf: URL(fileURLWithPath: arguments[1])), push: push, old: old, in: arguments[4])
            }
            guard !arguments.isEmpty else { throw Refused(description: "usage: loudness-voices <lines folder> [<engine>/<voice> …]") }
            let folder = arguments.removeFirst()
            for voice in arguments { try measure(voice, in: folder) }
        } catch {
            FileHandle.standardError.write(Data("loudness: \(error)\n".utf8))
            exit(1)
        }
    }

    private static func place(_ voice: String, _ line: Int, in folder: String) -> String { "\(folder)/\(voice.replacingOccurrences(of: "/", with: "-"))-\(line).pcm" }

    // a refusal costs that voice alone
    @MainActor
    private static func renderLines(of name: String, into folder: String, port: Int) async {
        let parts = name.split(separator: "/", maxSplits: 1).map(String.init)
        guard let engine = Engine(rawValue: parts[0]), parts.count == 2 else { return print("\(name): no such voice") }
        let lang = Lang(rawValue: parts[1]) ?? .en, isNamed = Lang(rawValue: parts[1]) == nil
        let voice = engine.type.init(EngineParts(net: ScratchNet(port: port), mac: MacRender()))
        let key = engine.facts.keyName.flatMap { ProcessInfo.processInfo.environment[$0] }
        var spent = 0
        for (index, text) in (lang == .en ? english : ukrainian).enumerated() {
            let path = place(name, index, in: folder)
            if FileManager.default.fileExists(atPath: path) { continue }
            do {
                var sound = Data()
                for try await piece in try voice.render(Chunk(lang: lang, text: text), EngineConfig(voice: isNamed ? ["*": parts[1]] : [:]), key: key) { sound += piece.pcm }
                guard sound.count > 24000 else { throw EngineError.noSound }
                try sound.write(to: URL(fileURLWithPath: path), options: .atomic)
                spent += text.count
            } catch {
                print("\(name): line \(index + 1) refused, \(error)")
                break
            }
        }
        if spent > 0 { print("\(name): \(spent) characters rendered") }
    }

    private static func measure(_ name: String, in folder: String) throws {
        let lines = (0..<english.count).compactMap { FileManager.default.contents(atPath: place(name, $0, in: folder)) }
        guard lines.count == english.count else { return print("\(name): \(lines.count) of \(english.count) lines, not measured") }
        let speech = lines.reduce(Data(), +)
        guard let push = try push(for: speech, heard: { try rendered(speech, gain: gain(ofPush: $0)) }) else { return print("\(name): no speech in it") }
        let gain = gain(ofPush: push)
        let heard = try rendered(speech, gain: gain)
        let peak = 20 * log10(heard.map(abs).max() ?? 0)
        // the shout, then a line, against the line alone: a limiter still pressing after the shout makes it quieter
        let shout = lines[2].spoken, gap = Data(count: 2400)
        let drops = try lines.enumerated().filter { $0.offset != 2 }.map { _, line in
            let word = Data(line.spoken.prefix(24000))
            let after = try rendered(shout + gap + word, gain: gain), alone = try rendered(Data(count: shout.count) + gap + word, gain: gain)
            let from = shout.count + gap.count
            return 10 * log10(power(after[from..<from + word.count]) / power(alone[from..<from + word.count]))
        }
        let flat = try flatPairs(speech, gain)
        print(String(format: "%@: push %.1f dB, %.1f LUFS, peak %.2f dB, flat pairs %d (cut the old way, %d), pressed over 1 dB %.1f %% and over 3 dB %.1f %% of its speech, after a shout %.2f dB at worst",
                     name, push, loudness(of: heard) ?? 0, peak, flat.now, flat.cut,
                     try pressed(speech, gain, by: 1), try pressed(speech, gain, by: 3), drops.min() ?? 0))
    }

    // the old player's flat cut against the limiter; the louder one is turned down, or the ear picks it for that alone
    private static func pair(of speech: Data, push: Double, old gain: Double, in folder: String) throws {
        let new = try rendered(speech, gain: pow(10, push / 20)), old = try rendered(cut(speech, at: gain), gain: 1).map { $0 / SpeechGraph.ceiling }
        guard let newLevel = loudness(of: new), let oldLevel = loudness(of: old) else { throw Refused(description: "no speech in it") }
        let level = min(newLevel, oldLevel)
        for (name, sound, own) in [("old", old, oldLevel), ("new", new, newLevel)] {
            let turn = Float(pow(10, (level - own) / 20))
            let format = AVAudioFormat(standardFormatWithSampleRate: 48000, channels: 1)!
            let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(sound.count))!
            buffer.frameLength = AVAudioFrameCount(sound.count)
            for at in sound.indices { buffer.floatChannelData![0][at] = sound[at] * turn }
            try AVAudioFile(forWriting: URL(fileURLWithPath: "\(folder)/\(name).wav"), settings: format.settings).write(from: buffer)
            print(String(format: "%@: %.1f LUFS as played, %.1f in the file", name, own, level))
        }
    }

    // full scale is where the old player cut
    private static func cut(_ speech: Data, at gain: Double) -> Data {
        speech.withUnsafeBytes { raw in
            raw.bindMemory(to: Int16.self).reduce(into: Data()) { cut, sample in
                withUnsafeBytes(of: Int16(max(-32767, min(32767, Double(sample) * gain)))) { cut.append(contentsOf: $0) }
            }
        }
    }

    private static func power(_ sound: ArraySlice<Float>) -> Double { sound.reduce(0) { $0 + Double($1) * Double($1) } / Double(sound.count) }

    // two samples in a row at the top are a peak cut flat
    // and how many there are when the top is cut, the old way
    private static func flatPairs(_ speech: Data, _ gain: Double) throws -> (now: Int, cut: Int) {
        let held = try rendered(speech, gain: gain), free = try rendered(speech, gain: 0.5)
        let top = held.map(abs).max() ?? 0
        let pairs = { (sound: [Float]) in zip(sound, sound.dropFirst()).filter { abs($0) > top * 0.98 && $0 == $1 }.count }
        return (pairs(held), pairs(free.map { max(-top, min(top, $0 * Float(gain / 0.5))) }))
    }

    // the share of 10 ms windows of speech the limiter holds down by more than `limit` dB
    private static func pressed(_ speech: Data, _ gain: Double, by limit: Double) throws -> Double {
        let free = try rendered(speech, gain: 0.5), held = try rendered(speech, gain: gain)
        var speaks = 0, isHeld = 0
        for from in stride(from: 0, to: free.count - 480, by: 480) {
            let plain = power(free[from..<from + 480]) * pow(gain / 0.5, 2)
            guard plain > 1e-3 else { continue }
            speaks += 1
            if 10 * log10(plain / power(held[from..<from + 480])) > limit { isHeld += 1 }
        }
        return 100 * Double(isHeld) / Double(max(1, speaks))
    }
}

private extension Data {
    // its quiet ends off
    var spoken: Data { Rendered(pcm: self).trimmingLead(to: 0).trimmingTail(to: 0).pcm }
}
