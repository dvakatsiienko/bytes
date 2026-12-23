#!/bin/sh
# measures how loud each voice is as heard, through the daemon's own audio graph, into memory: no sound, no daemon.
# a voice's lines are rendered once and kept: kokoro on a server of its own from a clone of the tool, a cloud voice
# on its free or paid balance, under 500 characters a voice.
# usage: script/loudness.sh <engine>/<voice> …      kokoro/af_heart, fish/<id>, system/uk (its best installed voice)
#        script/loudness.sh --pair <sound.pcm> <its push> <the old gain> <folder>   the old cut and the limiter, for an ear
set -eu
here=$(cd "$(dirname "$0")" && pwd)
. "$here/lib/daemon-installed.sh"
[ $# -gt 0 ] || refuse 'usage: script/loudness.sh <engine>/<voice> …'
lines="$HOME/.local/share/x-speak/loudness-lines"
port=7395
if [ "$1" = --pair ]; then
    [ $# = 5 ] && [ -f "$2" ] && [ -d "$5" ] || refuse 'usage: script/loudness.sh --pair <sound.pcm> <its push> <the old gain> <folder>'
    set -- --pair "$(cd "$(dirname "$2")" && pwd)/$(basename "$2")" "$3" "$4" "$(cd "$5" && pwd)"
fi
mkdir -p "$lines" "$here/../daemon/build"
cd "$here/../daemon"
swiftc -O -parse-as-library -swift-version 5 -suppress-warnings core/*.swift live-net.swift mac-render.swift speech-graph.swift loudness/*.swift -o build/loudness-voices

[ "$1" != --pair ] || exec build/loudness-voices "$@"
kokoro='' cloud='' mac=''
for voice in "$@"; do
    [ ! -f "$lines/$(echo "$voice" | tr / -)-9.pcm" ] || continue
    case $voice in
        kokoro/*) kokoro="$kokoro $voice" ;;
        system/*) mac="$mac $voice" ;;
        *) cloud="$cloud $voice" ;;
    esac
done
# shellcheck disable=SC2086 # one word a voice
[ -z "$mac" ] || build/loudness-voices --render "$lines" $port $mac
# shellcheck disable=SC2086
[ -z "$cloud" ] || "$HOME/frame/script/op-run.sh" "$PWD/build/loudness-voices" --render "$lines" $port $cloud
if [ -n "$kokoro" ]; then
    ! curl -sf -m 1 -o /dev/null "http://127.0.0.1:$port/docs" || refuse "another server answers on $port"
    # a short path: espeak keeps 160 letters of the one to its data
    root=$(mktemp -d /tmp/loudness.XXXXXX)
    cp -Rc "$HOME/.local/share/uv/tools/mlx-audio" "$root/tool"
    marks=$PWD/kokoro-marks.py
    (cd "$root" && HF_HUB_OFFLINE=1 PYTHONDONTWRITEBYTECODE=1 exec tool/bin/python "$marks" --host 127.0.0.1 --port $port) >"$root/server.log" 2>&1 &
    server=$!
    trap 'kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true; rm -rf "$root"' EXIT
    tries=0
    until curl -sf -m 1 -o /dev/null "http://127.0.0.1:$port/docs"; do
        tries=$((tries + 1))
        [ "$tries" -le 120 ] || refuse "kokoro's own server did not start: $(tail -3 "$root/server.log")"
        sleep 0.5
    done
    for voice in $kokoro; do
        # his reads come first
        while daemon_speaks; do sleep 1; done
        build/loudness-voices --render "$lines" $port "$voice"
    done
fi
build/loudness-voices "$lines" "$@"
