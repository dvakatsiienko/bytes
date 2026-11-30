# kokoro's server with one more route, /v1/audio/speech/marks: the sound and each word's start, which mlx-audio's own
# speech route drops. x-speak starts the server through this file with the tool's own python; no mlx-audio file is
# touched, so a new mlx-audio keeps it, and `speak:kokoro-backup --check` renders one line through it (FRM-290)
import asyncio
import base64
import json
from concurrent.futures import ThreadPoolExecutor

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
        lines = await asyncio.wrap_future(worker.submit(render, payload))
    except Exception as error:
        raise HTTPException(status_code=400, detail=f"kokoro did not render: {error}") from error
    return Response("".join(lines), media_type="application/x-ndjson")


def render(payload: MarksRequest) -> list[str]:
    model = server.model_provider.load_model(payload.model)
    pipeline = model._get_pipeline(payload.lang_code)
    rate = model.sample_rate
    lines, offset = [], 0.0
    for result in pipeline(payload.input, voice=payload.voice, speed=payload.speed):
        sound = np.array(result.output.audio).reshape(-1)
        words = [
            {"text": token.text, "start": offset + token.start_ts, "end": offset + (token.end_ts if token.end_ts is not None else token.start_ts)}
            for token in result.tokens or []
            if token.start_ts is not None and any(c.isalnum() for c in token.text)
        ]
        pcm = (np.clip(sound, -1, 1) * 32767).astype("<i2").tobytes()
        offset += len(sound) / rate
        lines.append(json.dumps({"pcm": base64.b64encode(pcm).decode("ascii"), "rate": rate, "words": words}) + "\n")
    return lines


if __name__ == "__main__":
    server.main()
