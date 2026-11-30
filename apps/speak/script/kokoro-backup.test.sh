#!/bin/sh
# kokoro's backup, candidate, switch and rollback in a scratch home: uv, the servers and the renders are stubs.
# usage: script/kokoro-backup.test.sh
#        script/kokoro-backup.test.sh --real  by hand, on a word: dima's own tool and model cloned to a scratch home, their server on :7395
here=$(cd "$(dirname "$0")" && pwd)
[ "${1:-}" = --real ] && exec "$here/lib/kokoro-real.sh"
. "$here/lib/daemon-scratch.sh"

mkdir -p "$root/wav" "$root/tmp"
TMPDIR="$root/tmp"
export TMPDIR
node -e '
const { writeFileSync } = require("node:fs");
const wav = (name, seconds, peak) => {
  const count = Math.round(seconds * 24000);
  const out = Buffer.alloc(44 + count * 2);
  out.write("RIFF", 0); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(24000, 24); out.writeUInt16LE(16, 34); out.write("data", 36); out.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i += 1) out.writeInt16LE(Math.round(Math.sin(i / 20) * peak * 32767), 44 + i * 2);
  writeFileSync(`${process.argv[1]}/${name}.wav`, out);
};
wav("good", 2, 0.3); wav("near", 2.2, 0.3); wav("silent", 2, 0.005); wav("half", 1, 0.3);
' "$root/wav"

rev1=a71e4d38
rev2=b82f5e49
blob() { # hub, rev, name, content
    sha=$(printf %s "$4" | shasum -a 256 | cut -d' ' -f1)
    store=blobs/$(printf %s "$sha" | cut -c1-2)
    mkdir -p "$1/blobs" "$1/snapshots/$2/voices" "$1/refs" "$1/../$store"
    printf %s "$4" >"$1/../$store/$sha"
    ln -sf "../../$store/$sha" "$1/blobs/$sha"
    up=..; case "$3" in */*) up=../.. ;; esac
    ln -sf "$up/../blobs/$sha" "$1/snapshots/$2/$3"
}
fill_hub() { # hub, rev, af_heart
    blob "$1" "$2" config.json '{}'
    blob "$1" "$2" kokoro-v1_0.safetensors model
    blob "$1" "$2" voices/af_heart.safetensors "$3"
    blob "$1" "$2" voices/af_bella.safetensors bella
    printf %s "$2" >"$1/refs/main"
}
# a python that serves: it says which tool it belongs to, and with what it was started
fill_tool() { # folder, version, where its commands go
    mkdir -p "$1/bin" "$3"
    ln -sf "$1/bin/mlx_audio.server" "$3/mlx_audio.server"
    printf 'misaki==0.9\nmlx-audio==%s\n' "$2" >"$1/packages"
    touch "$1/bin/mlx_audio.server"
    ln -sf python "$1/bin/python3"
    stub_file "$1/bin/python" '[ -f "$state/dies" ] && exit 1
echo "offline=$HF_HUB_OFFLINE hub=$HF_HUB_CACHE rev=$(cat "$HF_HUB_CACHE"/*/refs/main) $0 $*" >>"$state/starts"
trap "rm -f \"$state/up\"; exit 0" TERM
echo "$0" >"$state/up"
left=2000; while [ "$left" -gt 0 ]; do left=$((left - 1)); /bin/sleep 0.01; done'
    stub_file "$1/bin/hf" '[ -f "$state/ended-in-download" ] && { kill -TERM "$PPID"; exit 143; }
[ -f "$state/no-model" ] && exit 1; . "$state/hub.sh"; fill_hub "$HF_HUB_CACHE/models--mlx-community--Kokoro-82M-bf16" b82f5e49 heart-2'
    cat >"$1/uv-receipt.toml" <<TOML
