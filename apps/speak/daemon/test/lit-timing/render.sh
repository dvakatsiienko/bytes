#!/bin/zsh
# renders the 20 sentences through kokoro's marks route on a scratch server (7395) from a clone of the tool, never the
# live one, only while x-speak is silent, no sound played; stops the server it started. two voices in turn.
# usage: render.sh <a clone of ~/.local/share/uv/tools/mlx-audio> <out dir>; then measure.py <out dir> --swift
set -eu
here=${0:A:h}
tool=${1:?a clone of the mlx-audio tool}
out=${2:?an out dir}
speak=$here/../../..
. $speak/script/lib/daemon-installed.sh
url=http://127.0.0.1:7395
mkdir -p $out
if daemon_speaks; then echo 'x-speak is reading: not started'; exit 3; fi
if curl -sf -m 1 -o /dev/null $url/docs; then echo "another server answers at $url"; exit 3; fi
(cd $out && HF_HUB_OFFLINE=1 PYTHONDONTWRITEBYTECODE=1 exec $tool/bin/python $speak/daemon/kokoro-marks.py --host 127.0.0.1 --port 7395) >$out/server.log 2>&1 &
server=$!
trap 'kill $server 2>/dev/null; wait $server 2>/dev/null' EXIT
for i in {1..240}; do
    curl -sf -m 1 -o /dev/null $url/docs && break
    kill -0 $server 2>/dev/null || { echo 'server died'; tail -5 $out/server.log; exit 1; }
    sleep 0.5
done
n=0
while IFS= read -r line; do
    while daemon_speaks; do sleep 1; done
    voice=af_heart; [ $((n % 2)) -eq 0 ] || voice=af_bella
    body=$(jq -cn --arg t "$line" --arg v "$voice" '{input: $t, model: "mlx-community/Kokoro-82M-bf16", voice: $v}')
    curl -sf -m 90 -o $out/$(printf %02d $n).ndjson $url/v1/audio/speech/marks -H 'content-type: application/json' -d "$body" || { echo "line $n failed"; tail -5 $out/server.log; exit 1; }
    n=$((n + 1))
done <$here/sentences.txt
echo "rendered $n lines into $out"
