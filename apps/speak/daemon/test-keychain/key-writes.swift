import Foundation
import Security

// the set-key writer on a throwaway keychain of the test's own: never dima's, and no stub stands in for the write
@main
enum KeyWrites {
    @MainActor static func main() {
        withNoKeychainWindows()
        let folder = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("key-writes-\(UUID().uuidString)")
        let path = folder.appendingPathComponent("test.keychain-db").path
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let problems = writes(path)
        _ = security(["delete-keychain", path])
        try? FileManager.default.removeItem(at: folder)
        print(problems.isEmpty ? "key-writes: a key is added, replaced, read back and in use with no reload" : "key-writes: " + problems.joined(separator: "; "))
        exit(problems.isEmpty ? 0 : 1)
    }

    @MainActor private static func writes(_ path: String) -> [String] {
        guard security(["create-keychain", "-p", "key-writes", path]) == 0 else { return ["no throwaway keychain was made"] }
        var opened: SecKeychain?
        guard SecKeychainOpen(path, &opened) == errSecSuccess, let keychain = opened else { return ["the throwaway keychain did not open"] }
        let isThere = { (engine: Engine) in security(["find-generic-password", "-s", "x-speak", "-a", engine.rawValue, path]) == 0 }
        var problems: [String] = []
        if let refusal = keychainSetKey(.fish, "first-key", in: keychain) { problems.append("a first key was refused: \(refusal)") }
        if !isThere(.fish) { problems.append("security finds no item after a first save") }
        if keychainKey(.fish, in: keychain) != "first-key" { problems.append("the first key is not the one read") }
        if let refusal = keychainSetKey(.fish, "second-key", in: keychain) { problems.append("a second key was refused: \(refusal)") }
        if keychainKey(.fish, in: keychain) != "second-key" { problems.append("a second save did not replace the first") }
        if isThere(.elevenlabs) { problems.append("an engine never saved has an item") }
        // an item made by hand with no -T takes the write and refuses the read back: the save says so, and how to clear it
        _ = security(["add-generic-password", "-s", "x-speak", "-a", Engine.speechify.rawValue, "-w", "hand-key", path])
        let (handMade, handMadeLog) = logged { keychainSetKey(.speechify, "new-key-4712", in: keychain) ?? "taken" }
        if !handMade.contains("security delete-generic-password -s x-speak -a speechify") {
            problems.append("a hand-made item's refusal names no way out: \(handMade)")
        }
        if (handMade + handMadeLog).contains("4712") { problems.append("a hand-made item's refusal holds the key") }
        let blank = keychainSetKey(.fish, "  ", in: keychain)
        if blank != "the key is empty" || keychainKey(.fish, in: keychain) != "second-key" {
            problems.append("a blank key was not refused as empty: \(blank ?? "taken")")
        }
        let keys = Keys(run: nil, log: { _ in })
        keys.keep("second-key", for: .fish)
        if keys[.fish] != "second-key" { problems.append("a kept key is not in use at once") }
        problems += throughTheSocket(keychain)
        return problems
    }

    // the socket's own line, decoded and run as the daemon runs it, onto the throwaway keychain: red with the op gone
    @MainActor private static func throughTheSocket(_ keychain: SecKeychain) -> [String] {
        let commands = KeyOnly(keychain: keychain)
        let sent = { (line: String) -> String in
            guard let request = try? JSONDecoder().decode(Request.self, from: Data(line.utf8)) else { return "not decoded" }
            let reply = (try? JSONEncoder().encode(run(request, with: commands))) ?? Data()
            return String(decoding: reply, as: UTF8.self)
        }
        var problems: [String] = []
        let (saved, savedLog) = logged { sent(#"{"op":"set-key","engine":"elevenlabs","key":"socket-key-4711"}"#) }
        if keychainKey(.elevenlabs, in: keychain) != "socket-key-4711" { problems.append("the socket's set-key wrote no key: \(saved)") }
        if commands.keys[.elevenlabs] != "socket-key-4711" { problems.append("the socket's set-key left the key out of use") }
        let (refused, refusedLog) = logged { sent(#"{"op":"set-key","engine":"kokoro","key":"socket-key-4711"}"#) }
        if !refused.contains("error") { problems.append("a key for an engine that takes none was not refused") }
        for (what, text) in [("the answer", saved), ("the refusal", refused), ("the log", savedLog + refusedLog)] where text.contains("4711") {
            problems.append("\(what) holds the key")
        }
        return problems
    }

    // what `body` writes to the daemon's log, stderr, while it runs
    private static func logged(_ body: () -> String) -> (String, String) {
        let file = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("key-writes-\(UUID().uuidString).log")
        FileManager.default.createFile(atPath: file.path, contents: nil)
        let saved = dup(STDERR_FILENO)
        let handle = try? FileHandle(forWritingTo: file)
        if let handle { dup2(handle.fileDescriptor, STDERR_FILENO) }
        let answer = body()
        dup2(saved, STDERR_FILENO)
        close(saved)
        let text = (try? String(contentsOf: file, encoding: .utf8)) ?? ""
        try? FileManager.default.removeItem(at: file)
        return (answer, text)
    }

    // its exit code; what it prints stays out of the test's output
    private static func security(_ arguments: [String]) -> Int32 {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/security")
        process.arguments = arguments
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        do { try process.run() } catch { return -1 }
        process.waitUntilExit()
        return process.terminationStatus
    }
}

// the daemon's set-key and nothing else: the real writer onto the test's keychain, then the key in use
@MainActor
private final class KeyOnly: DaemonCommands {
    let keys = Keys(run: nil, log: { _ in })
    private let keychain: SecKeychain

    init(keychain: SecKeychain) { self.keychain = keychain }

    func setKey(_ key: String, for engine: Engine) -> String? {
        if let refusal = keychainSetKey(engine, key, in: keychain) { return refusal }
        keys.keep(key, for: engine)
        return nil
    }

    func status() -> Status { fatalError("set-key only") }
    func voices(of engine: Engine) -> [Voice] { fatalError("set-key only") }
    func reload() -> String? { fatalError("set-key only") }
    func savedSettings() throws -> SavedSettings { fatalError("set-key only") }
    func save(_ patch: Json?, over version: String?) throws -> SavedSettings { fatalError("set-key only") }
    func heart(engine: String?, voice: String?, isOn: Bool?) throws -> SavedSettings { fatalError("set-key only") }
    func togglePause() { fatalError("set-key only") }
    func stop() { fatalError("set-key only") }
    func restart() -> String? { fatalError("set-key only") }
    func demoPill() { fatalError("set-key only") }
    func wave(on: Bool, glide: Double?, flow: Double?) -> String? { fatalError("set-key only") }
    func hidePill() { fatalError("set-key only") }
    func blockMain(for seconds: Double) { fatalError("set-key only") }
    func chunks(of text: String) -> [Chunk] { fatalError("set-key only") }
    func read(_ parts: [Chunk]) { fatalError("set-key only") }
    func preview(_ text: String, with engine: Engine, settings: EngineConfig?) -> Int { fatalError("set-key only") }
}
