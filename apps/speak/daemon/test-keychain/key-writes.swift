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
        if isThere(.gemini) { problems.append("an engine never saved has an item") }
        let keys = Keys(run: nil, log: { _ in })
        keys.keep("second-key", for: .fish)
        if keys[.fish] != "second-key" { problems.append("a kept key is not in use at once") }
        return problems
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
