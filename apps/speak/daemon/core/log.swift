import Foundation

func log(_ line: String) {
    let stamp = ISO8601DateFormatter.string(from: Date(), timeZone: .current, formatOptions: [.withFullDate, .withDashSeparatorInDate, .withSpaceBetweenDateAndTime, .withTime, .withColonSeparatorInTime, .withFractionalSeconds])
    FileHandle.standardError.write(Data("\(stamp) \(line)\n".utf8))
}

// the rights of an open log: what dima selects is written there. a terminal's are its own
func ownerOnly(_ file: Int32) {
    var now = stat()
    if fstat(file, &now) == 0, now.st_mode & S_IFMT == S_IFREG { fchmod(file, 0o600) }
}

func elapsed(_ since: ContinuousClock.Instant) -> String { milliseconds(.now - since) }

func milliseconds(_ duration: Duration) -> String {
    let parts = duration.components
    return "\(parts.seconds * 1000 + parts.attoseconds / 1_000_000_000_000_000) ms"
}

func seconds(_ duration: Duration) -> String {
    String(format: "%.1f s", Double(duration.components.seconds) + Double(duration.components.attoseconds) / 1e18)
}