[tool]
requirements = [
    { name = "mlx-audio", extras = ["server"] },
    { name = "misaki", extras = ["en"] },
    { name = "en-core-web-sm", url = "https://x.test/sm.whl" },
]
constraints = [
    { name = "addict", specifier = "==2.4.0" },
    { name = "spacy", url = "https://x.test/spacy.whl" },
]
entrypoints = [
    { name = "mlx_audio.server", install-path = "$3/mlx_audio.server", from = "mlx-audio" },
]
TOML
}
app() {
    setup
    hub="$HOME/.cache/huggingface/hub/models--mlx-community--Kokoro-82M-bf16"
    tool="$HOME/.local/share/uv/tools/mlx-audio"
    data="$HOME/.local/share/x-speak"
    echo 0.6.8 >"$state/newest"
    fill_hub "$hub" "$rev1" heart
    fill_tool "$tool" 0.6.6 "$HOME/.local/bin"
    tool_before=$(sum_of "$tool")
    stub date 'n=$(($(cat "$state/date" 2>/dev/null || echo 0) + 1)); echo "$n" >"$state/date"; echo "2026-11-25T00000$n"'
    stub afplay 'echo "${1##*/}" >>"$state/played"'
    stub curl 'for word in "$@"; do case "$last" in -o) out=$word ;; -d) body=$word ;; esac; last=$word; done
case "$*" in
*/docs*) [ -f "$state/up" ] || [ -f "$state/taken" ] ;;
*/speech/marks*) [ -f "$state/no-marks" ] && printf "{\"words\": []}\n" >"$out" || printf "{\"words\": [{\"text\": \"Kokoro\", \"start\": 0.1}]}\n" >"$out" ;;
*)
    voice=${body##*\"voice\":\"}; voice=${voice%%\"*}
    side=before; case "$(cat "$state/up")" in */kokoro-candidate/*) side=after ;; esac
    [ ! -f "$state/no-$voice" ] || exit 22
    cp "$wav/$(cat "$state/$side-$voice" 2>/dev/null || echo good).wav" "$out"
    [ -f "$state/reads-$side-$voice" ] && printf "{\"speaking\":true}" >"$state/status"
    : ;;
esac'
    stub uv 'case "$1 $2" in
"pip freeze") for tool in "$@"; do :; done; cat "${tool%/bin/python}/packages" ;;
"tool install")
    echo "$*" >>"$state/installs"
    dir=${UV_TOOL_DIR:-$HOME/.local/share/uv/tools}/mlx-audio; pin=
    for word in "$@"; do [ "$last" = --constraints ] && pin=$word; [ "$last" = --with-requirements ] && cat "$word" >>"$state/installs"; last=$word; done
    # as uv does: what the receipt there names goes first
    sed -n "s/.*install-path = \"\([^\"]*\)\".*/\1/p" "$dir/uv-receipt.toml" 2>/dev/null | while read -r command; do rm -f "$command"; done
    rm -rf "$dir"
    [ -z "$pin" ] || [ ! -f "$state/reads-in-install" ] || printf "{\"speaking\":true}" >"$state/status"
    [ -z "$pin" ] || [ ! -f "$state/ended-in-install" ] || { kill "-$(cat "$state/ended-in-install")" "$PPID"; exit 143; }
    [ -z "$pin" ] || [ ! -f "$state/install-fails" ] || exit 2
    [ -z "$pin" ] || [ ! -f "$state/puts-command-elsewhere" ] || UV_TOOL_BIN_DIR="${state%/state}/elsewhere"
    . "$state/hub.sh"; fill_tool "$dir" "$(cat "$state/newest")" "${UV_TOOL_BIN_DIR:-$HOME/.local/bin}"
    [ -z "$pin" ] || cp "$pin" "$dir/packages"
    [ -z "$pin" ] || [ ! -f "$state/drifts" ] || echo drifted==1 >>"$dir/packages" ;;
esac'
    # the stubs make tools and hubs with the same words as this test
    sed -n '/^stub_file()/p' "$here/lib/daemon-scratch.sh" >"$state/hub.sh"
    sed -n '/^blob() {/,/^}/p; /^fill_hub() {/,/^}/p; /^fill_tool() {/,/^}/p' "$here/kokoro-backup.test.sh" >>"$state/hub.sh"
    wav="$root/wav"
    export wav
}
# a home with a candidate that passed and was played, made once
checked() {
    app
    if [ ! -d "$root/checked" ]; then
        run --candidate
        mkdir "$root/checked"
        cp -Rc "$HOME" "$root/checked/home" && cp -Rc "$state" "$root/checked/state"
    else
        rm -rf "$HOME" "$state"
        cp -Rc "$root/checked/home" "$HOME" && cp -Rc "$root/checked/state" "$state"
        tool_before=$(sum_of "$tool")
    fi
}
run() { out=$("$root/app/script/kokoro-backup.sh" "$@" 2>&1); code=$?; }
sum_of() { (cd "$1" && find . -type f -exec shasum {} + | sort | shasum); }
only() { ls -1 "$data/$1" 2>/dev/null | tr '\n' ' '; }
played() { cat "$state/played" 2>/dev/null || printf none; }
switched() { grep -c -- --constraints "$state/installs" 2>/dev/null || true; }
live() { sed -n 's/^mlx-audio==//p' "$tool/packages"; }
command_is() { readlink "$HOME/.local/bin/mlx_audio.server" | sed "s|^$tool/|live |"; }
same_tool() { [ "$(sum_of "$tool")" = "$tool_before" ] && echo same || echo moved; }

