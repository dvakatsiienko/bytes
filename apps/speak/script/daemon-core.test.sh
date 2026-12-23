#!/bin/sh
# the core is built whole and stays off the mac: files planted in a copy of it fail the test run, by name; and which parts
# of the test run a changed file asks for.
# usage: script/daemon-core.test.sh
set -u
here=$(cd "$(dirname "$0")" && pwd)
. "$here/lib/daemon-scratch.sh"
app() {
    rm -rf "$root/app"
    mkdir -p "$root/app"
    cp -R "$here" "$root/app/script"
    cp -R "$here/../daemon" "$root/app/daemon"
    cp -R "$here/../contract" "$root/app/contract"
    for later in swap try core; do stub_file "$root/app/script/daemon-$later.test.sh" ':'; done
}
plant() { printf '%b\n' "$1" >"$root/app/daemon/core/Planted.swift"; }
# as a commit on the core runs it: the greps, the typecheck and the core's tests
run() { out=$("$root/app/script/daemon-test.sh" apps/speak/daemon/core/Planted.swift 2>&1); code=$?; }
# its own red lines are the only clue
passes() { is "$1" 0 "$code"; [ "$code" = 0 ] || printf '%s\n' "$out" | grep -A 2 -E '✗|error' >&2; }

for line in 'import AppKit' '@preconcurrency import AVFoundation' 'import Carbon.HIToolbox' 'import class AppKit.NSColor' \
    'import Foundation; import AppKit' '@preconcurrency\nimport\n  Carbon' 'import SwiftUI'; do
    app; plant "$line"; run
    is "«${line}» in the core fails the run" 1 "$code"
    says "«${line}» in the core is named" "$(printf '%b' "$line" | grep -oE 'AppKit|AVFoundation|Carbon|SwiftUI')"
done

for line in '@MainActor let speaker = 1' '@MainActor var config: Int { 1 }' 'let configFile = 1' 'private let launch = 1' 'nonisolated(unsafe) var heartbeat = 1' \
    '@MainActor\nvar waveTuning: Int?' 'let controlSocket = "x"' 'private(set) var reads = 0' 'weak var panel: AnyObject?' \
    '@available(macOS 15, *) let voice = 1' 'import os; let cache = 1' 'package let quota = 1' '@_spi(X)  public let quota = 1' 'enum Shared { static var speaker = 1 }'; do
    app; printf '%b\n' "$line" >"$root/app/daemon/planted.swift"; run
    is "«${line}» in the shell fails the run" 1 "$code"
    says "«${line}» in the shell is named" 'planted.swift'
    says "«${line}» in the shell is named for what it is" 'a module-level value'
done
app; plant 'var counter = 1'; run
is 'a module-level variable in the core fails the run' 1 "$code"
says 'a module-level variable in the core is named' 'core/Planted.swift'
says 'a module-level variable in the core is named for what it is' 'a module-level value'

for line in 'private let at = NSHomeDirectory()' 'private let at = "/Users/dima/x"' 'private let at = "/.local/share/x"' 'private let at = "/tmp/x"' \
    'private let at = "~/x"' 'private let at = "file:///tmp/x"' 'private let at = FileManager.default.homeDirectoryForCurrentUser' \
    'private func at(_ p: Process) { p.currentDirectoryURL = FileManager.default.homeDirectoryForCurrentUser }' 'private let at = ["/bin/sh", "/tmp/x"]' \
    'private let at = FileManager.default.temporaryDirectory' 'private let at = URL.applicationSupportDirectory' 'private let at = FileManager.SearchPathDirectory.libraryDirectory'; do
    app; plant "$line"; run
    is "«${line}» outside the paths fails the run" 1 "$code"
    says "«${line}» outside the paths is named for what it is" 'a place named outside core/paths.swift'
done

