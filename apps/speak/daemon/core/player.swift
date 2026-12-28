// the one queue of sound: what is scheduled, what is over, who waits for the end. the audio device is handed in
import Foundation

@MainActor
protocol AudioDevice: AnyObject {
    // the engine holds the output
    var isRunning: Bool { get }
    var isPlaying: Bool { get }
    // the output went away under the engine
    var onGone: (String) -> Void { get set }
    func start() throws
    func play()
    // the sound holds where it is
    func pause()
    // drops what is scheduled
    func stop()
    // the output is let go, the graph kept
    func rest()
    // the engine ends; the next start takes the current output
    func release()
    func setSpeed(_ speed: Double)
    // s16le mono 24 kHz, two bytes or more; `whenOver` once it was heard, not once it was taken
    func schedule(_ pcm: Data, gain: Double, whenOver: @escaping @MainActor () -> Void)
}

@MainActor
final class Player {
    private let device: any AudioDevice
    private let settling: Duration
    // reads that warmed the output: a stop's late rest never takes it from the read after it
    private var warms = 0
    private let now: () -> SuspendingClock.Instant
    private let write: (String) -> Void
    private var clock = PlayClock()
    // seconds of sound scheduled since the read began, at 1×, and the stretches of it a device dropped
    private(set) var sound = 0.0
    private(set) var dropped: [Range<Double>] = []
    // the read's letters in chunks not begun yet, and in chunks whose sound all came, with that sound; the chunk coming
    // in, from where its sound starts. the sound still to come is guessed from the seconds a letter took
    private var letters = (ahead: 0, done: 0)
    private var soundDone = 0.0
    private var coming: (letters: Int, from: Double)?
    // the share last told: a guess that changes as a chunk renders never moves the meter back
    private var told = 0.0
    // the speed of each sound not over yet, in order: the one that plays keeps its own while the next is scheduled
    private var speeds: [Double] = []
    private var pending: Int { speeds.count }
    private var drainWaiters: [UUID: CheckedContinuation<Void, Never>] = [:]
    private var generation = 0
    // every buffer ever scheduled: a stop's delayed rest holds off once anything new was scheduled after it
    private var scheduled = 0
    // what is scheduled waits for the resume
    private var isPaused = false
    // when the queue ran dry mid-read: the next buffer logs the silence the listener heard
    private var dryAt: ContinuousClock.Instant?
    // since when nothing is scheduled, by itself or by a stop; a pause is not part of it
    private(set) var quietSince: ContinuousClock.Instant?
    // how long nothing played before the last sound that broke a silence; none, when the next came in time
    private(set) var silence = Duration.zero

    var isPlaying: Bool { pending > 0 }

    init(device: any AudioDevice, settling: Duration = .seconds(2), now: @escaping () -> SuspendingClock.Instant = { .now }, log write: @escaping (String) -> Void) {
        self.device = device
        self.settling = settling
        self.now = now
        self.write = write
        device.onGone = { [weak self, weak device] why in
            write("audio: \(why), engine released")
            self?.stop()
            device?.release()
        }
    }

    // seconds heard, and seconds into the sound, since the read began
    var played: (heard: Double, position: Double) { clock.reading(at: now()) }

    // where the read is in its sound, a stretch the device dropped counted as past: what a sentence's start is held against
    var head: Double { dropped.reduce(played.position) { $0 + $1.upperBound - $1.lowerBound } }

    // how far the read is, 0 to 1: the sound past so far over the whole read's sound, the chunks not rendered yet guessed
    // from the seconds each letter took so far. a cut-off stretch counts as past
    var heardShare: Double? {
        guard sound > 0 else { return nil }
        let perLetter = letters.done > 0 ? soundDone / Double(letters.done) : firstSecondsPerLetter
        // a chunk still streaming in is at least as long as its letters say
        let stillComing = coming.map { max(0, Double($0.letters) * perLetter - (sound - $0.from)) } ?? 0
        told = max(told, min(1, head / (sound + stillComing + Double(letters.ahead) * perLetter)))
        return told
    }