app; run --backup
kept="$data/kokoro-backup/2026-11-25T000001"
is 'a backup is made' "0 $(basename "$kept") " "$code $(only kokoro-backup)"
is 'it holds no link' '' "$(find "$kept" -type l)"
is 'each file hashes to its blob' "$(ls "$hub/blobs" | sort | tr '\n' ' ')" "$(find "$kept/snapshot" -type f -exec shasum -a 256 {} + | cut -d' ' -f1 | sort | tr '\n' ' ')"
is 'the model it names, the receipt, the packages beside them' "$rev1 same misaki==0.9 mlx-audio==0.6.6 " \
    "$(cat "$kept/refs-main") $(cmp -s "$kept/uv-receipt.toml" "$tool/uv-receipt.toml" && echo same) $(tr '\n' ' ' <"$kept/freeze.txt")"
is 'the five favourites, rendered' 'af_alloy.wav af_bella.wav af_heart.wav af_jessica.wav af_nova.wav ' "$(ls "$kept/renders" | tr '\n' ' ')"
is 'the saved model, offline, on a port of its own' "offline=1 hub=$HOME/.cache/huggingface/hub rev=$rev1 $tool/bin/python $(cd "$root/app/daemon" && pwd)/kokoro-marks.py --host 127.0.0.1 --port 7395" "$(cat "$state/starts")"
is 'its server is gone' no "$([ -f "$state/up" ] && echo yes || echo no)"
is 'the tool is cloned beside it, its links kept' "same $(readlink "$tool/bin/python3")" "$([ "$(sum_of "$data/kokoro-tool/2026-11-25T000001")" = "$tool_before" ] && echo same) $(readlink "$data/kokoro-tool/2026-11-25T000001/bin/python3")"
mkdir "$data/kokoro-backup/0 notes" "$data/kokoro-backup/zz"
run --backup
is 'the live tool did not move: its backup stays the one' '0 1' "$code $(only kokoro-backup | grep -o 2026 | wc -l | tr -d ' ')"
for n in 2 3; do echo "other==$n" >>"$tool/packages"; run --backup; done
is 'a third backup: the newest two stay, and what is not a backup' '0 notes 2026-11-25T000002 2026-11-25T000003 zz ' "$(only kokoro-backup)"
is 'and their tools' '2026-11-25T000002 2026-11-25T000003 ' "$(only kokoro-tool)"
rm -rf "$data/kokoro-tool/2026-11-25T000003"; run --backup
is 'a backup whose tool is gone is none: another is made, and the older whole one stays' '2026-11-25T000002 2026-11-25T000004 ' "$(only kokoro-tool)"
app; run --backup; fill_hub "$hub" "$rev2" heart-2; run --backup; rm -rf "$data/kokoro-tool"; echo other==1 >>"$tool/packages"; run --backup
is 'clones that are gone take no voices along: the newest two stay' '2026-11-25T000002 2026-11-25T000003 ' "$(only kokoro-backup)"
app; stub rmdir 'kill -TERM "$PPID"; exec /bin/rmdir "$@"'; run --backup
is 'a signal on the way out ends nothing half done' '0 no' "$code $([ -d "$data/kokoro-backup.lock" ] && echo yes || echo no)"
rm "$root/bin/rmdir"
app; run --backup; fill_hub "$hub" "$rev2" heart-2; run --backup
is 'a model that moved is another backup' '2026-11-25T000001 2026-11-25T000002 ' "$(only kokoro-backup)"
app; : >"$hub/refs/main"; run --backup
is 'a model with no name: no backup' '1 ' "$code $(only kokoro-backup)"
app; stub cp '/bin/cp "$@" || exit; case "$*" in -RLc*) for last; do :; done; echo spoiled >"$last/config.json" ;; esac'; run --backup
is 'a copy that came out another: no backup' '1 ' "$code $(only kokoro-backup)"
rm "$root/bin/cp"
app; mkdir -p "$data/kokoro-backup.lock"; run --backup
is 'another run under way: refused, its lock stays' '1  lock' "$code $(only kokoro-backup) $([ -d "$data/kokoro-backup.lock" ] && echo lock)"
app; touch "$state/reads-before-af_heart"; stub sleep 'printf "{\"speaking\":false}" >"$state/status"'; run --backup
is 'a read that starts between two voices is waited out' '0 {"speaking":false}' "$code $(cat "$state/status")"
is 'a run leaves no lock' no "$([ -d "$data/kokoro-backup.lock" ] && echo yes || echo no)"
app; touch "$state/no-af_nova"; run --backup
is 'a voice that does not render: no backup' '1 ' "$code $(only kokoro-backup)"
says 'and it names the voice' 'af_nova was not rendered'
is 'a failed backup leaves no server' no "$([ -f "$state/up" ] && echo yes || echo no)"
app; touch "$state/taken"; run --backup
is 'a port that is taken: no render from a stranger' '1 ' "$code $(only kokoro-backup)"
app; touch "$state/dies"; run --backup
is 'a server that dies at start: refused' '1 ' "$code $(only kokoro-backup)"
app; printf '{"speaking":true}' >"$state/status"; run --backup
is 'reading aloud: no server is started' '1 no' "$code $([ -f "$state/starts" ] && echo yes || echo no)"