for line in 'pill-run.swift App(arguments)' 'pill-run.swift Player(device: MacAudio())' 'pill-run.swift ReadRecords(path: "x", log: { _ in })' \
    'core/sound-cache.swift try? Data().write(to: at)' 'core/sound-cache.swift FileManager.default'; do
    app; printf '%s\n' "// ${line#* }" >>"$root/app/daemon/${line%% *}"; run
    is "«${line#* }» in ${line%% *} fails the run" 1 "$code"
    says "«${line#* }» in ${line%% *} is named for what it is" 'reaches past its part'
done

app; mv "$root/app/daemon/core/sound-cache.swift" "$root/app/daemon/core/kept-sounds.swift"; run
is 'a file held to its part that moved fails the run' 1 "$code"
says 'a file held to its part that moved is named' 'core/sound-cache.swift to hold to its part'

app; plant 'import Foundation\nprivate func at(_ p: Paths) { try? FileManager.default.createDirectory(atPath: p.settings, withIntermediateDirectories: true) }'; run
passes 'a folder made at one of the paths passes'

app; plant 'protocol Planted {\n    static var planted: Int { get }\n}'; run
passes 'what a protocol of the core asks for passes'
app; plant 'enum Planted {\n    static var planted: Int { 1 }\n}'; run
is 'a static var with a body fails the run' 1 "$code"

app; plant 'enum Planted { static let planted: Int = "a word" }'; run
is 'a core file with a wrong type fails the run' 1 "$code"
says 'a core file with a wrong type is named' 'Planted.swift'

every='row-held pill-controls unpin-leaves key-writes limiter kokoro-queue daemon-core daemon-swap daemon-try kokoro-backup'
# the parts beside the core's, which run whatever changed
picks() { "$at/daemon-test.sh" --names "$@" 2>&1 | tr '\n' ' ' | sed 's/^daemon-test //; s/ $//'; }
# the table is a file beside: a script named in here would read as one this test covers
at=$here
while IFS='|' read -r path want; do
    [ "$want" != every ] || want=$every
    is "«${path}» picks its parts" "$want" "$(picks "apps/speak/$path")"
done <"$here/lib/daemon-picks.txt"
is 'no path picks every part' "$every" "$(picks)"
is 'an empty one too' "$every" "$(picks '')"
is 'two files pick the parts of both' 'key-writes kokoro-queue' "$(picks apps/speak/daemon/keychain.swift apps/speak/daemon/kokoro-marks.py)"
is 'one no part names beside one that is: every part' "$every" "$(picks apps/speak/daemon/keychain.swift apps/speak/src/App.tsx)"
is 'a shell file beside a part keeps the part' 'key-writes' "$(picks apps/speak/daemon/main.swift apps/speak/daemon/keychain.swift)"
is 'a file of that name at the root is no shell file: every part' "$every" "$(picks main.swift)"
is 'the core beside a part keeps the part' 'key-writes' "$(picks apps/speak/daemon/keychain.swift apps/speak/daemon/core/chain.swift)"

app; at=$root/app/script; rm "$at/daemon-swap.test.sh"
is 'a part whose lines cannot be read: every part' "$every" "$(picks apps/speak/script/lib/daemon-scratch.sh)"

