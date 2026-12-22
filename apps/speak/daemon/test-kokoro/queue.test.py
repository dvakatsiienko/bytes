# the marks route's queue, driven in this process: no server, no model, no sound. each row asks in order while the first
# render holds the worker, some askers leave, and the rest must be rendered once each, in order.
# usage: <mlx-audio's python> queue.test.py <kokoro-marks.py>
import asyncio
import json
import runpy
import sys
import threading
from types import ModuleType, SimpleNamespace

import numpy as np
from fastapi import FastAPI

rendered: list[str] = []
started, free, broken = threading.Event(), threading.Event(), threading.Event()


def pipeline(text, voice, speed):
    rendered.append(text)
    started.set()
    free.wait(5)
    if text == "refused" or broken.is_set():
        raise ValueError("planted")
    yield SimpleNamespace(output=SimpleNamespace(audio=np.zeros(240)), phonemes=text, tokens=[])


app = FastAPI()
model = SimpleNamespace(sample_rate=24000, _get_pipeline=lambda lang: pipeline)
core = ModuleType("mlx.core")
core.set_cache_limit = core.clear_cache = lambda *_: None
core.get_cache_memory = core.get_active_memory = lambda: 0
mlx, audio = ModuleType("mlx"), ModuleType("mlx_audio")
mlx.core = core
audio.server = SimpleNamespace(app=app, model_provider=SimpleNamespace(load_model=lambda name: model))
sys.modules.update({"mlx": mlx, "mlx.core": core, "mlx_audio": audio})
runpy.run_path(sys.argv[1], run_name="kokoro_marks")


class Asker:
    def __init__(self, text):
        self.left = asyncio.Event()
        self.status = None
        self.body = [{"type": "http.request", "body": json.dumps({"model": "m", "input": text}).encode(), "more_body": False}]
        scope = {
            "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": "POST", "scheme": "http",
            "path": "/v1/audio/speech/marks", "raw_path": b"/v1/audio/speech/marks", "query_string": b"",
            "headers": [(b"content-type", b"application/json")], "client": ("127.0.0.1", 1), "server": ("127.0.0.1", 2),
        }
        self.task = asyncio.create_task(app(scope, self.receive, self.send))

    async def receive(self):
        if self.body:
            return self.body.pop()
        await self.left.wait()
        return {"type": "http.disconnect"}

    async def send(self, message):
        self.status = message.get("status", self.status)


async def turns():
    for _ in range(30):
        await asyncio.sleep(0.001)


# `leaving` holds the places of the askers that go, in the order they go; `again` is asked once they went
async def run(texts, leaving, again=(), breaks=False):
    rendered.clear(), started.clear(), free.clear(), broken.clear()
    if breaks:
        broken.set()
    askers = [Asker(texts[0])]
    await asyncio.to_thread(started.wait, 5)
    for text in texts[1:]:
        askers.append(Asker(text))
        await turns()
    for place in leaving:
        askers[place].left.set()
        await turns()
    askers += [Asker(text) for text in again]
    await turns()
    free.set()
    await asyncio.wait_for(asyncio.gather(*(asker.task for asker in askers)), 5)
    answered = [str(asker.status) for place, asker in enumerate(askers) if place not in leaving]
    return " | ".join(rendered) + " → " + " ".join(answered)


ROWS = [
    ("nobody leaves", (["a", "b", "c"], []), "a | b | c → 200 200 200"),
    ("a queued one left", (["a", "b", "c"], [1]), "a | c → 200 200"),
    ("the one that renders is waited out", (["a", "b"], [0]), "a | b → 200"),
    ("short inside long, the short one left", (["a", "One two.", "One two. Three."], [1]), "a | One two. Three. → 200 200"),
    ("short inside long, the long one left", (["a", "One two.", "One two. Three."], [2]), "a | One two. → 200 200"),
    ("the same text twice, the first asker left", (["a", "b", "b"], [1]), "a | b → 200 200"),
    ("the same text twice, the second asker left", (["a", "b", "b"], [2]), "a | b → 200 200"),
    ("the text that renders, asked again and left", (["a", "a", "c"], [1]), "a | c → 200 200"),
    ("two left, first to last", (["a", "b", "c", "d"], [1, 2]), "a | d → 200 200"),
    ("two left, last to first", (["a", "b", "c", "d"], [2, 1]), "a | d → 200 200"),
    ("all left", (["a", "b", "c"], [0, 1, 2]), "a → "),
    ("left and asked again", (["a", "b", "c"], [1], ["b"]), "a | c | b → 200 200 200"),
    ("a refused text holds up nobody, one plain word tells it", (["refused", "b", "c"], [1]), "refused | Ready. | c → 400 200"),
    ("a broken model is no refused text", (["a", "b"], [], (), True), "a | Ready. | b | Ready. → 500 500"),
]


async def main():
    failed = 0
    for name, act, want in ROWS:
        got = await run(*act)
        if got != want:
            failed += 1
            print(f"❌ kokoro queue: {name}\n   got  {got}\n   want {want}")
    print(f"kokoro queue: {len(ROWS) - failed} of {len(ROWS)} pass")
    sys.exit(failed > 0)


asyncio.run(main())