app; touch "$state/no-marks"; run --backup
is 'a backup keeps a tool whatever its marks route serves' '0 0' "$code $(echo "$out" | grep -c 'marks route gave no word')"
app; touch "$state/no-marks"; run --candidate --silent
is 'a candidate whose marks route gives no word: refused, no pass' '1 1 no' "$code $(echo "$out" | grep -c 'marks route gave no word') $([ -f "$data/kokoro-candidate/passed" ] && echo yes || echo no)"
app; echo near >"$state/after-af_bella"; run --candidate
is 'five good renders pass' '0 5' "$code $(echo "$out" | grep -c ': good')"
is 'the live tool and its command are untouched' 'same live bin/mlx_audio.server' "$(same_tool) $(command_is)"
is 'a candidate asks for what the live receipt does, and never its pins' "mlx-audio[server] misaki[en] en-core-web-sm @ https://x.test/sm.whl " \
    "$(sed -nE 's/^tool install .* ([^ ]+)$/\1/; p' "$state/installs" | tr '\n' ' ')"
is 'the candidate serves from its own folder' 1 "$(grep -cF " $data/kokoro-candidate/tools/mlx-audio/bin/python $(cd "$root/app/daemon" && pwd)/kokoro-marks.py --host" "$state/starts")"
is 'the pairs, by engine and model' 'af_heart after 0.6.8 a71e4d38.wav,af_heart before 0.6.6 a71e4d38.wav' "$(ls "$data/kokoro-pairs/0.6.6 a71e4d38 to 0.6.8 a71e4d38" | grep heart | paste -sd, -)"
is 'af_heart is played once' af_heart.wav "$(played)"
run --check --silent
is 'a silent check plays nothing more' '0 af_heart.wav' "$code $(played)"
echo other >"$data/kokoro-backup/2026-11-25T000001/snapshot/voices/af_heart.safetensors"; run --check --silent
is 'with no model move, no voice is compared' '0 0' "$code $(echo "$out" | grep -c changed)"
checked; run --check --silent; run --switch
is 'a check nobody could hear takes the hearing back' '1 0.6.6' "$code $(live)"
echo silent >"$state/after-af_nova"; run --check --silent; run --switch --unheard
is 'a failed check takes the passed one back' '1 0.6.6' "$code $(live)"
checked; echo newer==1 >>"$tool/packages"; run --backup; run --switch
is 'a check against an older backup: no switch' '1 0' "$code $(switched)"
for fault in silent half; do
    app; echo "$fault" >"$state/after-af_nova"; run --candidate
    is "a $fault render is named, the good ones too" '1 af_nova: failed 4' "$code $(echo "$out" | grep -o 'af_nova: failed') $(echo "$out" | grep -c ': good')"
    is "a $fault render: nothing is played" none "$(played)"
    run --switch --unheard
    is "a $fault render: no switch" '1 0 0.6.6' "$code $(switched) $(live)"
