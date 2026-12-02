// an engine's key in dima's keychain: `security add-generic-password -s x-speak -a <engine> -T <the installed binary> -w`
import Foundation
import Security

// no window over his screen, whatever the item's lock or owner asks: one that would ask reads as missing
func withNoKeychainWindows() { SecKeychainSetUserInteractionAllowed(false) }

@Sendable
func keychainKey(_ engine: Engine) -> String? { keychainKey(engine, in: nil) }

func keychainKey(_ engine: Engine, in keychain: SecKeychain?) -> String? {
    var query: [CFString: Any] = [
        kSecClass: kSecClassGenericPassword, kSecAttrService: "x-speak", kSecAttrAccount: engine.rawValue,
        kSecMatchLimit: kSecMatchLimitOne, kSecReturnData: true, kSecUseAuthenticationUI: kSecUseAuthenticationUIFail,
    ]
    if let keychain { query[kSecMatchSearchList] = [keychain] }
    var found: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &found)
    if status != errSecSuccess, status != errSecItemNotFound { log("keychain: \(engine.rawValue) not read — \(status)") }
    let key = (found as? Data).map { String(decoding: $0, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines) }
    return key.flatMap { $0.isEmpty ? nil : $0 }
}

// adds an engine's key, or replaces the one there; why not, in words that never hold the key. the daemon that adds the
// item is its owner and reads it with no window; a test hands in a keychain of its own
func keychainSetKey(_ engine: Engine, _ key: String, in keychain: SecKeychain? = nil) -> String? {
    let key = key.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !key.isEmpty else { return "the key is empty" }
    if let refusal = keychainWrite(engine, key, in: keychain) { return refusal }
    // an item made by hand with no -T takes a new value from anyone and gives it back to `security` alone
    guard keychainKey(engine, in: keychain) == key else {
        log("keychain: \(engine.rawValue) written but not read back")
        return "an x-speak item for \(engine.rawValue) was made by hand and only the security tool can read it — clear it in a "
            + "terminal with: security delete-generic-password -s x-speak -a \(engine.rawValue), then save the key again"
    }
    return nil
}

private func keychainWrite(_ engine: Engine, _ key: String, in keychain: SecKeychain?) -> String? {
    var item: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "x-speak", kSecAttrAccount: engine.rawValue]
    if let keychain { item[kSecMatchSearchList] = [keychain] }
    let value = [kSecValueData: Data(key.utf8)] as CFDictionary
    var status = SecItemUpdate(item as CFDictionary, value)
    if status == errSecItemNotFound {
        item[kSecMatchSearchList] = nil
        if let keychain { item[kSecUseKeychain] = keychain }
        item[kSecValueData] = Data(key.utf8)
        status = SecItemAdd(item as CFDictionary, nil)
    }
    guard status != errSecSuccess else { return nil }
    let reason = SecCopyErrorMessageString(status, nil).map { $0 as String } ?? "error \(status)"
    log("keychain: \(engine.rawValue) not written — \(status)")
    return "the keychain did not take the key — \(reason)"
}