# the whole run on stubs: each part writes down its name, and the one that is `red` fails
app; ran=$root/ran; export ran red
part='echo "$name" >>"$ran"; [ "$name" != "$red" ]'
mkdir -p "$root/fake/.local/share/uv/tools/mlx-audio/bin"
stub_file "$root/fake/swiftc" "for last in \"\$@\"; do :; done
case \$last in build/*) name=\${last#build/}; printf '#!/bin/sh\nname=%s\n%s\n' \"\$name\" '$part' >\"\$last\"; chmod +x \"\$last\" ;; esac"
stub_file "$root/fake/.local/share/uv/tools/mlx-audio/bin/python" "name=kokoro-queue; $part"
for name in daemon-core daemon-swap daemon-try kokoro-backup; do stub_file "$root/app/script/$name.test.sh" "name=$name; $part"; done
for red in none daemon-test $every; do
    : >"$ran"
    out=$(HOME="$root/fake" PATH="$root/fake:$PATH" "$root/app/script/daemon-test.sh" 2>&1); code=$?
    if [ "$red" = none ]; then
        is 'with no path every part runs, once' "daemon-test $every 0" "$(tr '\n' ' ' <"$ran")$code"
    else
        is "a red $red ends the run, named" "1 daemon-test: $red failed" "$code $(printf '%s\n' "$out" | tail -1)"
    fi
done

# a test no part names would never run, and the whole run would end green without it
for file in test-panel/new.swift test-new/new.swift test-panel/sub/new.swift test-kokoro/new.test.py ../script/new.test.sh; do
    app; mkdir -p "$(dirname "$root/app/daemon/$file")"; echo '// x' >"$root/app/daemon/$file"
    out=$(HOME="$root/fake" PATH="$root/fake:$PATH" "$root/app/script/daemon-test.sh" apps/speak/daemon/core/chain.swift 2>&1); code=$?
    is "${file} that no part names fails the run, named" "1 daemon-test: no part runs $file" "$code $(printf '%s\n' "$out" | tail -1)"
done

# a commit's own files, in a repo of its own: the hook's git names the index, from the root
repo() {
    rm -rf "$root/repo"
    mkdir -p "$root/repo/apps/speak"
    cp -R "$here" "$here/../daemon" "$here/../contract" "$root/repo/apps/speak/"
    rm -rf "$root/repo/apps/speak/daemon/build"
    git -C "$root/repo" init -q && git -C "$root/repo" add -A && git -C "$root/repo" -c user.name=t -c user.email=t@t -c commit.gpgsign=false -c core.hooksPath=/dev/null commit -qm t
}
staged() { (cd "$root/repo" && at=apps/speak/script picks --staged); }
unset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE GIT_PREFIX
repo
# the hook asks at every commit of the repo: nothing of the three folders is no part, the core's neither
hook() { (cd "$root/repo" && apps/speak/script/daemon-test.sh --names --staged 2>&1; echo "exit $?"); }
is 'nothing staged: no part at all' 'exit 0' "$(hook)"
echo x >"$root/repo/apps/speak/FTR.md"; echo x >"$root/repo/main.swift"; git -C "$root/repo" add -A
is 'files of other folders alone: no part at all' 'exit 0' "$(hook)"
cp "$root/repo/.git/index" "$root/index"; echo broken >"$root/repo/.git/index"
is 'an index git cannot read refuses the commit' 'exit 128' "$(hook | tail -1)"
mv "$root/index" "$root/repo/.git/index"; git -C "$root/repo" reset -q --hard
printf ' ' >>"$root/repo/apps/speak/contract/wire.schema.json"; git -C "$root/repo" add -A
is 'a contract staged alone: the core alone' '' "$(staged)"
echo '# x' >>"$root/repo/apps/speak/script/lib/daemon-scratch.sh"; echo '// x' >>"$root/repo/apps/speak/daemon/keychain.swift"; git -C "$root/repo" add -A
is 'a script staged beside a daemon file: the parts of both' 'key-writes daemon-core daemon-swap daemon-try kokoro-backup' "$(staged)"
git -C "$root/repo" reset -q --hard
echo '// x' >>"$root/repo/apps/speak/daemon/core/chain.swift"; echo x >"$root/repo/apps/speak/FTR.md"; git -C "$root/repo" add -A
is 'a core file staged beside a doc: the core alone' '' "$(staged)"
echo '// x' >>"$root/repo/apps/speak/daemon/keychain.swift"
is 'a change not staged picks nothing' '' "$(staged)"
git -C "$root/repo" rm -qf apps/speak/daemon/kokoro-marks.py
is 'a deleted file picks its part' 'kokoro-queue' "$(staged)"
git -C "$root/repo" mv apps/speak/daemon/panel.swift apps/speak/daemon/core/panel.swift
is 'a moved one picks the parts of the name it had' 'row-held pill-controls unpin-leaves kokoro-queue' "$(staged)"
rm -rf "$root/repo"

passed core