done
app; touch "$state/reads-after-af_alloy"; run --candidate
is 'a read that starts before af_heart is played: nothing plays' '0 none' "$code $(played)"
says 'and the check says why' 'af_heart was not played: x-speak is reading aloud'
run --check
is 'reading aloud: no check' '1 none' "$code $(played)"
says 'and it says why' 'x-speak is reading aloud now'
app; run --candidate --model
is 'a moved model passes' 0 "$code"
says 'and its changed voice is the move' 'af_heart.safetensors: changed, expected by the move'
is 'a voice that did not change is not named' 0 "$(echo "$out" | grep -c bella.safetensors)"
is 'the live model stays' "$rev1" "$(cat "$hub/refs/main")"
app; run --candidate --silent --model
is 'no sound and a moved model, in either order' "0 none yes" "$code $(played) $([ -d "$data/kokoro-candidate/hub" ] && echo yes)"
rm "$data/kokoro-candidate/hub"/*/snapshots/*/voices/af_heart.safetensors; run --check --silent
is 'a voice the new model lost fails the check' '1 af_heart.safetensors: failed' "$code $(echo "$out" | grep -o 'af_heart.safetensors: failed')"
app; touch "$state/no-model"; run --candidate --model --silent; run --check --silent
is 'a model that did not come: no candidate' '1 no' "$code $([ -d "$data/kokoro-candidate" ] && echo yes || echo no)"
app; touch "$state/ended-in-download"; run --candidate --model --silent; run --check --silent
is 'a download that was ended: no candidate with the live model' '1 0' "$code $(echo "$out" | grep -c passed)"
app; sed 's/extras = \["server"\]/extras = ["server", "tts"]/' "$tool/uv-receipt.toml" >"$state/receipt"; cp "$state/receipt" "$tool/uv-receipt.toml"; run --candidate --silent
is 'two extras are asked for' '0 mlx-audio[server, tts]' "$code $(sed -nE 's/^tool install .* (mlx-audio.*)$/\1/p' "$state/installs")"
app; sed 's/{ name = "misaki", extras/{ name = "misaki", specifier = "==1", extras/' "$tool/uv-receipt.toml" >"$state/receipt"; cp "$state/receipt" "$tool/uv-receipt.toml"; run --candidate --silent
is 'a requirement in another shape is never dropped: refused' '1 no' "$code $([ -f "$state/installs" ] && echo yes || echo no)"
app; run --check
is 'no candidate: nothing to check' 1 "$code"