    func readBegan(letters total: Int = 0) {
        clock = PlayClock()
        sound = 0
        dropped = []
        letters = (total, 0)
        soundDone = 0
        coming = nil
        told = 0
    }

    // a chunk's first sound came; its sound starts at `from`
    func chunkBegan(letters count: Int, from: Double) {
        letters.ahead -= count
        coming = (count, from)
    }

    // a chunk's sound all came, or no voice spoke it
    func chunkEnded(letters count: Int) {
        if let coming {
            letters.done += coming.letters
            soundDone += sound - coming.from
        } else {
            letters.ahead -= count
        }
        coming = nil
    }

    // the output starts while the first chunk is asked, so it is up when the sound lands (20–70 ms off the first
    // sound); a read that ends or fails rests it as before. a refused start is tried again at the first sound
    func warm() {
        warms += 1
        if !device.isRunning { try? device.start() }
    }

    // as loud and as fast as the voice plays
    func schedule(_ pcm: Data, _ settings: EngineConfig) throws {
        if speeds.allSatisfy({ $0 == settings.speed }) { setSpeed(settings.speed) }
        guard pcm.count > 1 else { return }
        if !device.isRunning { try device.start() }
        if !isPaused, !device.isPlaying { device.play() }
        if pending == 0, let dryAt { write("silence: \(elapsed(dryAt)) mid-read") }
        silence = pending == 0 ? quietSince.map { .now - $0 } ?? .zero : .zero
        dryAt = nil
        quietSince = nil
        speeds.append(settings.speed)
        sound += Double(pcm.count / 2) / 24000
        scheduled += 1
        if !isPaused { clock.runs(at: now()) }
        let scheduledIn = generation
        device.schedule(pcm, gain: settings.gain) { [weak self] in
            guard let self, self.generation == scheduledIn else { return }
            let over = self.speeds.removeFirst()
            if let next = self.speeds.first, next != over { self.setSpeed(next) }
            if self.pending == 0 {
                self.clock.holds(at: self.now())
                self.dryAt = .now
                self.quietSince = .now
                self.releaseWaiters()
            }
        }
    }

    private func setSpeed(_ speed: Double) {
        device.setSpeed(speed)
        clock.setSpeed(speed, at: now())
    }

    func pause() {
        isPaused = true
        clock.holds(at: now())
        device.pause()
    }

    // with nothing scheduled there is nothing to play yet: the next sound starts the device
    func resume() {
        isPaused = false
        // a silence someone asked for is not a gap
        if dryAt != nil { dryAt = .now }
        if quietSince != nil { quietSince = .now }
        if pending > 0 {
            clock.runs(at: now())
            device.play()
        }
    }

    // or the wait was cancelled
    func drained() async {
        if pending == 0 { return }
        let waiter = UUID()
        await withTaskCancellationHandler {
            await withCheckedContinuation { drainWaiters[waiter] = $0 }
        } onCancel: {
            // on main, so never before the wait is stored
            Task { @MainActor in drainWaiters.removeValue(forKey: waiter)?.resume() }
        }
    }

    // the engine rests 2 s later, unless a new read warmed it or scheduled audio meanwhile: one left running feeds the meter's tap
    // silence, and hours of it once froze the pill; one rested at once restarted under the next read and stumbled the
    // F4-over-F4 hand-off. a new read's own idle() rests it once that read ends
    func stop() {
        generation += 1
        device.stop()
        clock.holds(at: now())
        let head = self.head
        if head < sound { dropped.append(head..<sound) }
        speeds = []
        dryAt = nil
        quietSince = .now
        releaseWaiters()
        let stoppedAt = (scheduled, warms)
        Task {
            if settling > .zero { try? await Task.sleep(for: settling) }
            if (scheduled, warms) == stoppedAt { device.rest() }
        }
    }

    // an idle engine still holds the output; let it go between jobs
    func idle() {
        dryAt = nil
        if pending == 0 { device.rest() }
    }

    private func releaseWaiters() {
        drainWaiters.values.forEach { $0.resume() }
        drainWaiters = [:]
    }
}

// seconds a letter takes at 1× before any chunk of the read came whole; a guess of ~14 letters a second, not measured
private let firstSecondsPerLetter = 0.07
