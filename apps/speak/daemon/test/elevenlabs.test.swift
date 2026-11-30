// elevenlabs' with-timestamps stream, recorded from its api on 30 Nov (Jessica, eleven_v4_turbo, «The kettle clicks
// off.»; each line's sound cut to four bytes, its normalized alignment dropped): each word marked at its first letter
import Foundation

@MainActor
enum ElevenLabsTest {
    static let recorded = [
        #"{"audio_base64":"AQIDBA==","alignment":{"characters":["T","h","e"],"character_start_times_seconds":[0.0,0.107,0.133]}}"#,
        #"{"audio_base64":"AQIDBA==","alignment":{"characters":[" ","k"],"character_start_times_seconds":[0.16,0.2]}}"#,
        #"{"audio_base64":"AQIDBA==","alignment":{"characters":[],"character_start_times_seconds":[]}}"#,
        #"{"audio_base64":"AQIDBA==","alignment":{"characters":["e","t","t","l","e"," "],"character_start_times_seconds":[0.24,0.288,0.33599999999999997,0.384,0.432,0.48]}}"#,
        #"{"audio_base64":"AQIDBA==","alignment":{"characters":["c","l","i","c","k","s"," ","o","f","f"],"character_start_times_seconds":[0.56,0.6080000000000001,0.656,0.7040000000000001,0.752,0.8,0.8800000000000001,0.9600000000000001,1.0670000000000002,1.173]}}"#,
        #"{"audio_base64":"AQIDBA==","alignment":{"characters":["."],"character_start_times_seconds":[1.28]}}"#,
        #"{"audio_base64":"AQIDBA==","alignment":null}"#,
    ]

    static func failures() async -> Int {
        let chunk = spokenChunks(of: "The kettle clicks off.")[0]
        // the answer as it came, in pieces cut anywhere: each piece's sound, then each mark as «the pill's word @ its second»
        let heard = { (pieces: [Data]) async -> String in
            var got: [String] = []
            do {
                let engine = ElevenLabs(EngineParts(net: PlantedNet(body: pieces), mac: PlantedMac()))
                for try await piece in try engine.render(chunk, EngineConfig(voice: ["*": "v"]), key: "k") {
                    got += piece.marks.map { mark in PillModel.word(mark, in: chunk).map { "\($0.text)@\(String(format: "%.2f", mark.seconds))" } ?? "none" }
                }
            } catch {
                got.append("\(error)")
            }
            return got.joined(separator: " ")
        }
        // each mark as «its word in the text @ the place of its first letter in the line»
        let lettered = { (text: String, characters: [String]) -> String in
            let line = #"{"alignment":{"characters":["# + characters.map { "\"\($0)\"" }.joined(separator: ",") + #"],"character_start_times_seconds":["# + characters.indices.map(String.init).joined(separator: ",") + "]}}"
            let marks = (try? ElevenLabsLines(text: text).read(Data(line.utf8)))?.marks ?? []
            return marks.map { mark in
                let start = text.utf16.index(text.utf16.startIndex, offsetBy: mark.range.lowerBound)
                return "\(text[start...].prefix { !$0.isWhitespace })@\(Int(mark.seconds))"
            }.joined(separator: " ")
        }
        let whole = Data(recorded.map { $0 + "\n" }.joined().utf8)
        let reader = ElevenLabsLines(text: "x")
        let odd = [#"{"audio_base64":"AQID"}"#, #"{"audio_base64":"BA=="}"#].map { (try? reader.read(Data($0.utf8)))?.pcm.map(String.init).joined(separator: ".") ?? "-" }
        return check("elevenlabs", [
            ("each word lit at its first letter", await heard([whole]), "The@0.00 kettle@0.20 clicks@0.56 off@0.96"),
            ("lines cut anywhere read the same", await heard(stride(from: 0, to: whole.count, by: 97).map { whole.subdata(in: $0..<min($0 + 97, whole.count)) }), "The@0.00 kettle@0.20 clicks@0.56 off@0.96"),
            ("a sample cut between two lines comes whole", odd.joined(separator: " | "), "1.2 | 3.4"),
            ("a space it collapsed moves no later word", "\(((try? ElevenLabsLines(text: "go  on now").read(Data(#"{"alignment":{"characters":["g","o"," ","o","n"," ","n","o","w"],"character_start_times_seconds":[0,0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.8]}}"#.utf8)))?.marks.map { "\($0.range)" }) ?? [])", #"["0..<1", "4..<5", "7..<8"]"#),
            ("a letter it says otherwise never drags the place ahead", lettered("one two three", ["o", "n", "e", " ", "f", "o", "u", "r", " ", "t", "w", "o", " ", "t", "h", "r", "e", "e"]), "one@0 two@9 three@13"),
            ("a line that is no json fails the chunk", await heard([Data("no\n".utf8)]), "noSound"),
        ])
    }
}
