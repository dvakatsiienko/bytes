// a step on the pill and a save from the page, in either order: the newest save of one value stands
import Foundation

@MainActor
enum PillSavesTest {
    static func failures() async -> Int {
        var rows: [(name: String, got: String, want: String)] = []
        let row = { (name: String, act: @MainActor (PillSaves, (String) -> Void) async -> Void, want: String) in
            let file = Scratch()
            defer { file.remove() }
            file.put(StoreTest.shape)
            let store = file.store
            store.refresh()
            var lines: [String] = []
            let pill = PillSaves(store, rest: .milliseconds(20), log: { lines.append($0) })
            var moved: [String] = []
            store.onChange = { before in
                moved += pillChanges(from: before, to: store.current, engine: .kokoro).map { "\($0.rawValue) \($1)" }.sorted()
            }
            await act(pill) { patch in _ = try? store.save(StoreTest.json(patch), over: store.saved().version) }
            try? await Task.sleep(for: .milliseconds(60))
            rows.append((name, ["volume \(store.current.volume), kokoro \(store.current[.kokoro].speed), fish \(store.current[.fish].speed)"].joined() + " | moved " + moved.joined(separator: ", ") + lines.map { " | \($0)" }.joined(), want))
        }
        await row("a drag saves where it rests", { pill, _ in for value in [81.0, 82, 83] { pill.set(.volume, value, .kokoro) } }, "volume 83.0, kokoro 1.0, fish 1.0 | moved volume 83.0")
        await row("a step the page saved over is dropped", { pill, page in
            pill.set(.volume, 81, .kokoro)
            page(#"{"volume":50}"#)
        }, "volume 50.0, kokoro 1.0, fish 1.0 | moved volume 50.0 | pill: volume 81.0 not saved — the page saved another")
        await row("a step right after the page's save stands, though one waited", { pill, page in
            pill.set(.volume, 81, .kokoro)
            page(#"{"volume":50}"#)
            pill.set(.volume, 51, .kokoro)
        }, "volume 51.0, kokoro 1.0, fish 1.0 | moved volume 50.0, volume 51.0")
        await row("the page's save of another key drops no step", { pill, page in
            pill.set(.volume, 81, .kokoro)
            page(#"{"meterFlowMs":1,"engines":{"fish":{"speed":1.5}}}"#)
        }, "volume 81.0, kokoro 1.0, fish 1.5 | moved volume 81.0")
        await row("a speed is its engine's, and rests beside the volume", { pill, page in
            pill.set(.speed, 1.2, .kokoro)
            pill.set(.volume, 81, .kokoro)
            page(#"{"engines":{"kokoro":{"speed":1.5}}}"#)
        }, "volume 81.0, kokoro 1.5, fish 1.0 | moved speed 1.5, volume 81.0 | pill: speed 1.2 not saved — the page saved another")
        await row("a step after the page's save lands", { pill, page in
            page(#"{"volume":50}"#)
            pill.set(.volume, 51, .kokoro)
        }, "volume 51.0, kokoro 1.0, fish 1.0 | moved volume 50.0, volume 51.0")
        return check("pill saves", rows)
    }
}
