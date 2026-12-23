// a voice's samples on their way out: the player, the speed stage, the limiter, the mixer. the daemon runs it on the
// mac's output, the loudness script and a voice's own number run it into memory
import AVFoundation

final class SpeechGraph {
    static let ceiling: Float = 0.85
    let engine: AVAudioEngine
    let node = AVAudioPlayerNode()
    // speed without a pitch shift, applied on playback so no engine re-renders for it
    private let pace = AVAudioUnitTimePitch()
    // presses down a peak it sees coming, 5 ms ahead: a sample cut flat at the top is the sound of a guitar's distortion.
    // after the speed stage, which moves the peaks
    private let limiter = AVAudioUnitEffect(audioComponentDescription: AudioComponentDescription(
        componentType: kAudioUnitType_Effect, componentSubType: kAudioUnitSubType_PeakLimiter, componentManufacturer: kAudioUnitManufacturer_Apple, componentFlags: 0, componentFlagsMask: 0))
    // to the output's 48 kHz before the limiter: a peak that rises between two samples is seen too
    private let rate = AVAudioMixerNode()
    private let format = AVAudioFormat(standardFormatWithSampleRate: 24000, channels: 1)!

    init(_ engine: AVAudioEngine) {
        self.engine = engine
        for unit in [node, pace, rate, limiter] { engine.attach(unit) }
        engine.connect(node, to: pace, format: format)
        engine.connect(pace, to: rate, format: format)
        let wide = AVAudioFormat(standardFormatWithSampleRate: 48000, channels: 1)!
        engine.connect(rate, to: limiter, format: wide)
        engine.connect(limiter, to: engine.mainMixerNode, format: wide)
        AudioUnitSetParameter(limiter.audioUnit, kLimiterParam_AttackTime, kAudioUnitScope_Global, 0, 0.005, 0)
        AudioUnitSetParameter(limiter.audioUnit, kLimiterParam_DecayTime, kAudioUnitScope_Global, 0, 0.04, 0)
        // the limiter stops at full scale, a hair over at worst: the step down keeps every peak under −1 dB
        setVolume(1)
    }

    // 0 to 1, heard at once
    func setVolume(_ volume: Double) { engine.mainMixerNode.outputVolume = Self.ceiling * Float(volume) }

    func setSpeed(_ speed: Double) {
        pace.rate = Float(speed)
        // at 1× the speed stage is skipped, so its buffering adds nothing to pause, resume or the first sample
        pace.bypass = speed == 1
    }

    // s16le mono 24 kHz, pushed as hard as asked: what passes the top is the limiter's to press
    func buffer(_ pcm: Data, gain: Double) -> AVAudioPCMBuffer {
        let frames = pcm.count / 2
        let gain = Float(gain)
        let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(frames))!
        buffer.frameLength = AVAudioFrameCount(frames)
        let out = buffer.floatChannelData![0]
        pcm.withUnsafeBytes { raw in
            let samples = raw.bindMemory(to: Int16.self)
            for i in 0..<frames { out[i] = Float(Int16(littleEndian: samples[i])) / 32768 * gain }
        }
        return buffer
    }
}

// off main: 30 s of speech takes about 0.2 s
@Sendable
func findPush(for speech: Data) async -> Double? {
    await Task.detached(priority: .utility) { try? push(for: speech, heard: { try rendered(speech, gain: gain(ofPush: $0)) }) }.value
}

// what the output would get, 48 kHz mono, with no device and no sound
func rendered(_ pcm: Data, gain: Double, speed: Double = 1, volume: Double = 1) throws -> [Float] {
    let engine = AVAudioEngine()
    let format = AVAudioFormat(standardFormatWithSampleRate: 48000, channels: 1)!
    try engine.enableManualRenderingMode(.offline, format: format, maximumFrameCount: 4096)
    let graph = SpeechGraph(engine)
    graph.setSpeed(speed)
    graph.setVolume(volume)
    try engine.start()
    graph.node.scheduleBuffer(graph.buffer(pcm, gain: gain), completionHandler: nil)
    graph.node.play()
    let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 4096)!
    // the stages' own delay comes out after the last sample
    var left = Int((Double(pcm.count / 2) / 24000 / speed + 0.1) * 48000)
    var out: [Float] = []
    while left > 0, try engine.renderOffline(AVAudioFrameCount(min(4096, left)), to: buffer) == .success {
        out += UnsafeBufferPointer(start: buffer.floatChannelData![0], count: Int(buffer.frameLength))
        left -= Int(buffer.frameLength)
    }
    engine.stop()
    return out
}
