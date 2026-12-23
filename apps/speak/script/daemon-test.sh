#!/bin/sh
# typechecks the whole daemon, then compiles the whole core with its tests and runs them: the normalizer against
# golden.json, the argv parser, the settings file, the read path, the seams. those run always; the pill's, the
# keychain's, kokoro's queue and the scripts' own on stubs join when a file they name changed. mac only (swiftc).
# usage: script/daemon-test.sh                  every part, before a merge and a build
#        script/daemon-test.sh <changed path…>  a path from the repo's root; one no part names runs every part,
#                                               but a swift file straight in daemon/ the core's
#        script/daemon-test.sh --staged         the paths of the commit being made, nothing when none is of the daemon
#        script/daemon-test.sh --names …        the parts it would run, one a line, and runs none
set -eu
names=
if [ "${1:-}" = --names ]; then names=1; shift; fi
# asked for where the commit's hook stands: git may name the commit's index from there
if [ "${1:-}" = --staged ]; then
    changed=$(git diff --cached --name-only --no-renames -- ':/apps/speak/contract' ':/apps/speak/daemon' ':/apps/speak/script')
    [ -n "$changed" ] || exit 0
else
    changed=$(for path in "$@"; do printf '%s\n' "$path"; done)
fi
cd "$(dirname "$0")/../daemon"
mkdir -p build

# the parts beside the core's. each line is both what runs and what it covers: a file it names, or a pattern of its own
parts() {
    # the control row holds still while the line opens and folds: an offscreen pill, drawn frame by frame
    built row-held 'core/*.swift panel.swift test-panel/row-held.swift'
    # the idle pill's controls: no ✕, its width and the wave's room, the pinned pin calm
    built pill-controls 'core/*.swift panel.swift test-panel/pill-controls.swift'
    # unpinning: an idle pill goes, one over a read stays
    built unpin-leaves 'core/*.swift panel.swift test-panel/unpin-leaves.swift'
    # the set-key writer on a throwaway keychain made in the test's own folder
    built key-writes '-suppress-warnings core/*.swift keychain.swift test-keychain/key-writes.swift'
    # a loud voice stays clean: the limiter's peak and its harmonics, into memory
    built limiter 'core/*.swift speech-graph.swift test-audio/limiter.swift'
    # the queue of kokoro's server, on the tool's own python with its model stubbed: no server, no render
    python kokoro-queue test-kokoro/queue.test.py kokoro-marks.py
    shell daemon-core
    shell daemon-swap
    shell daemon-try
    shell kokoro-backup
}
core() { built daemon-test 'core/*.swift test/*.swift' golden.json config.json ../contract; }

built() { # name, its sources, what its run is handed
    name=$1 sources=$2
    shift 2
    [ "$step" = run ] || { covers "$sources $*"; return; }
    picked || return 0
    # shellcheck disable=SC2086
    swiftc -parse-as-library -swift-version 5 $sources -o "build/$name" || failed
    "./build/$name" "$@" || failed
}
python() { # name, its script, what that is handed
    name=$1
    shift
    [ "$step" = run ] || { covers "$*"; return; }
    picked || return 0
    PYTHONDONTWRITEBYTECODE=1 "$HOME/.local/share/uv/tools/mlx-audio/bin/python" "$@" 2>"build/$name.log" || failed
}
shell() { # name
    name=$1
    [ "$step" != own ] || { covers "../script/$name.test.sh"; return; }
    if [ "$step" != run ]; then
        [ -r "../script/$name.test.sh" ] || is_unread=1
        covers "$(scripts_of "$name.test.sh")"
        return
    fi
    picked || return 0
    "../script/$name.test.sh" || failed
}
failed() { echo "daemon-test: $name failed" >&2; exit 1; }
picked() {
    case "$picks" in all | *" $name "*) ;; *) return 1 ;; esac
    [ -z "$names" ] || { echo "$name"; return 1; }
}
covers() {
    set -f
    for own in $1; do
        # a `*` here crosses a `/`, the shell's own never: a match stands in the same folder
        # shellcheck disable=SC2254
        case $path in
            $own) [ "${path%/*}" = "${own%/*}" ] || continue ;;
            "$own"/*) ;;
            *) continue ;;
        esac
        picks="$picks $name " is_named=1
    done
    set +f
}
# a shell test, each script its lines name, and each those name in turn, one named in a message too: a part
# too many runs, never one too few. never this script, which names them all
scripts_of() {
    seen='' next=$1
    while [ -n "$next" ]; do
        now=$next next=
        for file in $now; do
            for at in "../script/$file" "../script/lib/$file"; do
                [ -f "$at" ] || continue
                case " $seen " in *" $at "*) continue ;; esac
                seen="$seen $at"
                next="$next $(grep -vE '^ *#' "$at" | grep -oE '[a-z][a-z-]*(\.test)?\.sh' | grep -vE '\.test\.sh$|^daemon-test\.sh$' | sort -u | tr '\n' ' ')"
            done
        done
        next=${next## }
        next=${next%% }
    done
    echo "$seen"
}

# a commit on the core runs the core's tests; the parts that only link it run before the merge
picks=
is_unread=
step=pick
while IFS= read -r path; do
    [ -n "$path" ] || continue
    case $path in
        apps/speak/daemon/*) path=${path#apps/speak/daemon/} ;;
        apps/speak/*) path=../${path#apps/speak/} ;;
        *) path=../../../$path ;;
    esac
    is_named=
    case $path in
        core/*/*) ;;
        core/*.swift) is_named=1 ;;
        */*) core; parts ;;
        # the mac's own files: no part compiles most of them, the greps and the typecheck below always read them
        *.swift) is_named=1; parts ;;
        *) core; parts ;;
    esac
    [ -n "$is_named" ] || { picks=all; break; }
    picks=${picks:- daemon-test }