app; run --candidate --silent; run --switch
is 'a candidate nobody could hear: no switch' '1 0.6.6' "$code $(live)"
mkdir "$root/elsewhere"
UV_TOOL_DIR="$root/elsewhere"; UV_TOOL_BIN_DIR="$root/elsewhere"; export UV_TOOL_DIR UV_TOOL_BIN_DIR
run --switch --unheard
unset UV_TOOL_DIR UV_TOOL_BIN_DIR
is 'and one on a word, where the live tool is, whatever the shell says of uv' '0 0.6.8 live bin/mlx_audio.server 0' "$code $(live) $(command_is) $(ls "$root/elsewhere" | wc -l | tr -d ' ')"
checked; touch "$state/puts-command-elsewhere"; run --switch
is 'an install that leaves no command is put back' '1 same live bin/mlx_audio.server' "$code $(same_tool) $(command_is)"
rm -rf "$root/elsewhere"
checked; echo "$rev2" >"$hub/refs/main"; run --switch
is 'a live model that moved since its backup: no switch' '1 0' "$code $(switched)"
checked; rm -rf "$data/kokoro-tool/2026-11-25T000001"; run --switch
is 'no clone to go back to: no switch' '1 0' "$code $(switched)"
run --rollback 2026-11-25T000001
is 'and no rollback' '1 same' "$code $(same_tool)"
for signal in HUP INT TERM; do
    checked; touch "$state/install-fails"
    stub cp 'case "$*" in *kokoro-tool*) kill -'$signal' "$PPID" ;; esac; exec /bin/cp "$@"'; run --switch
    is "a $signal while it puts back: all of it is back" 'same live bin/mlx_audio.server' "$(same_tool) $(command_is)"
    rm "$root/bin/cp"
    checked; run --switch
    stub cp 'case "$*" in *kokoro-tool*) kill -'$signal' "$PPID" ;; esac; exec /bin/cp "$@"'; run --rollback 2026-11-25T000001
    is "a $signal in a rollback: all of it is back" 'same live bin/mlx_audio.server' "$(same_tool) $(command_is)"
    rm "$root/bin/cp"
done
checked; touch "$state/install-fails"
stub cp 'case "$*" in *kokoro-tool*) exit 1 ;; esac; exec /bin/cp "$@"'; run --switch
is 'a put back with no room: an error, and no lock left' '1 no' "$code $([ -d "$data/kokoro-backup.lock" ] && echo yes || echo no)"
says 'and it says the way' 'not put back — --rollback 2026-11-25T000001'
rm "$root/bin/cp"; run --rollback 2026-11-25T000001
is 'which is whole' '0 same' "$code $(same_tool)"
checked; run --switch; tool_after=$(sum_of "$tool")
stub mv 'case "$*" in */kokoro-backup.*/tool\ *) exit 1 ;; esac; exec /bin/mv "$@"'; run --rollback 2026-11-25T000001
is 'a put back that stops half way keeps the tool that was there' "1 $tool_after" "$code $(sum_of "$(echo "$TMPDIR"/kokoro-backup.*/old-tool)")"
rm "$root/bin/mv"; rm -rf "$TMPDIR"/kokoro-backup.*; run --rollback 2026-11-25T000001
is 'and the next one is whole' '0 same' "$code $(same_tool)"
checked; run --switch; tool_after=$(sum_of "$tool")
stub cp 'case "$*" in *kokoro-backup/*/snapshot*) exit 1 ;; esac; exec /bin/cp "$@"'; run --rollback 2026-11-25T000001
is 'a rollback with no room moves nothing' '1 moved same' "$code $(same_tool) $([ "$(sum_of "$tool")" = "$tool_after" ] && echo same)"
rm "$root/bin/cp"
checked; run --switch
is 'its command is the live one' 'live bin/mlx_audio.server' "$(command_is)"
run --candidate --silent; run --candidate --silent
is 'the way back outlives the candidates after it' yes "$([ -d "$data/kokoro-backup/2026-11-25T000001" ] && echo yes)"
checked; run --switch
is 'a checked candidate becomes the live tool' '0 0.6.8' "$code $(live)"
is 'the switch installs what was heard' "misaki==0.9 mlx-audio==0.6.8 " "$(tr '\n' ' ' <"$tool/packages")"
run --rollback 2026-11-25T000001
is 'a rollback puts the whole tool back' '0 same' "$code $(same_tool)"
rm "$HOME/.local/bin/mlx_audio.server"; run --rollback 2026-11-25T000001
is 'and its commands' 'live bin/mlx_audio.server' "$(command_is)"
checked; mkdir "$root/elsewhere"; touch "$root/elsewhere/mlx_audio.server"
sed "s|install-path = \"[^\"]*\"|install-path = \"$root/elsewhere/mlx_audio.server\"|" "$tool/uv-receipt.toml" >"$state/receipt"; cp "$state/receipt" "$tool/uv-receipt.toml"; run --switch
is 'a receipt that names commands elsewhere, as a copied tool has: no install' '1 0 there' "$code $(switched) $([ -f "$root/elsewhere/mlx_audio.server" ] && echo there)"
says 'and it says which tool' 'names commands outside'
rm -rf "$root/elsewhere"
for end in install-fails 'ended-in-install HUP' 'ended-in-install INT' 'ended-in-install TERM'; do
    checked; touch "$state/reads-in-install"; echo "${end#* }" >"$state/${end% *}"; run --switch
    is "$end, with a read begun meanwhile: all of it is put back" 'same live bin/mlx_audio.server' "$(same_tool) $(command_is)"
    is "$end: is an error" yes "$([ "$code" -ne 0 ] && echo yes)"
