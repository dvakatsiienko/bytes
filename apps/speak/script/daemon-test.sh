#!/bin/sh
# typechecks the whole daemon, then compiles the whole core with its tests and runs them: the normalizer against
# golden.json, the argv parser, the settings file, the read path, the seams. the scripts' own tests run last, on
# stubs. mac only (swiftc).
# usage: script/daemon-test.sh
set -eu
cd "$(dirname "$0")/../daemon"
mkdir -p build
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
../script/daemon-compile.sh -typecheck
swiftc -parse-as-library -swift-version 5 core/*.swift test/*.swift -o build/daemon-test
./build/daemon-test golden.json config.json ../contract
# the control row holds still while the line opens and folds: an offscreen pill, drawn frame by frame
swiftc -parse-as-library -swift-version 5 core/*.swift panel.swift test-panel/row-held.swift -o build/row-held
./build/row-held
# the idle pill's controls: no ✕, its width and the wave's room, the pinned pin calm
swiftc -parse-as-library -swift-version 5 core/*.swift panel.swift test-panel/pill-controls.swift -o build/pill-controls
./build/pill-controls
# unpinning: an idle pill goes, one over a read stays
swiftc -parse-as-library -swift-version 5 core/*.swift panel.swift test-panel/unpin-leaves.swift -o build/unpin-leaves
./build/unpin-leaves
# the set-key writer on a throwaway keychain made in the test's own folder
swiftc -parse-as-library -swift-version 5 -suppress-warnings core/*.swift keychain.swift test-keychain/key-writes.swift -o build/key-writes
./build/key-writes
# the queue of kokoro's server, on the tool's own python with its model stubbed: no server, no render
PYTHONDONTWRITEBYTECODE=1 "$HOME/.local/share/uv/tools/mlx-audio/bin/python" test-kokoro/queue.test.py kokoro-marks.py 2>build/kokoro-queue.log
../script/daemon-core.test.sh
../script/daemon-swap.test.sh
../script/daemon-try.test.sh
../script/kokoro-backup.test.sh