done <<EOF
$changed
EOF
# nothing named, or nothing read: every part, never none
[ -n "$picks" ] && [ -z "$is_unread" ] || picks=all
[ "$picks" = all ] || picks="$picks daemon-test "
step=run
if [ -n "$names" ]; then core; parts; exit; fi
# shellcheck disable=SC2086
[ "$picks" = all ] || echo "daemon-test: this change's own parts, the whole run comes before the merge: $(printf '%s\n' $picks | sort -u | tr '\n' ' ')"

# a test no part names never runs, and the run would end green without it
# shellcheck disable=SC2044
for path in $(find test-*/ ../script/*.test.sh -type f ! -name '.*' ! -name '*.pyc'); do
    (is_named='' step=own; parts; [ -n "$is_named" ]) || { echo "daemon-test: no part runs $path" >&2; exit 1; }
done
# the core decides without the mac, so its tests can build all of it: Foundation is the one module it may import
for module in $(swiftc -frontend -emit-imported-modules core/*.swift -module-name core -o -); do
    [ "$module" = Foundation ] || { echo "daemon-test: daemon/core imports $module" >&2; exit 1; }
done
# each part is handed what it needs: no module-level value, a `static var` included, but a private constant of the core's
# and what a protocol of the core's asks for
globals=$(grep -nE '^(@[A-Za-z_]+(\([^)]*\))? +|[a-z]+(\([a-z]+\))? +|import [A-Za-z.]+; *)*(let|var) |(^|[ {;])static (weak )?var ' ./*.swift core/*.swift | grep -vE '^core/[^:]*:[0-9]+:(private let | +static var [A-Za-z]+: [A-Za-z]+ \{ get \}$)' || true)
[ -z "$globals" ] || { printf 'daemon-test: a module-level value\n%s\n' "$globals" >&2; exit 1; }
place='NS[A-Za-z]*Director|(home|temporary|applicationSupport|library|documents?|desktop|downloads|caches|user|shared|trash|movies|music|pictures)Directory|currentDirectoryPath|"(/[^"]|~/|file:)'
places=$(grep -nE "$place" ./*.swift core/*.swift | grep -v '^core/paths\.swift:' | sed 's#"/bin/sh"##g' | grep -E "$place" || true)
[ -z "$places" ] || { printf 'daemon-test: a place named outside core/paths.swift\n%s\n' "$places" >&2; exit 1; }
# a pill state is the panel alone, with nothing that sounds, answers or records; a kept sound is in memory alone
for rule in 'pill-run.swift (^|[^A-Za-z])(App|Player|MacAudio|Speaker|Voices|Keys|Control|Hotkeys|KokoroServer|ReadRecords)(\.init)?\(' \
    'core/sound-cache.swift FileManager|FileHandle|UserDefaults|OutputStream|write\(|open\(|URL'; do
    [ -f "${rule%% *}" ] || { echo "daemon-test: no ${rule%% *} to hold to its part" >&2; exit 1; }
    broken=$(grep -nE "${rule#* }" "${rule%% *}" || true)
    [ -z "$broken" ] || { printf 'daemon-test: %s reaches past its part\n%s\n' "${rule%% *}" "$broken" >&2; exit 1; }
done
# the pill shows, hides and resizes with no window animation: no bounce at a show, no frame lagging what it holds
panels=$(grep -cE '(KeyPanel|NSPanel)\(' panel.swift)
[ "$(grep -c 'animationBehavior = .none' panel.swift)" -eq "$panels" ] || { echo "daemon-test: a pill window of $panels animates its show" >&2; exit 1; }
animated=$(grep -nE 'animate: *[^f ]' panel.swift || true)
[ -z "$animated" ] || { printf 'daemon-test: a pill frame that animates\n%s\n' "$animated" >&2; exit 1; }
../script/daemon-compile.sh -typecheck || { echo 'daemon-test: the typecheck failed' >&2; exit 1; }
core
parts
