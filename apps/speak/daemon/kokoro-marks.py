# kokoro's server with one more route, /v1/audio/speech/marks: the sound and each word's start, which mlx-audio's own
# speech route drops. x-speak starts the server through this file with the tool's own python; no mlx-audio file is
# touched, so a new mlx-audio keeps it, and `speak:kokoro-backup --check` renders one line through it (FRM-290)
import asyncio
import base64
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import mlx.core as mx
import numpy as np
from fastapi import HTTPException, Request, Response
from pydantic import BaseModel

from mlx_audio import server

# the pipeline is called directly, so mlx-audio's own cache clear never runs: MLX's buffer cache defaults to almost all
# RAM and grew to 35 GB in a day, the Mac in swap (17 Dec, docs/research-log/2026-12-17-speak.md); 1 GB holds a render
mx.set_cache_limit(1 << 30)

# every load and render on one thread of its own: mlx binds its streams to the thread that made them, and the
# pipeline and its voices are shared, so one at a time
worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="kokoro-marks")


class MarksRequest(BaseModel):
    model: str
    input: str
    voice: str = "af_heart"
    speed: float = 1.0
    lang_code: str = "a"


# this text alone does not render
class Refused(Exception):
    pass


# one json line per segment: its sound as base64 s16le mono at the model's rate, and the words that begin in it, each
# with its start and end in seconds from the first segment's start
@server.app.post("/v1/audio/speech/marks")
async def speech_marks(payload: MarksRequest, request: Request):
    asked = time.monotonic()
    job = worker.submit(render, payload, asked)
    answer, left = asyncio.wrap_future(job), asyncio.create_task(leaves(request))
    await asyncio.wait({answer, left}, return_when=asyncio.FIRST_COMPLETED)
    left.cancel()
    # one that renders cannot be dropped, so it is waited out
    if not answer.done() and job.cancel():
        log(f"skipped: {len(payload.input)} letters, its asker left after {ms(time.monotonic() - asked)} ms in the queue")
        return Response(status_code=499)
    try:
        lines = await answer
    except Refused as refusal:
        raise HTTPException(status_code=400, detail=f"kokoro refused the text: {refusal}") from refusal
    except Exception as error:
        raise HTTPException(status_code=500, detail=f"kokoro did not render: {error}") from error
    return Response("".join(lines), media_type="application/x-ndjson")


# the body is read by now, so the next message is the asker's leaving
async def leaves(request: Request) -> None:
    while (await request.receive())["type"] != "http.disconnect":
        pass


def render(payload: MarksRequest, asked: float) -> list[str]:
    began = loaded = time.monotonic()
    lines, offset, segments = [], 0.0, []
    try:
        model = server.model_provider.load_model(payload.model)
        pipeline = model._get_pipeline(payload.lang_code)
        rate = model.sample_rate
        loaded = last = time.monotonic()
        for result in pipeline(payload.input, voice=payload.voice, speed=payload.speed):
            sound = np.array(result.output.audio).reshape(-1)
            segments.append(f"{ms(time.monotonic() - last)} ms {len(result.phonemes or '')} phonemes {len(sound) / rate:.1f} s")
            words = [
                {"text": token.text, "start": offset + token.start_ts, "end": offset + (token.end_ts if token.end_ts is not None else token.start_ts)}
                for token in result.tokens or []
                if token.start_ts is not None and any(c.isalnum() for c in token.text)
            ]
            pcm = (np.clip(sound, -1, 1) * 32767).astype("<i2").tobytes()
            offset += len(sound) / rate
            lines.append(json.dumps({"pcm": base64.b64encode(pcm).decode("ascii"), "rate": rate, "words": words}) + "\n")
            last = time.monotonic()
    except Exception as error:
        segments.append(f"failed after {ms(time.monotonic() - began)} ms")
        if speaks(payload):
            raise Refused(str(error)) from error
        raise
    finally:
        timed(len(payload.input), began - asked, loaded - began, segments)
        mx.clear_cache()
    return lines


# whether the same model and voice say one plain word: they do → the text was at fault, they do not → the server is
def speaks(payload: MarksRequest) -> bool:
    try:
        pipeline = server.model_provider.load_model(payload.model)._get_pipeline(payload.lang_code)
        return any(np.array(result.output.audio).size for result in pipeline("Ready.", voice=payload.voice, speed=payload.speed))
    except Exception:
        return False


# one line a render, numbers only, never a word of the text: how long it waited for the worker, loaded, and took per
# segment, to find where a slow first sound goes. on a copy of the server the same 200 pieces rendered with a p90 of
# 695 ms at one time and 180 ms at another, all of it the model's own render; three compiles beside it moved nothing,
# and neither did MLX's buffer cache (FRM-732)
def timed(letters: int, waited: float, loading: float, segments: list[str]) -> None:
    memory = f"cache {mx.get_cache_memory() >> 20} MB, active {mx.get_active_memory() >> 20} MB"
    log(f"render: {letters} letters, waited {ms(waited)} ms, load {ms(loading)} ms, {memory}, {'; '.join(segments) or 'no segment'}")


def log(line: str) -> None:
    stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:-3]
    print(f"{stamp} {line}", file=sys.stderr, flush=True)


def ms(seconds: float) -> int:
    return round(seconds * 1000)


if __name__ == "__main__":
    server.main()
