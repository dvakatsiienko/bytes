# kokoro's server with one more route, /v1/audio/speech/marks: the sound and each word's start, which mlx-audio's own
# speech route drops. x-speak starts the server through this file with the tool's own python; no mlx-audio file is
# touched, so a new mlx-audio keeps it, and `speak:kokoro-backup --check` renders one line through it (FRM-290)
import asyncio
import base64
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import numpy as np
from fastapi import HTTPException, Response
from pydantic import BaseModel

from mlx_audio import server

# every load and render on one thread of its own: mlx binds its streams to the thread that made them, and the
# pipeline and its voices are shared, so one at a time
worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="kokoro-marks")


class MarksRequest(BaseModel):
    model: str
    input: str
    voice: str = "af_heart"
    speed: float = 1.0
    lang_code: str = "a"


# one json line per segment: its sound as base64 s16le mono at the model's rate, and the words that begin in it, each
# with its start and end in seconds from the first segment's start
@server.app.post("/v1/audio/speech/marks")
async def speech_marks(payload: MarksRequest):
    try:
        lines = await asyncio.wrap_future(worker.submit(render, payload, time.monotonic()))
    except Exception as error:
        raise HTTPException(status_code=400, detail=f"kokoro did not render: {error}") from error
    return Response("".join(lines), media_type="application/x-ndjson")


def render(payload: MarksRequest, asked: float) -> list[str]:
    began = time.monotonic()
    model = server.model_provider.load_model(payload.model)
    pipeline = model._get_pipeline(payload.lang_code)
    rate = model.sample_rate
    lines, offset, segments = [], 0.0, []
    loaded = last = time.monotonic()
    for result in pipeline(payload.input, voice=payload.voice, speed=payload.speed):
        sound = np.array(result.output.audio).reshape(-1)
        now = time.monotonic()
        segments.append(f"{ms(now - last)} ms {len(result.phonemes or '')} phonemes {len(sound) / rate:.1f} s")
        last = now
        words = [
            {"text": token.text, "start": offset + token.start_ts, "end": offset + (token.end_ts if token.end_ts is not None else token.start_ts)}
            for token in result.tokens or []
            if token.start_ts is not None and any(c.isalnum() for c in token.text)
        ]
        pcm = (np.clip(sound, -1, 1) * 32767).astype("<i2").tobytes()
        offset += len(sound) / rate
        lines.append(json.dumps({"pcm": base64.b64encode(pcm).decode("ascii"), "rate": rate, "words": words}) + "\n")
    timed(len(payload.input), began - asked, loaded - began, segments)
    return lines


# one line a render, numbers only, never a word of the text: how long it waited for the worker, loaded, and took per
# segment, and the mac's one-minute load. on a copy of the server the same 200 pieces rendered with a p90 of 695 ms at
# one time and 180 ms at another, the model's own render in both: the line says whether a slow first sound rides a busy
# mac (FRM-732)
def timed(letters: int, waited: float, loading: float, segments: list[str]) -> None:
    stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:-3]
    print(f"{stamp} render: {letters} letters, load avg {os.getloadavg()[0]:.1f}, waited {ms(waited)} ms, load {ms(loading)} ms, {'; '.join(segments) or 'no segment'}", file=sys.stderr, flush=True)


def ms(seconds: float) -> int:
    return round(seconds * 1000)


if __name__ == "__main__":
    server.main()
