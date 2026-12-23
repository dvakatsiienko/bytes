// the push in dB that brings each voice to the one loudness, by `script/loudness.sh <engine>/<voice> …` (23 Dec). a voice
// not here finds its own as it reads
enum LoudnessTable {
    static let pushes: [String: Double] = [
        "elevenlabs/EXAVITQu4vr4xnSDxMaL": 5.3,
        "elevenlabs/cgSgspJ2msm6clMCkdW9": 10.1,
        "fish/933563129e564b19a115bedd57b7406a": 15.8,
        "kokoro/af_alloy": 10.7,
        "kokoro/af_aoede": 6.7,
        "kokoro/af_bella": 12.3,
        "kokoro/af_heart": 11.7,
        "kokoro/af_jessica": 11.2,
        "kokoro/af_kore": 7.1,
        "kokoro/af_nicole": 12.3,
        "kokoro/af_nova": 16.2,
        "kokoro/af_river": 10.9,
        "kokoro/af_sarah": 10.2,
        "kokoro/af_sky": 13.6,
        "kokoro/bf_alice": 9.8,
        "kokoro/bf_emma": 8.7,
        "kokoro/bf_isabella": 6.3,
        "kokoro/bf_lily": 9.9,
        "speechify/harper_32": 3.9,
        "system/en": 4.7,
        "system/ru": 3.8,
        "system/uk": 3.8,
    ]
}