done
checked; echo other==1 >>"$data/kokoro-candidate/tools/mlx-audio/packages"; run --check --silent; echo mlx==9 >>"$data/kokoro-candidate/freeze.txt"; run --switch --unheard
is 'a candidate that is not the checked one: no switch' '1 0.6.6' "$code $(live)"
checked; echo newer==1 >>"$tool/packages"; run --switch
is 'a live tool that moved since its backup: no switch' '1 0' "$code $(switched)"
checked; touch "$state/drifts"; run --switch
is 'an install that is not the checked one is put back' '1 same' "$code $(same_tool)"
checked; printf '{"speaking":true}' >"$state/status"; run --switch
is 'reading aloud: no switch' '1 0.6.6' "$code $(live)"
run --rollback 2026-11-25T000001
is 'reading aloud: no rollback' 1 "$code"
app; run --candidate --model; mkdir -p "$hub/snapshots/$rev2/voices"; echo junk >"$hub/snapshots/$rev2/voices/af_heart.safetensors"; run --switch
is 'a moved model is the live one after a switch' "0 $rev2 heart-2" "$code $(cat "$hub/refs/main") $(cat "$hub/snapshots/$rev2/voices/af_heart.safetensors")"
rm -rf "$hub/snapshots/$rev1"; run --rollback 2026-11-25T000001
is 'a rollback brings the old model back, whole' "0 $rev1 heart same" "$code $(cat "$hub/refs/main") $(cat "$hub/snapshots/$rev1/voices/af_heart.safetensors") $(same_tool)"
rm -rf "$tool"; run --rollback 2026-11-25T000001
is 'a tool that is gone comes back' '0 same' "$code $(same_tool)"
: >"$data/kokoro-backup/2026-11-25T000001/refs-main"; run --rollback 2026-11-25T000001
is 'a backup that names no model: refused' 1 "$code"
app; run --backup; run --rollback 2026-11-24T000000
is 'an unknown date: refused' '1 same' "$code $(same_tool)"
says 'and it names the ones there are' '2026-11-25T000001'
run --rollback
is 'no date: refused' '1 same' "$code $(same_tool)"
for path in ../kokoro-backup 2026-11-25T000001/../2026-11-25T000001; do
    run --rollback "$path"
    is "$path is no date" '1 same' "$code $(same_tool)"
done
checked; run --drop
is 'a dropped candidate leaves the live tool and the backup' '0 no same 2026-11-25T000001 ' "$code $([ -d "$data/kokoro-candidate" ] && echo yes || echo no) $(same_tool) $(only kokoro-backup)"
for word in '' --restart; do
    app; run $word
    is "«${word}» is no verb" 1 "$code"
    says "«${word}»: says how" usage
done
is 'no run leaves its scratch behind' '' "$(ls "$TMPDIR")"
passed kokoro
