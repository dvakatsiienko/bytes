// the pill's volume and speed, saved like the page: the changed key over the file as it stands
import Foundation

// what a save made elsewhere moved under the pill: the volume, and the speed of the engine it shows
func pillChanges(from before: Config, to now: Config, engine: Engine?) -> [PillModel.OpenRow.Control: Double] {
    var changes: [PillModel.OpenRow.Control: Double] = [:]
    if now.volume != before.volume { changes[.volume] = now.volume }
    if let engine, now[engine].speed != before[engine].speed { changes[.speed] = now[engine].speed }
    return changes
}

@MainActor
final class PillSaves {
    typealias Control = PillModel.OpenRow.Control

    private let store: ConfigStore
    // a drag saves once it rests, not on every step of it
    private let rest: Duration
    private let write: (String) -> Void
    // each control rests on its own; `over` is the saved value the first step was made on
    private var waiting: [Control: (engine: Engine?, over: Double?, save: Task<Void, Never>)] = [:]

    init(_ store: ConfigStore, rest: Duration = .milliseconds(400), log write: @escaping (String) -> Void = log) {
        self.store = store
        self.rest = rest
        self.write = write
    }

    // `engine` is the one the speed row showed when the value was set
    func set(_ control: Control, _ value: Double, _ engine: Engine?) {
        let before = waiting[control].flatMap { $0.engine == engine ? $0 : nil }
        waiting[control]?.save.cancel()
        let over = before.map(\.over) ?? saved(control, engine)
        waiting[control] = (engine, over, Task {
            try? await Task.sleep(for: rest)
            if Task.isCancelled { return }
            waiting[control] = nil
            // the page saved another one meanwhile: the newest save stands
            guard saved(control, engine) == over else { return write("pill: \(control.rawValue) \(value) not saved — the page saved another") }
            save(control, value, engine)
        })
    }

    private func saved(_ control: Control, _ engine: Engine?) -> Double? {
        control == .volume ? store.current.volume : engine.map { store.current[$0].speed }
    }

    private func save(_ control: Control, _ value: Double, _ engine: Engine?) {
        let patch: Json? = switch control {
        case .volume: .object(["volume": .number(value)])
        case .speed: engine.map { .object(["engines": .object([$0.rawValue: .object(["speed": .number(value)])])]) }
        }
        do { _ = try store.save(patch, over: store.saved().version) } catch { write("pill: \(control.rawValue) \(value) not saved — \(error)") }
    }
}
