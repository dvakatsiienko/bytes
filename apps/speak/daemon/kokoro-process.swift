import Darwin
import Foundation

@MainActor
final class KokoroProcess: LocalServer {
    private let paths: Paths
    private var process: Process?
    var isRunning: Bool { process?.isRunning == true }
    var command: [String] { [paths.kokoroPython, paths.kokoroMarks, "--host", "127.0.0.1", "--port", String(Kokoro.port)] }
    // ~1 ms over this user's processes
    var listener: Int32? { ownProcesses().first { listens($0, on: Kokoro.port) } }
    func command(of pid: Int32) -> [String]? { arguments(of: pid) }

    init(paths: Paths) { self.paths = paths }

    func start(with environment: [String: String]) throws {
        let server = Process()
        server.executableURL = URL(fileURLWithPath: paths.kokoroPython)
        server.arguments = Array(command.dropFirst())
        server.environment = ProcessInfo.processInfo.environment.merging(environment) { $1 }
        // launchd starts us in /, read-only, and the server makes a logs/ dir in its working directory
        server.currentDirectoryURL = URL(fileURLWithPath: paths.kokoroFolder)
        // its own log, beside the daemon's: a server that dies at start says why here
        FileManager.default.createFile(atPath: paths.kokoroLog, contents: nil)
        let logFile = FileHandle(forWritingAtPath: paths.kokoroLog)
        server.standardOutput = logFile ?? FileHandle.nullDevice
        server.standardError = logFile ?? FileHandle.nullDevice
        server.terminationHandler = { process in log("kokoro: server exited, status \(process.terminationStatus)") }
        try server.run()
        process = server
    }

    func cpuSeconds(of pid: Int32) -> Double? {
        var usage = rusage_info_current()
        let answer = withUnsafeMutablePointer(to: &usage) {
            $0.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) { proc_pid_rusage(pid, RUSAGE_INFO_CURRENT, $0) }
        }
        guard answer == 0 else { return nil }
        var base = mach_timebase_info()
        mach_timebase_info(&base)
        return Double(usage.ri_user_time + usage.ri_system_time) * Double(base.numer) / Double(base.denom) / 1e9
    }

    func end(_ pid: Int32, isForced: Bool) { kill(pid, isForced ? SIGKILL : SIGTERM) }
}

private func ownProcesses() -> [pid_t] {
    var pids = [pid_t](repeating: 0, count: 8192)
    let bytes = proc_listpids(UInt32(PROC_UID_ONLY), getuid(), &pids, Int32(pids.count * MemoryLayout<pid_t>.stride))
    return Array(pids.prefix(max(0, Int(bytes)) / MemoryLayout<pid_t>.stride))
}

private func listens(_ pid: pid_t, on port: Int) -> Bool {
    let stride = MemoryLayout<proc_fdinfo>.stride
    let size = proc_pidinfo(pid, PROC_PIDLISTFDS, 0, nil, 0)
    guard size > 0 else { return false }
    var files = [proc_fdinfo](repeating: proc_fdinfo(), count: Int(size) / stride)
    let bytes = proc_pidinfo(pid, PROC_PIDLISTFDS, 0, &files, Int32(files.count * stride))
    return files.prefix(max(0, Int(bytes)) / stride).contains { file in
        guard file.proc_fdtype == UInt32(PROX_FDTYPE_SOCKET) else { return false }
        var socket = socket_fdinfo()
        guard proc_pidfdinfo(pid, file.proc_fd, PROC_PIDFDSOCKETINFO, &socket, Int32(MemoryLayout<socket_fdinfo>.size)) > 0, socket.psi.soi_kind == Int32(SOCKINFO_TCP) else { return false }
        let tcp = socket.psi.soi_proto.pri_tcp
        return tcp.tcpsi_state == TSI_S_LISTEN && Int(UInt16(truncatingIfNeeded: tcp.tcpsi_ini.insi_lport).byteSwapped) == port
    }
}

// the kernel's copy: a count, the program's path, zeros, then each argument ended by one
private func arguments(of pid: pid_t) -> [String]? {
    var name = [CTL_KERN, KERN_PROCARGS2, pid], size = 0
    guard sysctl(&name, 3, nil, &size, nil, 0) == 0 else { return nil }
    var bytes = [UInt8](repeating: 0, count: size)
    guard sysctl(&name, 3, &bytes, &size, nil, 0) == 0, size > 4 else { return nil }
    let count = Int(bytes.withUnsafeBytes { $0.load(as: Int32.self) })
    let rest = bytes[4..<size].drop { $0 != 0 }.drop { $0 == 0 }
    return rest.split(separator: 0, maxSplits: count, omittingEmptySubsequences: false).prefix(count).map { String(decoding: $0, as: UTF8.self) }
}
