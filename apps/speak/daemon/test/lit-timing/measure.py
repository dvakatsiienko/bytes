# each kokoro mark against the word's start found in the rendered sound itself (render.sh's answers). a start is found
# only where silence (60 ms under the floor) runs right up to the word: the first 5 ms frame after it that rises above
# the floor. --swift prints `LitTimingTest.sentences`' rows: each sentence's length, and each measured word's mark and start.
# run with the tool's python (numpy): <clone>/bin/python measure.py <out dir> [--swift]
import base64, json, sys
from pathlib import Path
import numpy as np

out = Path(sys.argv[1])
rate, frame, floor = 24000, 120, 0.01  # 5 ms frames
gaps, rows, unmeasured, total, soft = [], [], 0, 0, 0
for f in sorted(out.glob("*.ndjson")):
    pcm, words = b"", []
    for line in f.read_text().splitlines():
        row = json.loads(line)
        pcm += base64.b64decode(row["pcm"])
        words += row["words"]
    sound = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
    rms = np.sqrt(np.convolve(sound**2, np.ones(frame) / frame, mode="same"))[::frame]
    pairs = []
    for w in words:
        total += 1
        at = int(w["start"] * rate / frame)
        lo, hi = max(0, at - 40), min(len(rms), at + 60)
        onset = next((i for i in range(lo + 12, hi) if rms[i] > floor and np.all(rms[i - 12 : i] <= floor)), None)
        if onset is None:
            unmeasured += 1
            continue
        gap = (onset * frame / rate - w["start"]) * 1000
        gaps.append(gap)
        pairs.append([round(w["start"], 4), round(onset * frame / rate, 4)])
        # a far word whose sound already runs, under the floor, between its mark and the start found: the finder is late
        if gap > 150 and rms[at:onset].max(initial=0) > floor / 4:
            soft += 1
    rows.append({"seconds": round(len(sound) / rate, 4), "pairs": pairs})
if "--swift" in sys.argv:
    for r in rows:
        print(f"        ({r['seconds']}, [" + ", ".join(f"({m}, {o})" for m, o in r["pairs"]) + "]),")
    sys.exit(0)
g = np.abs(np.array(gaps))
far = int(np.sum(g > 150))
print(f"words {total}, measured {len(g)} (a silence before them), unmeasured {unmeasured}")
print(f"|mark - start in the sound|: median {np.median(g):.0f} ms, 95th {np.percentile(g, 95):.0f} ms, max {g.max():.0f} ms, within 150 ms {np.mean(g <= 150) * 100:.0f} %")
print(f"signed: median {np.median(gaps):.0f} ms (positive: the sound starts after the mark)")
print(f"far (over 150 ms): {far}; of them {soft} have sound already running under the floor between the mark and the start found")
