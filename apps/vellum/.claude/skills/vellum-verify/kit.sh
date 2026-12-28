#!/usr/bin/env bash
# kit.sh <verb> — vellum's verify steps, one line per ftr check.
#   start [port]        a private copy of fixtures/speak and a server on it (default 5291);
#                       prints `job=<dir> port=<port> pid=<pid>` — keep them for walk and stop
#   walk <port> <job>   drives every FTR.md line on that server and job: `✅ <line>` or `🐞 <line> — why`;
#                       exit 1 on any 🐞
#   essentials <port> [/path…]    x:drive-browser essentials at 1280 and 390, with the app's allows
#   probe <port> <name> [/path]   opens the page at the path, prints probes/<name>.js, shoots it
#   broken <port> <job>         plants invalid json in asks.json: an open page keeps the last good version under a
#                               banner, a cold one says «vellum cannot read the job»; restores the file byte for byte and waits for the asks to come back
#   parallel <port> <job> [n]   posts n notes (default 8) to ask-1 at once; each must land in the round's file
#   typed <port> <job> <pid>    the words of a half-typed line through a reload, Back, a press on the desk, a
#                               dead server and a reused ask id, and an open page through a restart; it stops the server <pid> and starts a new one,
#                               whose pid it prints
#   ticks <port> <job>          the question list by real presses, spec lines 5a to 5e and 5h: pick, tick, hold, the last tick,
#                               an answer taken back; it adds three asks to the job, so it wants a fresh `start`
#   comments <port>             comments both ways, spec lines 7 to 10f, by real presses and the real command, in two parts side by
#                               side on two copies of its own, <port> and the one above; starts and stops its own servers
#   comment-pictures <port>     the pictures he adds to his words: dropped, pasted, taken out, refused, a dead server, a full browser; in two
#                               parts side by side, as comments
#   asking <port>               a comment that asks him: tick, replay, hold, a next round, a dead server; on a job and on a drawing,
#                               side by side
#   words <port>                web links in a question, its why, a note, a comment and on a drawing: a press, the keys, a hover, a copy, the
#                               fold, and the card of a why; its own server
#   presses <port>              what he presses while the server is dead, hangs or loses its reply, over two tabs and a closed page;
#                               in two parts side by side, as comments
#   pins <port>                 an ask whose pin, question or board goes away under him: what is stuck is named, a note goes as a
#                               comment; starts and stops its own server
#   bar <port>                  who listens, where each comment stands, what is not sent, a dead server; its own server
#   full <port>                 a browser with no room left: two tabs on one job, words an older build left, a disk slow or silent
#   undo <port>                 a click anywhere on a closed row, the panel put away, `r`, and what he took back or threw away
#   edit <port>                 a note he gave, changed: before and after the designer read it, rubbed out, put back; a note alone and
#                               «you decide»; words pasted after the tick
#   two-hands <port>            a double press on the last tick, a second tab on his half sentence, a cut line of his answers, «send all»
#                               after it is all sent, another agent's question, a refused tick with an answer behind it; in four parts side by side
#   told <port>                 what the page says of a tick and a send against the server: another agent's look, a tick put back with the server
#                               away, a resolve behind a refused tick, a late paste, a hold over a press that lands, a send that hangs, the pick he
#                               had sent brought back; in five parts side by side
#   sitting <port> [old app] [job] «your words must never get lost»: one long sitting with two servers, two restarts, two tabs, a late picture and
#                               an agent that asks twice, every word looked for at its end; with an older apps/vellum, what that build
#                               left too; with a job, over a copy of it
#   locked <port>               a board's own script against vellum: in the loupe, in the list of jobs, in a tab; what it tells falsely, where it
#                               leads itself, a restart under four open boards, and the ring on every ask and comment; in three parts side by side
#   way <port>                  the way through a round: the next one that waits, the keys after a click on a board, where the
#                               view goes, a job's bare link; two servers, <port> and the one above it
#   still <port>                the view in every frame: a refresh on an ask, on a comment and where he panned to, a trip far and near; its own server
#   first-pick <port>          another option right after a refresh with a second tab open, and with the server's news late and in the wrong
#                               order; its own server
#   settled <port>              the asks he is done with, away and back by one switch, over a send, a reload, two tabs, two jobs, a new round
#   line <port>                 the line from the panel to the open ask's spot, read in every frame of a drag at three zooms
#   canvas <port>               a drawing an agent makes: the command, a parts file, the page, git, a killed server, how wide words are and
#                               what dima says on it, a hostile design board, the boards' pictures, one that is woken and ones that are gone, who has a key and where his view goes, side by side on <port> and the fifteen above, in throwaway repos; about a minute
#   hand <port>                 what dima's hand does to a drawing: every kind of part dragged and moved by keys, beside an open level, under an
#                               agent's edits, every bad end of a drag, his words selected, a part deleted, all of it taken back, a new build in a drag, what an
#                               edit of his leaves as it was, an agent's edit that waits while he holds the part, every kind made larger and smaller, what he draws with the tools, and the words he types in a part; in
#                               twenty parts side by side on <port> and the nineteen above, in throwaway repos
#   theme <port>                the gear on every page: light, dark, by the Mac, over two tabs, a board's picture and the first paint; its own server
#   links <port>                the links an agent gets for dima, and an open page older than the server's; its own server
#   red-anchors                 the planted defects the skill names: is each line still in the code; no server
#   agents <port>               a `wait` on a job and on a drawing whose server goes away before it heard of the print, and a long list with
#                               an error behind it, through a slow pipe; its own server on <port> and a door 3 above, no browser
#   long <port>                 40 answers and 30 comments in one send, as the designer's Monitor gets them; its own server, no browser
#   loads <port> [/path…]       opens the first path, moves in page to the rest (default /speak /speak/ask/1),
#                               counts each board iframe's loads; exit 1 when one loaded twice
#   boards <port>               visits every board variant path, one `✅ /speak/board/<name>` line each
#   server <port>               the server nobody starts, on two copies of the fixture: two commands at once, a tree
#                               with no jobs folder, older code, the list of jobs, a tab in the background; starts and stops its own
#   stop <pid> <job>    stops that server and trashes the copy
# The checks print `✅` or `🐞` and exit 1 on any 🐞. Run from anywhere inside a checkout. Nothing here writes the studio job or fixtures/speak itself.
set -uo pipefail

app=$(git rev-parse --show-toplevel)/apps/vellum
kit=$(cd "$(dirname "$0")" && pwd)
# a run builds the page, and the server dima uses hands that very folder out
live=$(lsof -nP -t -iTCP:"${KIT_LIVE_PORT:-5181}" -sTCP:LISTEN 2>/dev/null | head -1)
if [ -n "${live}" ] && [ "${1:-}" != red-anchors ] && lsof -a -p "${live}" -d cwd -Fn | grep -qxF "n${app}"; then
  echo "kit: dima's page on ${KIT_LIVE_PORT:-5181} is served from this checkout, and a run would build it anew under him: run it from your own tree (~/projects/bytes/.claude/worktrees/…)" >&2
  exit 2
fi
# the command talks to the kit's own server, and starts none
case "${2:-}" in '' | *[!0-9]*) ;; *) export VELLUM_URL="http://localhost:${2}" ;; esac
# a browser per port, so runs on different ports go side by side
export AGENT_BROWSER_SESSION="${AGENT_BROWSER_SESSION:-verify-vellum-${2:-5291}}"
# a browser per port would pile up
case "${1:-}" in probe | loads | boards) trap 'agent-browser close >/dev/null 2>&1' EXIT ;; esac
fails=0

checks=0
pass() { echo "✅ $1"; checks=$((checks + 1)); }
fail() { echo "🐞 $1 — $2"; fails=$((fails + 1)); checks=$((checks + 1)); }
js() { agent-browser eval "$(cat "${kit}/probes/$1.js")" | tr -d '\\' | sed -e 's/^"//' -e 's/"$//'; }
in_board() { node "${kit}/probes/in-board.mjs" "$1"; }
key() { agent-browser eval "(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: '$1' })); return 1; })()" >/dev/null; }
# an in-page move, the way a link click makes one: pushState, then the popstate the route store hears
go() { agent-browser eval "(() => { history.pushState(null, '', '$1'); dispatchEvent(new PopStateEvent('popstate')); return 1; })()" >/dev/null; sleep 1; }
api() { curl -s "localhost:${port}/api/jobs/speak" | jq -r "$1"; }
post() { curl -s -X POST "localhost:${port}/api/jobs/speak/$1" -H 'content-type: application/json' -d "$2" >/dev/null; }
title() { agent-browser get title; }
# words typed in the line, which is then left: they stay in it
note() { agent-browser eval "(() => { const i = document.querySelector('textarea[aria-label^=\"add a note\"]'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(i, '$1'); i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); i.blur(); return 1; })()" >/dev/null; sleep 0.6; }

case "${1:-}" in
  start)
    port=${2:-5291}
    if lsof -nP -iTCP:"${port}" -sTCP:LISTEN >/dev/null; then echo "kit: port ${port} is taken" >&2; exit 2; fi
    [ -f "${app}/.runtime/dc-runtime.js" ] || { echo "kit: no .runtime/dc-runtime.js — bun run worktree:seed copies it from the main checkout; AGENTS.md: the runtime" >&2; exit 2; }
    [ -d "${app}/fixtures/speak/boards" ] || (cd "${app}" && node scripts/loupe-fixture.ts >/dev/null)
    job=$(mktemp -d)/speak
    rsync -a --exclude replies "${app}/fixtures/speak/" "${job}/"
    cd "${app}" || exit 2
    node scripts/page-build.ts --if-stale >/dev/null || { echo "kit: the page does not build" >&2; exit 1; }
    VELLUM_JOBS="$(dirname "${job}")" PORT="${port}" timeout 3600 node server/main.ts > "${job}/../dev.log" 2>&1 &
    pid=$!
    for _ in $(seq 1 60); do curl -sf "localhost:${port}/api/jobs/speak" >/dev/null && break; sleep 0.25; done
    curl -sf "localhost:${port}/api/jobs/speak" >/dev/null || { echo "kit: the server did not answer — ${job}/../dev.log" >&2; exit 1; }
    echo "job=${job} port=${port} pid=${pid}"
    ;;

  walk)
    port=${2:?port}
    job=${3:?job}
    url="http://localhost:${port}"
    agent-browser close >/dev/null 2>&1
    agent-browser set viewport 1440 900 >/dev/null

    # 🧭 the open count — before anything is answered
    # a cold load of the ask path: a fresh tab straight onto /speak/ask/2
    agent-browser open "${url}/speak/ask/2" >/dev/null
    agent-browser wait '[data-ring="ask-2"]' >/dev/null
    sleep 1.5
    js kept >/dev/null
    # the fixture holds 3 asks; ask-3's spot is gone, so it is locked and left out of every count
    [ "$(title)" = '(2) speak · vellum' ] && [ "$(js favicon)" = 2 ] \
      && pass 'the open count: 2 live open asks (the moved one locked) → (2) speak · vellum, favicon 2' \
      || fail 'the open count' "title «$(title)», favicon «$(js favicon)»"

    # 🧭 one link per round — first, while every ask is open
    first=$(cd "${app}" && node cli/vellum.ts round "${job}" 2>/dev/null)
    second=$(cd "${app}" && node cli/vellum.ts round "${job}" 2>&1 | tail -1)
    code=$?
    [ "$(printf '%s\n' "${first}" | wc -l | tr -d ' ')" = 1 ] && [[ "${first}" == *"2 asks → http://localhost:${port}/speak/ask/1"* ]] && [ "${code}" = 1 ] \
      && pass "one link per round: «${first}», a second call refused" \
      || fail 'one link per round' "first «${first}», second «${second}» (exit ${code})"
    # the numbers it wrote, against the boards the job was copied from; round 3 below puts lost ones back
    numbers=$(node "${kit}/probes/numbers.mjs" "${job}/boards" "${app}/fixtures/speak/boards")

    # 🧭 a deep link opens an ask at its pin — at the framed zoom, then 0.37 and 2.0
    ring=$(in_board ring)
    for target in 0.37 2.0; do
      node "${kit}/probes/pinch.mjs" "$(agent-browser get cdp-url)" "${port}" "${target}" >/dev/null
      sleep 0.6
      ring="${ring} | $(in_board ring)"
    done
    worst=$(printf '%s' "${ring}" | grep -oE 'delta=[0-9.]+' | cut -d= -f2 | sort -n | tail -1)
    scales=$(printf '%s' "${ring}" | grep -oE 'scale=[0-9.]+' | cut -d= -f2 | tr '\n' ' ')
    awk "BEGIN{exit !(${worst:-99} <= 2)}" \
      && pass "a deep link opens an ask at its pin: ring within ${worst} px at zoom ${scales}(chrome)" \
      || fail 'a deep link opens an ask at its pin' "${ring}"

    # the ring follows its pin when the board's own layout moves, long after the load
    before=$(in_board push)
    ring=$(in_board ring)
    delta=$(grep -oE 'delta=[0-9.]+' <<< "${ring}" | cut -d= -f2)
    [ "${before}" = 'pushed 60' ] && awk "BEGIN{exit !(${delta:-99} <= 2)}" \
      && pass "the ring follows its pin: 60 px down in a slow second inside the board, ring within ${delta} px" \
      || fail 'the ring follows its pin' "${before}, ${ring}"

    # 🧭 a moved target says so
    go '/speak/ask/3'
    sleep 0.6
    moved=$(js framed)
    agent-browser get text aside | grep -q 'the designer marks it anew' && [ "${moved}" = 'whole admin-900 no-ring' ] \
      && pass 'a moved target says so: «the designer marks it anew», the whole board framed, no ring' \
      || fail 'a moved target says so' "${moved}"

    # 🧭 picking and ticking — Enter takes the recommendation and ticks it, 2 picks option 2, Enter ticks that
    go '/speak/ask/1'
    # Enter on a focused link follows the link and answers nothing
    sent=$(js enter-on-link)
    sleep 1
    early=$(api '[.asks[] | select(.answer) | .id] | tojson')
    agent-browser eval '(() => { document.activeElement?.blur(); return 1; })()' >/dev/null
    key Enter
    sleep 1
    go '/speak/ask/2'
    key 2
    sleep 1
    open=$(api '.asks[1].state')
    key Enter
    sleep 1
    picks="$(api '[.asks[0,1].answer.pick] | tojson') rev $(jq -r 'select(.kind == "answer").rev | length' "${job}/replies/round-1.jsonl" | sort -u | tr '\n' ' ')"
    [ "${sent}" = 'sent from the ask-2 link' ] && [ "${early}" = '[]' ] && [ "${picks}" = '[0,1] rev 8 ' ] && [ "${open}" = open ] && [ "$(agent-browser get text aside | grep -cE 'sent, not read yet|the designer has it')" -ge 2 ] \
      && pass 'answering an ask: Enter → option 1, 2 → option 2 and still open until Enter ticks it, each with a board revision; Enter on a link answers nothing' \
      || fail 'answering an ask' "Enter on a link: «${sent}» → ${early}, answers ${picks}, before the tick «${open}»"

    # 🧭 an ask's question is text — plain, selectable, outside every link
    question=$(js question)
    [ "${question}" = 'plain, 2 jump links' ] \
      && pass 'the question is text: plain and selectable; the header and the board line are the 2 jumps' \
      || fail 'the question is text' "${question}"

    # 🧭 notes — words he left in the line are in no file; two notes an older build saved with no tick stand in the line again
    lines=$(wc -l < "${job}/replies/round-1.jsonl")
    note 'only typed'
    [ "$(wc -l < "${job}/replies/round-1.jsonl")" = "${lines}" ] && [ "$(agent-browser get value 'aside textarea')" = 'only typed' ] \
      && pass 'notes: words he leaves in the line stay there, and the file gains no line' \
      || fail 'notes, left in the line' "«$(agent-browser get value 'aside textarea')», $(tail -1 "${job}/replies/round-1.jsonl")"
    note ''
    post answer '{"id":"ask-2","pick":null,"note":"first note"}'
    post answer '{"id":"ask-2","pick":null,"note":"second note"}'
    sleep 1
    thread=$(api '.asks[1].answer | [.pick, [.notes[].text], (.notes | all(.at | length > 0))] | tojson')
    shown=$(agent-browser get value 'aside textarea' | tr '\n' ' ')
    [ "${thread}" = '[1,["first note","second note"],true]' ] && [[ "${shown}" == *'first note'*'second note'* ]] \
      && pass 'notes: two notes saved with no tick keep the pick (option 2) and stand in the line, oldest first' \
      || fail 'notes' "answers ${thread}, line «${shown}»"

    # 🧭 an ask's life is visible — a mark means the version handed over, so the staged notes go out first
    refused=$(cd "${app}" && node cli/vellum.ts mark "${job}" ask-2 seen 2>&1)
    sleep 1
    covered=$(agent-browser get text aside | grep -q 'the designer has it' && echo 1 || echo 0)
    key Enter
    sleep 1
    (cd "${app}" && node cli/vellum.ts mark "${job}" ask-2 seen >/dev/null)
    sleep 1
    seen=$(agent-browser get text aside | grep -q 'the designer has it' && echo 1 || echo 0)
    (cd "${app}" && node cli/vellum.ts mark "${job}" ask-2 applied v1.20 >/dev/null)
    sleep 1
    href=$(js applied)
    [ "${covered}" = 0 ] && [[ "${refused}" == *'ask-2 not marked: dima changed it since'* ]] && [ "${seen}" = 1 ] && [ "${href}" = '/speak/board/admin-1728' ] \
      && pass "an ask's life is visible: a mark is refused over a note not sent; once sent, read, then applied in v1.20 → ${href}" \
      || fail "an ask's life is visible" "first mark «${refused}», read ${seen}, applied link «${href}»"

    # 🧭 a moved target says so — the moved ask is locked: a key picks nothing, its options are off, its line writes a comment
    go '/speak/ask/3'
    key 1
    sleep 1.2
    locked=$(agent-browser eval "(() => { const row = document.querySelector('[data-ask][data-open]'); const options = [...row.querySelectorAll('button[aria-pressed]')]; return [options.length > 0 && options.every((b) => b.disabled), !row.querySelector('form button') && !!row.querySelector('textarea[aria-label^=answer]'), !row.textContent.includes('reopen')].join(' '); })()" | tr -d '"')
    picked=$(api '.asks[2].answer // null | tojson')
    status=$(curl -s -o /dev/null -w '%{http_code}' -X POST "${url}/api/jobs/speak/answer" -H 'content-type: application/json' -d '{"id":"ask-3","pick":0,"note":""}')
    [ "${locked}" = 'true true true' ] && [ "${picked}" = null ] && [ "${status}" = 400 ] \
      && pass 'a moved ask is locked: 1 picks nothing, the options are off, no tick or reopen, its line writes a comment, and the api answers 400' \
      || fail 'a moved ask is locked' "ui «${locked}», on file ${picked}, api ${status}"

    # 🧭 the open count — gone once every live ask is answered
    [ "$(title)" = 'speak · vellum' ] && [ "$(js favicon)" = 0 ] \
      && pass 'the open count: every live ask answered → speak · vellum, no favicon count' \
      || fail 'the open count, all answered' "title «$(title)», favicon «$(js favicon)»"

    # 🧭 only nearby boards are live
    go '/speak/board/admin-chain-of-one'
    sleep 0.8
    near=$(js frames)
    live=$(printf '%s' "${near}" | cut -d' ' -f1)
    [ "${live}" -ge 1 ] && [ "${live}" -lt 25 ] \
      && pass "only nearby boards are live: ${near} of 25 when one board is framed" \
      || fail 'only nearby boards are live' "${near}"

    # 🧭 a click on the minimap goes there — at two zooms, with a still hand and a shaking one; a drag still pans
    map=$(node "${kit}/probes/minimap.mjs" "$(agent-browser get cdp-url)" "${port}")
    go '/speak'
    map="${map} | $(node "${kit}/probes/minimap.mjs" "$(agent-browser get cdp-url)" "${port}")"
    miss=$(grep -oE 'worst=[0-9.]+' <<< "${map}" | cut -d= -f2 | sort -n | tail -1)
    dragged=$(grep -oE 'drag=[0-9. -]+' <<< "${map}" | sed 's/drag=//' | tr ' ' '\n' | awk 'NF && ($1 < 0.8 || $1 > 1.2) { bad = 1 } END { print bad ? "off" : "right" }')
    awk "BEGIN{exit !(${miss:-99} <= 5)}" && [ "${dragged}" = right ] && [ "$(grep -o 'zoom kept' <<< "${map}" | wc -l | tr -d ' ')" = 2 ] \
      && pass "a click on the minimap goes there: ${map}" \
      || fail 'a click on the minimap' "${map}"
    go '/speak/board/admin-chain-of-one'

    # 🧭 a board made interactive
    agent-browser click '[data-board="admin-chain-of-one"] button' >/dev/null
    sleep 0.4
    on=$(js live)
    in_board esc >/dev/null
    sleep 0.4
    off=$(js live)
    [ "${on}" = 'auto' ] && [ "${off}" = 'none' ] \
      && pass 'a board made interactive: a click → it takes the pointer; Esc inside it → panning' \
      || fail 'a board made interactive' "after click «${on}», after Esc «${off}»"

    # 🧭 a board's own links stay inside it — the comp's logo points at «/», vellum itself
    agent-browser click '[data-board="admin-chain-of-one"] button' >/dev/null
    sleep 0.4
    clicked=$(in_board link)
    in_board esc >/dev/null
    [[ "${clicked}" == clicked*', every frame on its board, kept' ]] \
      && pass "a board's own links stay inside it: ${clicked}" \
      || fail "a board's own links stay inside it" "${clicked}"

    # 🧭 a deep link opens an ask at its pin — moving between asks and boards never reloads the page
    [ "$(js kept)" = kept ] \
      && pass 'moving between asks and boards: one page marker held across every move of the walk' \
      || fail 'moving between asks and boards' 'the page reloaded'

    # 🧭 a deep link opens an ask at its pin — a path naming a job that is not there says so, over the list of jobs
    agent-browser open "${url}/nope/ask/1" >/dev/null
    agent-browser wait 'main li a' >/dev/null
    other=$(agent-browser eval "(() => document.querySelector('[role=alert]')?.textContent.trim() + ' ' + [...document.querySelectorAll('main li a')].map((a) => a.pathname).join(' '))()" | tr -d '"')
    agent-browser click 'main li a' >/dev/null
    agent-browser wait 'aside li' >/dev/null
    [ "${other}" = 'no job named «nope» /speak' ] && [ "$(agent-browser get url)" = "${url}/speak" ] \
      && pass 'a job that is not there: /nope/ask/1 says so over the list of jobs, and a click opens /speak' \
      || fail 'a job that is not there' "${other}, then $(agent-browser get url)"

    # 🧭 a board reached by Tab comes into view — admin · 900 sits half under the panel at 1280
    agent-browser set viewport 1280 800 >/dev/null
    agent-browser open "${url}/speak/ask/2" >/dev/null
    agent-browser wait '[data-ring="ask-2"]' >/dev/null
    sleep 1
    tabs=$(node "${kit}/probes/tab.mjs" "$(agent-browser get cdp-url)" "${port}" '[data-board="admin-900"] button')
    sleep 0.6
    seen=$(js onscreen)
    agent-browser set viewport 1440 900 >/dev/null
    [ "${seen}" = 'whole admin-900' ] \
      && pass "a board reached by Tab comes into view: admin · 900 whole on screen after ${tabs} Tabs at 1280" \
      || fail 'a board reached by Tab comes into view' "after ${tabs} Tabs: ${seen}"

    # 🧭 the designer wakes once per round — nothing on one answer, one block when the last open ask is answered
    # the handovers made while no wait ran come first, each once
    log=$(mktemp)
    behind=$(jq -s '[.[] | select(.kind == "sent")] | length' "${job}/replies/round-1.jsonl")
    (cd "${app}" && exec timeout 60 node cli/vellum.ts wait "${job}" >> "${log}" 2>&1) &
    waiter=$!
    sleep 1.5
    caught=$(grep -c 'handed over' "${log}")
    grep -q 'note: first note' "${log}" && grep -q 'note: second note' "${log}" && [ "${behind}" = 2 ] && [ "${caught}" = 2 ] \
      && pass "a wait that was down: ${caught} handovers printed at its start, both notes in full" \
      || fail 'a wait that was down' "${behind} on file, ${caught} printed: $(tr '\n' ' ' < "${log}" | cut -c1-240)"
    : > "${log}"
    post reopen '{"id":"ask-1"}'
    post reopen '{"id":"ask-2"}'
    post answer '{"id":"ask-1","isReady":true,"pick":null,"note":"kit probe"}'
    sleep 2
    early=$(grep -c 'handed over' "${log}")
    start=$(date +%s)
    post answer '{"id":"ask-2","isReady":true,"pick":0,"note":""}'
    while [ $(($(date +%s) - start)) -lt 5 ] && ! grep -q 'handed over' "${log}"; do sleep 0.2; done
    woke=$(($(date +%s) - start))
    [ "${early}" = 0 ] && grep -q 'handed over (all answered): 2 answers' "${log}" && grep -q 'ask-1@2: his own answer — ' "${log}" && grep -q 'note: kit probe' "${log}" \
      && pass "the designer wakes once per round: nothing on the first answer, one block of 2 answers ${woke} s after the last" \
      || fail 'the designer wakes once per round' "early ${early}: $(tr '\n' ' ' < "${log}" | cut -c1-240)"

    # 🧭 a new session — one line of what the last one was given, never all of it again
    kill "${waiter}" 2>/dev/null
    sleep 0.3
    : > "${log}.new"
    (cd "${app}" && exec timeout 60 node cli/vellum.ts wait "${job}" >> "${log}.new" 2>&1) &
    waiter=$!
    sleep 2
    left=$(grep 'given before, not applied or answered yet: ask-1@2, ask-2@3 — ' "${log}.new")
    [ -n "${left}" ] && ! grep -q 'handed over' "${log}.new" && (cd "${app}" && eval "node cli/vellum.ts ${left##*bun run vellum }") 2>/dev/null | grep -q 'kit probe' \
      && pass 'a wait of a new session: one line names what was given and not applied, and its call prints it' \
      || fail 'a wait of a new session' "$(tr '\n' ' ' < "${log}.new" | cut -c1-400)"
    kill "${waiter}" 2>/dev/null
    (cd "${app}" && exec timeout 60 node cli/vellum.ts wait "${job}" >> "${log}" 2>&1) &
    waiter=$!
    sleep 1.5

    # 🧭 the designer marks many — the line the block ends on, run as it stands, with an id that is not there
    read=$(api '[.asks[0,1].state] | tojson')
    line=$(grep -oE 'mark .* applied VERSION' "${log}" | tail -1)
    many=$(cd "${app}" && eval "node cli/vellum.ts ${line/ applied VERSION/ ask-9 applied v1.20}" 2>&1)
    states=$(api '[.asks[0,1].state] | tojson')
    [ "${read}" = '["read","read"]' ] && [ "${states}" = '["applied","applied"]' ] && [[ "${many}" == *'ask-1@2, ask-2@3 applied in v1.20'*'ask-9 not marked: there is no such ask'* ]] \
      && pass 'printed is read, with no command; the line wait printed marks both applied by version, an unknown id is named' \
      || fail 'marks in one call' "«${line}», read ${read} → ${states}, «${many}»"

    # 🧭 send all — an answer taken back after the handover waits; «send all» tells it
    post answer '{"id":"ask-1","pick":null,"note":"after the handover"}'
    sleep 2
    waited=$(grep -c 'handed over' "${log}")
    agent-browser open "${url}/speak" >/dev/null
    agent-browser wait 'aside li' >/dev/null
    bar=$(agent-browser get text 'aside output' | tr '\n' ' ')
    agent-browser eval "(() => { [...document.querySelectorAll('aside button')].find((b) => b.textContent === 'send «taken back»').click(); return 1; })()" >/dev/null
    sent=$(date +%s)
    while [ $(($(date +%s) - sent)) -lt 5 ] && ! grep -q 'send to designer' "${log}"; do sleep 0.2; done
    sleep 0.6
    after=$(agent-browser get text 'aside output' | tr '\n' ' ')
    [ "${waited}" = 1 ] && [[ "${bar}" == *'0 of 1 ready, 1 taken back, not sent'* ]] && grep -q 'handed over (send to designer): 0 answers, 1 still open' "${log}" && grep -q 'ask-1@3: taken back' "${log}" && ! grep -q 'note: after the handover' "${log}" && [[ "${after}" == *'the designer has it since '* ]] \
      && pass 'send all: an answer taken back by a note waits («1 taken back, not sent»); the button tells it as one block, and the note with no tick stays, and the bar says it is with the designer, and when' \
      || fail 'send all' "handovers before the press ${waited}, bar «${bar}», log $(tr '\n' ' ' < "${log}" | cut -c1-200)"

    # ticked again: the last open ask, so the round goes once more
    post answer '{"id":"ask-1","isReady":true,"pick":null,"note":""}'

    # 🧭 the designer wakes once per round — a handover that lands while asks.json is half-written prints once the file mends
    cp "${job}/asks.json" "${job}/asks.good"
    printf '{broken' > "${job}/asks.json"
    jq -c 'select(.kind == "answer" and .ask == "ask-2") | .id = "kit-late"' "${job}/replies/round-1.jsonl" | tail -1 > "${job}/late"
    echo '{"at":"2026-12-22T12:00:00.000Z","author":"dima","by":"send to designer","handover":"kit-late","id":"kit-late-sent","kind":"sent","replies":["kit-late"],"round":1}' >> "${job}/late"
    cat "${job}/late" >> "${job}/replies/round-1.jsonl"
    sleep 1.5
    mv "${job}/asks.good" "${job}/asks.json"
    mended=$(date +%s)
    while [ $(($(date +%s) - mended)) -lt 5 ] && [ "$(grep -c 'handed over' "${log}")" -lt 4 ]; do sleep 0.2; done
    [ "$(grep -c 'handed over' "${log}")" = 4 ] \
      && pass 'the designer wakes after a half-written asks.json: the handover prints once the file mends' \
      || fail 'a handover during a half-written asks.json' "$(tr '\n' ' ' < "${log}" | cut -c1-240)"

    # 🧭 what dima said, found again — every version of one ask, and a note by one of its words
    versions=$(cd "${app}" && node cli/vellum.ts replies "${job}" --ask ask-1)
    found=$(cd "${app}" && node cli/vellum.ts replies "${job}" --search 'FIRST note')
    [ "$(grep -cE '^  [0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}  ' <<< "${versions}")" = 6 ] && grep -q reopened <<< "${versions}" \
      && [ "$(grep -c '^ask-' <<< "${found}")" = 1 ] && [[ "${found}" == ask-2* ]] \
      && pass 'vellum replies: ask-1 with its 6 lines and times, the reopen among them; --search finds a note of ask-2' \
      || fail 'vellum replies' "$(tr '\n' ' ' <<< "${versions}" | cut -c1-240) · found $(head -1 <<< "${found}")"

    # 🧭 finished rounds are cleared — rounds 1 to 3; round 2's handover is one no wait printed
    round() {
      jq --argjson n "$1" '.round = $n | .asks += [{board: "Main.dc.html", id: "ask-1\($n)", kind: "pick", options: ["yes", "no"], question: "kit round \($n)?"}]' "${job}/asks.json" > "${job}/asks.next" && mv "${job}/asks.next" "${job}/asks.json"
      sed -i '' "s/ id=\"ask-1\"/&><i id=\"ask-1$1\"><\/i/" "${job}/boards/Main.dc.html"
      (cd "${app}" && node cli/vellum.ts round "${job}" >/dev/null)
    }
    round 2
    kill "${waiter}" 2>/dev/null
    post answer '{"id":"ask-12","isReady":true,"pick":0,"note":"said in round two"}'
    cp "${job}/boards/admin-900.dc.html" "${job}/numbered"
    node "${kit}/probes/numbers.mjs" "${job}/boards" strip admin-900.dc.html
    lost=$(grep -c data-vellum "${job}/boards/admin-900.dc.html")
    round 3
    back=$(cmp "${job}/numbered" "${job}/boards/admin-900.dc.html" 2>&1 && echo same)
    [[ "${numbers}" == *' boards, '* ]] && [ "${lost} ${back}" = '0 same' ] \
      && pass "hidden numbers: ${numbers}, each once in its file and nothing else changed; a board that lost them all has the same ones after the next round" \
      || fail 'hidden numbers' "${numbers}; after the loss ${lost} left, then «${back}»"
    post answer '{"id":"ask-13","isReady":true,"pick":1,"note":"said in round three"}'
    now=$(cd "${app}" && node cli/vellum.ts replies "${job}" | grep -c '^ask-')
    all=$(cd "${app}" && node cli/vellum.ts replies "${job}" --all | grep -c '^ask-')
    kept=$(cd "${app}" && node cli/vellum.ts clear "${job}" 2>&1)
    files=$(ls "${job}/replies" | tr '\n' ' ')
    late=$(cd "${app}" && timeout 4 node cli/vellum.ts wait "${job}" 2>/dev/null)
    gone=$(cd "${app}" && node cli/vellum.ts replies "${job}" --ask ask-2)
    [ "${now} ${all}" = '1 4' ] && [ "${files}" = 'round-2.jsonl round-3.jsonl ' ] && [[ "${kept}" == *'round 2 stays: '* ]] \
      && [[ "${late}" == *'said in round two'*'said in round three'* ]] && [[ "${gone}" == 'ask-2, round 1, cleared'* ]] && [ "$(api '[.asks[] | select(.state == "open" and (.isMoved | not))] | length')" = 0 ] \
      && pass 'finished rounds: replies shows round 3 alone, clear bins round 1 and keeps round 2 by name, the next wait prints both, no old ask opens again' \
      || fail 'finished rounds' "shown ${now} of ${all}, files ${files}, clear «${kept}», ask-2 «${gone}», wait «$(tr '\n' ' ' <<< "${late}" | cut -c1-200)»"

    agent-browser close >/dev/null 2>&1
    echo "ftr: $((checks - fails)) ✅ · ${fails} 🐞"
    exit $((fails > 0))
    ;;

  essentials)
    port=${2:?port}
    shift 2
    run="${HOME}/frame/home/.claude/plugin-x/skills/drive-browser/essentials/run.sh"
    status=0
    n=0
    for path in "${@:-/speak/ask/2}"; do
      # a fresh browser per view: the second view in a reused session carries the first one's focus and frames
      n=$((n + 1))
      # the allows and their reasons: SKILL.md, «look»
      # and fresh per run: a reused session keeps the console errors of the last one
      session="${AGENT_BROWSER_SESSION}-essentials-$$-${n}"
      out=$(AGENT_BROWSER_SESSION="${session}" "${run}" "http://localhost:${port}${path}" --wait 'li a' \
        --allow 'covered=use T1 .* covered by|^… [0-9]+ more$' \
        --allow 'tab=«loupe»: jumps back up and left from' \
        --allow 'tab=button «use T1 .*: jumps back up.* from button «use T1' \
        --allow 'covered=^a «comment [0-9]+: .* covered by (?!a «comment |button[^ ]* «use )' \
        --allow 'axe=target-size' 2>&1) || status=1
      AGENT_BROWSER_SESSION="${session}" agent-browser close >/dev/null 2>&1
      # the summary line, plus what a red view names
      last=$(printf '%s\n' "${out}" | tail -1)
      echo "${last}"
      [[ "${last}" == 🔴* ]] && printf '%s\n' "${out}" | grep -E '^  |onsole' | cut -c1-400 | head -6
    done
    exit "${status}"
    ;;

  probe)
    port=${2:?port}
    agent-browser set viewport 1440 900 >/dev/null
    agent-browser open "http://localhost:${port}${4:-/}" >/dev/null
    sleep 2.5
    js "${3:?probe name}"
    agent-browser screenshot "${TMPDIR:-/tmp}/vellum-probe.png" >/dev/null
    echo "shot: ${TMPDIR:-/tmp}/vellum-probe.png"
    ;;

  broken)
    port=${2:?port}
    job=${3:?job}
    keep="$(dirname "${job}")/asks.keep"
    cp -p "${job}/asks.json" "${keep}"
    # whatever happens below, the job gets its own asks.json back
    trap 'cat "${keep}" > "${job}/asks.json"; agent-browser close >/dev/null 2>&1' EXIT
    agent-browser set viewport 1440 900 >/dev/null
    agent-browser open "http://localhost:${port}/$(basename "${job}")" >/dev/null
    agent-browser wait 'aside li' >/dev/null
    printf '{broken' > "${job}/asks.json"
    held=$(agent-browser wait --text 'showing the last good version' --timeout 12000 >/dev/null 2>&1 && echo banner || echo 'no banner')
    held="${held}, $(agent-browser get count 'aside li') asks"
    agent-browser open "http://localhost:${port}/$(basename "${job}")" >/dev/null
    shown=$(agent-browser wait --text 'vellum cannot read the job' --timeout 12000 >/dev/null 2>&1 && echo alert || echo 'no alert')
    cat "${keep}" > "${job}/asks.json"
    back=$(agent-browser wait 'aside li' --timeout 8000 >/dev/null 2>&1 && echo asks || echo 'no asks')
    same=$(cmp -s "${keep}" "${job}/asks.json" && echo same || echo differs)
    [ "${held} · ${shown} · ${back} · ${same}" = 'banner, 3 asks · alert · asks · same' ] \
      && pass 'a broken asks.json: an open page keeps its 3 asks under a banner, a cold one says «vellum cannot read the job», and the asks come back once the file is restored byte for byte' \
      || fail 'a broken asks.json' "${held} · ${shown} · ${back} · the file ${same}"
    exit $((fails > 0))
    ;;

  parallel)
    port=${2:?port}
    job=${3:?job}
    n=${4:-8}
    [[ "${n}" =~ ^[1-9][0-9]*$ ]] || { echo "kit: n is a count, not «${n}»" >&2; exit 2; }
    tag="parallel-$$"
    codes=$(for i in $(seq 1 "${n}"); do
      curl -s -o /dev/null -w '%{http_code}\n' -X POST "localhost:${port}/api/jobs/speak/answer" -H 'content-type: application/json' \
        -d "{\"id\":\"ask-1\",\"pick\":null,\"note\":\"${tag} ${i}\"}" &
    done; wait)
    ok=$(printf '%s\n' "${codes}" | grep -c '^200$')
    landed=$(jq -s --arg tag "${tag}" '[.[] | select(.kind == "answer").note | select(startswith($tag))] | unique | length' "${job}/replies/round-1.jsonl")
    [ "${ok}" = "${n}" ] && [ "${landed}" = "${n}" ] \
      && pass "parallel POSTs: ${n} notes posted at once, all ${n} in the log" \
      || fail 'parallel POSTs' "${ok} of ${n} answered 200, ${landed} of ${n} in the log"
    exit $((fails > 0))
    ;;

  typed)
    port=${2:?port}
    job=${3:?job}
    pid=${4:?pid}
    url="http://localhost:${port}"
    line='textarea[aria-label^="add a note"]'
    held() { agent-browser get value "${line}" 2>/dev/null; }
    notes() { jq -r 'select(.kind == "answer").note' "${job}/replies/round-1.jsonl" 2>/dev/null | grep -cx "$1"; }
    panel() { agent-browser get text aside | tr -s '\n ' ' '; }
    open() {
      agent-browser open "${url}/speak/ask/$1" >/dev/null
      agent-browser wait "${line}" >/dev/null
      sleep 0.5
    }
    agent-browser close >/dev/null 2>&1
    agent-browser set viewport 1440 900 >/dev/null

    # 🧭 typed words — a reload keeps them in the line
    open 1
    agent-browser focus "${line}" >/dev/null
    agent-browser keyboard type 'over a reload' >/dev/null
    agent-browser reload >/dev/null
    agent-browser wait "${line}" >/dev/null
    [ "$(held)" = 'over a reload' ] && pass 'typed words: a reload keeps them in the line' || fail 'typed words, a reload' "«$(held)»"

    # another ask, with no blur: the words wait in their own line, and the list says so
    go '/speak/ask/2'
    sleep 0.6
    empty="«$(held)»"; listed=$(panel)
    go '/speak/ask/1'
    sleep 0.6
    [ "${empty}" = '«»' ] && [[ "${listed}" == *'words, not ticked'* ]] && [ "$(held)" = 'over a reload' ] && [ ! -s "${job}/replies/round-1.jsonl" ] \
      && pass 'typed words: another ask and back: they stand in their own line, the list says «words, not ticked», the file has no line' \
      || fail 'typed words, another ask' "ask-2 ${empty}, back «$(held)», «${listed}», $(cat "${job}/replies/round-1.jsonl" 2>/dev/null)"
    go '/speak/ask/2'
    sleep 0.6

    # a press on the empty desk
    agent-browser focus "${line}" >/dev/null
    agent-browser keyboard type 'then the desk' >/dev/null
    agent-browser mouse move 6 890 >/dev/null
    agent-browser mouse down >/dev/null
    agent-browser mouse up >/dev/null
    sleep 1
    agent-browser reload >/dev/null
    agent-browser wait "${line}" >/dev/null
    sleep 0.5
    two=$(held); go '/speak/ask/1'; sleep 0.6; one=$(held); go '/speak/ask/2'; sleep 0.6
    [ "${two}" = 'then the desk' ] && [ "${one}" = 'over a reload' ] && [ ! -s "${job}/replies/round-1.jsonl" ] \
      && pass 'typed words: a press on the desk and a reload leave both lines as they were, and the file has no line' \
      || fail 'typed words, the desk' "ask-2 «${two}», ask-1 «${one}», $(cat "${job}/replies/round-1.jsonl" 2>/dev/null)"

    # Enter leads on to the next ask, and a digit the same hand still types picks nothing there
    agent-browser focus "${line}" >/dev/null
    agent-browser keyboard type ', an answer' >/dev/null
    agent-browser eval "$(cat "${kit}/probes/enter-in-line.js"); window.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }));" >/dev/null
    sleep 1
    [[ "$(agent-browser get url)" == */speak/ask/1 ]] && [ "$(api '[.asks[] | [.state, .answer.pick]] | .[0:2] | tojson')" = '[["open",null],["answered",null]]' ] && [ "$(wc -l < "${job}/replies/round-1.jsonl" | tr -d ' ')" = 1 ] && grep -q 'then the desk' "${job}/replies/round-1.jsonl" \
      && pass 'typed words: Enter answers with the note, one line in the file, and opens the next ask, and a digit typed right after it picks nothing' \
      || fail 'typed words, Enter' "$(agent-browser get url), $(api '[.asks[] | [.state, .answer.pick]] | tojson')"
    go '/speak/ask/2'
    agent-browser focus "${line}" >/dev/null
    agent-browser keyboard type '2 more' >/dev/null

    # the server dies: the save says so, the words stay, also on another ask and after the restart
    kill "${pid}"
    while lsof -nP -iTCP:"${port}" -sTCP:LISTEN >/dev/null; do sleep 0.2; done
    agent-browser eval "$(cat "${kit}/probes/enter-in-line.js")" >/dev/null
    sleep 1.5
    said=$(panel)
    go '/speak/ask/1'
    marked=$(panel)
    key 2
    sleep 0.6
    waiting=$(panel)
    go '/speak/ask/2'
    dead="«$(held)» $(panel)"
    cd "${app}" || exit 2
    VELLUM_JOBS="$(dirname "${job}")" PORT="${port}" timeout 3600 node server/main.ts > "${job}/../dev.log" 2>&1 &
    pid=$!
    for _ in $(seq 1 60); do curl -sf "localhost:${port}/api/jobs/speak" >/dev/null && break; sleep 0.25; done
    # the page that stood open all the while hears the new server, with no reload
    agent-browser eval '(() => { window.__sameTab = true; return 1; })()' >/dev/null
    jq '.asks[0].question = "said after the restart?"' "${job}/asks.json" > "${job}/asks.next" && mv "${job}/asks.next" "${job}/asks.json"
    agent-browser wait --text 'said after the restart?' --timeout 8000 >/dev/null 2>&1 && heard=yes || heard=no
    [ "${heard}" = yes ] && [ "$(agent-browser eval 'window.__sameTab === true')" = true ] \
      && pass 'a restarted server: the open page shows the next change by itself' \
      || fail 'a restarted server' "heard ${heard}, same tab $(agent-browser eval 'window.__sameTab === true')"
    sleep 1.5
    open 2
    [[ "${said}" == *'1 of yours not saved vellum'"'"'s server is gone'* ]] && [[ "${marked}" == *'your answer is not saved'* ]] \
      && [[ "${dead}" == '«» '*'2 more'*'not saved yet'* ]] && [ -z "$(held)" ] && [ "$(notes '2 more')" = 1 ] && [ "$(api '.asks[1].state')" = answered ] \
      && pass 'typed words: with the server dead the save says so, the list marks the ask, the words stand under the ask as not saved, and the tick lands by itself, once, after the restart' \
      || fail 'typed words, a dead server' "said «$(grep -o 'not saved[^.]*' <<< "${said}" | head -1)», then «$(grep -o '.\{30\}not saved.\{20\}' <<< "${dead}" | tr '\n' ' ')», $(notes '2 more') on file, ask-2 $(api '.asks[1].state')"
    [[ "${waiting}" == *'2 of yours not saved vellum'"'"'s server is gone'* ]] \
      && pass 'a pick with the server dead: the page counts it as not saved' \
      || fail 'a pick with the server dead' "$(grep -o '[^.]*saved[^.]*' <<< "${waiting}" | head -2 | tr '\n' ' ')"
    agent-browser focus "${line}" >/dev/null
    agent-browser keyboard type 'left over' >/dev/null

    # a new round gives the id to another question: the old words are not its own
    jq '.round = 2 | .asks[1].question = "another question?"' "${job}/asks.json" > "${job}/asks.next" && mv "${job}/asks.next" "${job}/asks.json"
    agent-browser wait --text 'another question?' >/dev/null
    sleep 0.6
    [ -z "$(held)" ] && [[ "$(panel)" == *'the question is gone from this round'*'left over'* ]] \
      && pass 'typed words: a reused id shows an empty line, and the old words sit apart with their question' \
      || fail 'typed words, a reused id' "line «$(held)»"
    agent-browser close >/dev/null 2>&1
    echo "typed: $((checks - fails)) ✅ · ${fails} 🐞 · pid=${pid}"
    exit $((fails > 0))
    ;;

  ticks)
    port=${2:?port}
    job=${3:?job}
    url="http://localhost:${port}"
    log=$(mktemp)
    # three asks more, pinned in Main: a long question, one with no options, a plain pick
    jq '.asks += [
      {board: "Main.dc.html", id: "ask-4", kind: "pick", options: ["yes", "no"], question: (([range(60)] | map("word\(.)") | join(" ")) + " LASTWORD")},
      {board: "Main.dc.html", id: "ask-5", kind: "open", question: "what else?"},
      {board: "Main.dc.html", id: "ask-6", kind: "pick", options: ["left", "right"], recommend: 1, question: "which side?"}]' "${job}/asks.json" > "${job}/asks.next" && mv "${job}/asks.next" "${job}/asks.json"
    sed -i '' 's/ id="ask-1"/&><i id="ask-4"><\/i><i id="ask-5"><\/i><i id="ask-6"><\/i/' "${job}/boards/Main.dc.html"
    said() { api ".asks[] | select(.id == \"ask-$1\") | [.state, .answer.picked, .answer.youDecide] | tojson"; }
    sends() { jq -s '[.[] | select(.kind == "sent")] | length' "${job}/replies/round-1.jsonl"; }
    bar() { agent-browser get text 'aside output' | tr '\n' ' '; }
    press() { key "$1"; sleep 0.5; }
    # the tick: its words, whether it takes a press, and why not
    tick() { js tick; }
    # a real mouse press on the tick, held for that many seconds
    hold() {
      # shellcheck disable=SC2046 # two numbers
      agent-browser mouse move $(js tick-at) >/dev/null
      agent-browser mouse down >/dev/null
      sleep "$1"
      agent-browser mouse up >/dev/null
      sleep 0.7
    }
    (cd "${app}" && exec timeout 120 node cli/vellum.ts wait "${job}" > "${log}" 2>&1) &
    waiter=$!
    agent-browser close >/dev/null 2>&1
    agent-browser set viewport 1440 900 >/dev/null
    agent-browser open "${url}/speak/ask/1" >/dev/null
    agent-browser wait 'aside form button' >/dev/null
    sleep 1

    off=$(tick)
    press 1; one=$(said 1); press 1; none=$(said 1); press 1; press 2; two=$(said 1)
    [ "${one}" = '["open","keep the dark footer",false]' ] && [ "${none}" = '["open",null,false]' ] && [ "${two}" = '["open","put the strip on the page",false]' ] && [ "$(sends)" = 0 ] \
      && pass '5a a pick: 1 picks, 1 again unpicks, 2 moves it; the ask stays open, nothing is sent' \
      || fail '5a a pick' "${one} ${none} ${two}"

    # a tick opens the next ask, so the ticked one is opened again to read it
    hold 0.02; go '/speak/ask/1'; sleep 0.4; ticked="$(said 1) $(tick)"; hold 0.02; unticked=$(said 1); press Enter; again=$(said 1)
    [[ "${off}" == 'tick, off, nothing to tick yet'* ]] && [ "${ticked}" = '["answered","put the strip on the page",false] ready, on, ' ] \
      && [ "${unticked}" = "${two}" ] && [[ "${again}" == '["answered"'* ]] && [ "$(sends)" = 0 ] \
      && pass '5b the tick: off with nothing said, and says why; a press reads «ready», again keeps the pick, Enter ticks, nothing is sent' \
      || fail '5b the tick' "«${off}» → ${ticked} → ${unticked} → ${again}, sent $(sends)"

    # ask-6 recommends option 2: read a moment too early, the Enter would tick that, or ask-5
    go '/speak/ask/5'
    node "${kit}/probes/keys-busy.mjs" "$(agent-browser get cdp-url)" "${port}" 300 j 2 1 Enter
    sleep 1; fast="$(said 6) $(said 5)"; go '/speak/ask/6'; press 1
    [ "${fast}" = '["answered","left",false] ["open",null,null]' ] \
      && pass '5b fast keys: j, 2, 1, Enter, all before the page draws once, tick option 1 of the next ask and nothing else' \
      || fail '5b fast keys' "ask-6 and ask-5: ${fast}"

    go '/speak/ask/1'; hold 0.55; late="$(said 1) $(sends)"
    go '/speak/ask/2'; press 0; press Enter
    go '/speak/ask/6'; press 1; six=$(bar)
    go '/speak/ask/4'; press 2; hold 1.4
    [ "${late}" = "${again} 0" ] && [ "$(sends)" = 1 ] && [ "$(said 6)" = '["open","left",false]' ] && sleep 0.5 \
      && grep -q 'handed over (send to designer): 3 answers' "${log}" && grep -q 'ask-2@1: you decide — ' "${log}" && grep -q 'ask-4@1: «no» — ' "${log}" \
      && pass '5c a hold: let go late it does nothing; held to its end it sends that ask and the two ready ones, «you decide» in those words; the open ones stay' \
      || fail '5c a hold' "late ${late}, sent $(sends), ask-6 $(said 6), $(tr '\n' ' ' < "${log}" | cut -c1-240)"

    go '/speak/ask/5'
    agent-browser focus 'aside textarea' >/dev/null
    agent-browser keyboard type 'fine' >/dev/null
    agent-browser eval "$(cat "${kit}/probes/enter-in-line.js")" >/dev/null
    sleep 0.7
    go '/speak/ask/6'; last=$(tick)
    # a second tab typed under ask-5 and has not left its line
    agent-browser eval "$(cat "${kit}/probes/other-tab.js")" >/dev/null
    sleep 0.4
    hold 0.02; kept="$(sends) $(bar)"
    go '/speak/ask/5'; press Enter
    [[ "${six}" == *'2 of 5 ready, 1 picked, not ticked'* ]] && [ "${last}" = 'send the round, on, ' ] \
      && [[ "${kept}" == '1 '*'not ticked: your words on ask-5'* ]] && [ "$(sends)" = 2 ] && sleep 0.5 && grep -q 'note: half a thought' "${log}" \
      && pass '5d the last tick: it says so first; words half typed in a second tab keep the round here, as they are, and the bar names the ask; then one block goes' \
      || fail '5d the last tick' "bar «${six}», tick «${last}», then «${kept}», sent $(sends)"

    agent-browser open "${url}/speak/ask/5" >/dev/null
    agent-browser wait 'aside form button' >/dev/null
    sleep 0.6
    stands=$(tick); hold 0.02; back=$(bar); hold 0.02
    [ "${stands}" = 'sent, on, ' ] && [[ "${back}" == *'1 taken back, not sent'* ]] && [[ "$(bar)" == *'the designer has it since '* ]] && [ "$(sends)" = 2 ] \
      && pass '5h a reload keeps the tick; an answer the designer has, unticked, reads «1 taken back, not sent», and ticked again unchanged nothing is told' \
      || fail '5h a reload, an answer taken back' "«${stands}», «${back}», «$(bar)», sent $(sends)"

    whole=''
    for width in 1440 390; do
      agent-browser set viewport "${width}" 900 >/dev/null
      sleep 0.3
      whole="${whole}$(js whole) "
    done
    [ "${whole}" = 'whole whole ' ] && pass '5e a long question: every word shows at 1440 and 390' || fail '5e a long question' "${whole}"
    kill "${waiter}" 2>/dev/null
    agent-browser close >/dev/null 2>&1
    echo "ticks: $((checks - fails)) ✅ · ${fails} 🐞"
    exit $((fails > 0))
    ;;

  settled | asking | comments | comment-pictures | presses | pins | long | bar | links | way | line | undo | edit | full | words | locked | two-hands | told | agents | sitting | still | first-pick | texts)
    port=${2:?port}
    probe=$1
    more=("${@:3}")
    part() {
      # one that died left its browser open, with his words in it
      AGENT_BROWSER_SESSION="verify-vellum-$2" agent-browser close >/dev/null 2>&1 || true
      started=$("$0" start "$2") || { echo "🐞 $1 — ${started}"; return 1; }
      read -r job _ pid <<<"$(sed -E 's/(job|port|pid)=//g' <<<"${started}")"
      said=$(VELLUM_URL="http://localhost:$2" timeout 170 node "${kit}/probes/${probe}.mjs" "$1" "$2" "${job}" "${pid}" "verify-vellum-$2" ${more[@]+"${more[@]}"} 2>&1)
      code=$?
      printf '%s\n' "${said}"
      again=$(grep -oE 'pid=[0-9]+$' <<<"${said}" | cut -d= -f2)
      "$0" stop "${again:-${pid}}" "${job}" >/dev/null
      return "${code}"
    }
    case "${probe}" in asking) parts=(job canvas) ;; comments) parts=(talk boards) ;; comment-pictures) parts=(line lost late) ;; presses) parts=(gone hung) ;; way) parts=(asks comments) ;; locked) parts=(tells takes leaves rings) ;; sitting) parts=(sitting); [ -z "${3:-}" ] || parts+=(build) ;; two-hands) parts=(tick tabs lines others later) ;; told) parts=(heard away hands tabs back) ;; edit) parts=(given late) ;; full) parts=(tabs disk late) ;; *) parts=(all) ;; esac
    runs=()
    for index in "${!parts[@]}"; do part "${parts[${index}]}" $((port + index)) & runs+=($!); done
    for run in "${runs[@]}"; do wait "${run}" || fails=1; done
    exit "${fails}"
    ;;

  canvas)
    port=${2:?port}
    (cd "${app}" && node scripts/page-build.ts --if-stale >/dev/null) || { echo 'kit: the page does not build' >&2; exit 1; }
    runs=()
    for run in "cli ${port}" "page $((port + 1)) look" "page $((port + 2)) git" 'kills 10' "words $((port + 3))" "comments $((port + 5))" "talk $((port + 6))" "boards $((port + 7))" "pictures $((port + 9))" "awake $((port + 10))" "gone $((port + 11))" "levels $((port + 12))" "about $((port + 13))" "keys $((port + 14)) two" "keys $((port + 15)) moves" "keys $((port + 17)) frame" "edits $((port + 16))"; do
      read -ra args <<<"${run}"
      timeout 170 node "${kit}/probes/canvas-${args[0]}.mjs" "${args[@]:1}" & runs+=($!)
    done
    for run in "${runs[@]}"; do wait "${run}" || fails=1; done
    # it times each picture, and fourteen browsers beside it are not what he has
    timeout 170 node "${kit}/probes/canvas-draw.mjs" "$((port + 4))" || fails=1
    exit "${fails}"
    ;;

  hand)
    port=${2:?port}
    (cd "${app}" && node scripts/page-build.ts --if-stale >/dev/null) || { echo 'kit: the page does not build' >&2; exit 1; }
    runs=()
    # a browser and a server each: more than eight at once slow each other down, and fill the mac
    in_turn() { while [ "$(jobs -rp | wc -l)" -ge 8 ]; do sleep 0.2; done; }
    for part in moves beside ends keys order; do
      in_turn; timeout 170 node "${kit}/probes/canvas-hand.mjs" $((port + ${#runs[@]})) "${part}" & runs+=($!)
    done
    for part in waits long; do
      in_turn; timeout 170 node "${kit}/probes/canvas-held.mjs" $((port + ${#runs[@]})) "${part}" & runs+=($!)
    done
    for part in near far stops; do
      in_turn; timeout 170 node "${kit}/probes/canvas-size.mjs" $((port + ${#runs[@]})) "${part}" & runs+=($!)
    done
    for part in first spot row strays held over looks; do
      in_turn; timeout 170 node "${kit}/probes/canvas-tools.mjs" $((port + ${#runs[@]})) "${part}" & runs+=($!)
    done
    for part in old meanwhile lost refused; do
      in_turn; timeout 170 node "${kit}/probes/canvas-typed.mjs" $((port + ${#runs[@]})) "${part}" & runs+=($!)
    done
    for part in drawn none lost page; do
      in_turn; timeout 170 node "${kit}/probes/canvas-arrow.mjs" $((port + ${#runs[@]})) "${part}" & runs+=($!)
    done
    for part in places others drawn keys kinds; do
      in_turn; timeout 170 node "${kit}/probes/canvas-ends.mjs" $((port + ${#runs[@]})) "${part}" & runs+=($!)
    done
    for part in rows around grounds levels worn sizes meanwhile; do
      in_turn; timeout 170 node "${kit}/probes/canvas-panel.mjs" $((port + ${#runs[@]})) "${part}" & runs+=($!)
    done
    for part in round covers long; do
      in_turn; timeout 170 node "${kit}/probes/canvas-round.mjs" $((port + ${#runs[@]})) "${part}" & runs+=($!)
    done
    for part in beside paste cut drag; do
      in_turn; timeout 170 node "${kit}/probes/canvas-copies.mjs" $((port + ${#runs[@]})) "${part}" & runs+=($!)
    done
    for part in hand frame several; do
      in_turn; timeout 170 node "${kit}/probes/canvas-modes.mjs" $((port + ${#runs[@]})) "${part}" & runs+=($!)
    done
    in_turn; timeout 170 node "${kit}/probes/canvas-after.mjs" $((port + ${#runs[@]})) & runs+=($!)
    in_turn; timeout 170 node "${kit}/probes/canvas-new.mjs" $((port + ${#runs[@]})) & runs+=($!)
    in_turn; timeout 170 node "${kit}/probes/canvas-into.mjs" $((port + ${#runs[@]})) & runs+=($!)
    in_turn; timeout 170 node "${kit}/probes/canvas-sheet.mjs" $((port + ${#runs[@]})) & runs+=($!)
    in_turn; timeout 170 node "${kit}/probes/canvas-back.mjs" $((port + ${#runs[@]})) & runs+=($!)
    in_turn; timeout 170 node "${kit}/probes/canvas-beside.mjs" $((port + ${#runs[@]})) & runs+=($!)
    in_turn; timeout 170 node "${kit}/probes/canvas-called.mjs" $((port + ${#runs[@]})) & runs+=($!)
    in_turn; timeout 170 node "${kit}/probes/canvas-seen.mjs" $((port + ${#runs[@]})) & runs+=($!)
    for run in "${runs[@]}"; do wait "${run}" || fails=1; done
    exit "${fails}"
    ;;

  theme)
    port=${2:?port}
    (cd "${app}" && node scripts/page-build.ts --if-stale >/dev/null) || { echo 'kit: the page does not build' >&2; exit 1; }
    timeout 170 node "${kit}/probes/theme.mjs" "${port}"
    ;;

  loads)
    port=${2:?port}
    shift 2
    # the first path opens cold, the rest are in-page moves: a board must survive both
    [ $# -gt 0 ] || set -- /speak /speak/ask/1
    visited="$*"
    agent-browser set viewport 1440 900 >/dev/null
    # the page holds still — the loads and the mounted frames read the same twice, 1 s apart, 15 s at most —
    # before each move and before the count: boards mount in waves, and a reload comes after the first render
    steady() {
      local before="" now
      for _ in $(seq 1 15); do
        sleep 1
        now="$(js loads) | $(js frames)"
        [ "${now}" = "${before}" ] && [[ "${now}" != *'| 0 frames'* ]] && break
        before=${now}
      done
      counts=${now%% | *}
    }
    agent-browser open "http://localhost:${port}$1" >/dev/null
    steady
    shift
    for path in "$@"; do
      go "${path}"
      steady
    done
    [[ "${counts}" == *' boards' && "${counts}" != '0 boards' ]] \
      && pass "iframe loads: ${counts} over ${visited}, each loaded once" \
      || fail 'iframe loads' "${counts}"
    exit $((fails > 0))
    ;;

  boards)
    port=${2:?port}
    agent-browser set viewport 1440 900 >/dev/null
    agent-browser open "http://localhost:${port}/$(api .name)" >/dev/null
    agent-browser wait 'aside li' >/dev/null
    while read -r path name; do
      go "${path}"
      framed=$(js framed)
      [[ "${framed}" == "whole ${name} "* ]] && pass "${path}" || fail "${path}" "${framed}"
    done < <(api '.name as $job | .boards[] | "/\($job)/board/\(.name | @uri) \(.name)"')
    [ "${checks}" -gt 0 ] || fail 'the variant path list' "the job on :${port} lists no boards"
    echo "boards: $((checks - fails)) ✅ · ${fails} 🐞"
    exit $((fails > 0))
    ;;

  server)
    port=${2:?port}
    if lsof -nP -iTCP:"${port}" -sTCP:LISTEN >/dev/null; then echo "kit: port ${port} is taken" >&2; exit 2; fi
    [ -d "${app}/fixtures/speak/boards" ] || (cd "${app}" && node scripts/loupe-fixture.ts >/dev/null)
    unset VELLUM_URL VELLUM_JOBS
    export PORT="${port}"
    root=$(mktemp -d)
    for name in cv 'my speak'; do rsync -a --exclude replies "${app}/fixtures/speak/" "${root}/${name}/"; done
    vellum() { (cd "${app}" && node cli/vellum.ts "$@"); }
    listener() { lsof -nP -iTCP:"${port}" -sTCP:LISTEN -t | sort -u; }

    # 🧭 nobody starts the server — a worktree with no jobs folder reads any job and writes nothing
    if [ -f "${app}/../../.git" ]; then
      mkdir "${root}/cv/replies"
      echo '{"ask":"ask-1","at":"2026-10-02T12:00:00.000Z","author":"dima","id":"a","kind":"answer","note":"","pick":null,"question":"","ready":true,"rev":"a","round":1,"youDecide":true}' > "${root}/cv/replies/round-1.jsonl"
      before=$(ls -A "${root}/cv"; shasum "${root}/cv/asks.json")
      read=$(vellum replies "${root}/cv" 2>/dev/null)
      vellum round "${root}/cv" >/dev/null 2>&1; code=$?
      [[ "${read}" == *'ask-1, round 1'* ]] && [ "${code}" != 0 ] && [ -z "$(listener)" ] && [ "${before}" = "$(ls -A "${root}/cv"; shasum "${root}/cv/asks.json")" ] \
        && pass 'no jobs folder: replies reads a job, round is refused, and nothing is written or started' \
        || fail 'no jobs folder' "exit ${code}, listener «$(listener)», «${read}», now $(ls -A "${root}/cv" | tr '\n' ' ')"
      trash "${root}/cv/replies"
    fi

    # two commands at once on two jobs, the server down
    export VELLUM_JOBS="${root}"
    vellum round "${root}/cv" > "${root}/one" 2>/dev/null &
    first=$!
    vellum round "${root}/my speak" > "${root}/two" 2>/dev/null
    wait "${first}"
    [ "$(listener | wc -l | tr -d ' ')" = 1 ] && [ "$(jq -s -c 'map(.pushed)' "${root}/cv/asks.json" "${root}/my speak/asks.json")" = '[1,1]' ] \
      && grep -q "/cv/ask/1" "${root}/one" && grep -q "/my%20speak/ask/1" "${root}/two" \
      && pass 'two commands at once: one server, each round in its own job' \
      || fail 'two commands at once' "$(listener | wc -l) servers, «$(cat "${root}/one")», «$(cat "${root}/two")»"

    # 🧭 the list of jobs
    agent-browser close >/dev/null 2>&1
    agent-browser set viewport 1440 900 >/dev/null
    agent-browser open "http://localhost:${port}/cv/ask/1" >/dev/null
    agent-browser wait '[data-ring="ask-1"]' >/dev/null
    line='textarea[aria-label^="add a note"]'
    agent-browser focus "${line}" >/dev/null
    agent-browser keyboard type 'left by the logo' >/dev/null
    go '/'
    agent-browser wait 'main li a' >/dev/null
    names=$(agent-browser eval '[...document.querySelectorAll("main li a")].map((a) => a.textContent.trim()).sort().join()' | tr -d '"')
    [ "${names}" = 'cv,my speak' ] && [ "$(title)" = vellum ] && [ "$(js favicon)" != 2 ] \
      && pass 'the list of jobs: both by name, and the tab drops the count of the job before' \
      || fail 'the list of jobs' "«${names}», title «$(title)», favicon «$(js favicon)»"
    go '/cv/ask/1'
    agent-browser wait "${line}" >/dev/null
    [ "$(agent-browser get value "${line}")" = 'left by the logo' ] && ! grep -q 'left by the logo' "${root}/cv/replies/round-1.jsonl" 2>/dev/null \
      && pass 'typed words: the list of jobs and back: they stand in the line, and the file has none of them' \
      || fail 'typed words, the list of jobs' "«$(agent-browser get value "${line}")», $(cat "${root}/cv/replies/round-1.jsonl")"
    go '/'
    agent-browser wait 'main li a' >/dev/null
    agent-browser find text 'my speak' click >/dev/null
    agent-browser wait --text 'loupe' >/dev/null; sleep 1
    [ "$(title)" = '(2) my speak · vellum' ] && pass 'a job with a space in its name opens from the list' || fail 'a job with a space' "title «$(title)»"

    # 🧭 the open count — a tab in the background has no channel, and asks by itself
    agent-browser eval '(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); return 1; })()' >/dev/null
    sleep 1
    curl -sf -X POST "localhost:${port}/api/jobs/my%20speak/answer" -H 'content-type: application/json' -d '{"id":"ask-1","isReady":true,"pick":0,"note":""}' >/dev/null
    sleep 2; soon=$(title); sleep 15
    [ "${soon}" = '(2) my speak · vellum' ] && [ "$(title)" = '(1) my speak · vellum' ] \
      && pass 'a tab that says it is hidden: it asks by itself, and its count follows within 15 s' \
      || fail 'a tab in the background' "after 2 s «${soon}», after 17 s «$(title)»"

    # a job that goes away and comes back is heard again
    agent-browser eval '(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); return 1; })()' >/dev/null
    sleep 1
    mv "${root}/my speak" "${root}/away"; sleep 3; away=$(title)
    mv "${root}/away" "${root}/my speak"; sleep 4; back=$(title)
    curl -sf -X POST "localhost:${port}/api/jobs/my%20speak/reopen" -H 'content-type: application/json' -d '{"id":"ask-1"}' >/dev/null; sleep 1
    [ "${away}" = vellum ] && [ "${back}" = '(1) my speak · vellum' ] && [ "$(title)" = '(2) my speak · vellum' ] && pass 'a job folder that goes away and comes back: the open page hears it again' \
      || fail 'a job folder that came back' "titles «${away}», «${back}», «$(title)»"
    agent-browser close >/dev/null 2>&1

    # older code: named, and left running
    kill "$(listener)"
    while [ -n "$(listener)" ]; do sleep 0.2; done
    ROOT="${root}" node -e 'require("node:http").createServer((q, r) => r.end(JSON.stringify({ app: "vellum", code: "old", jobs: process.env.ROOT, pid: process.pid, started: "" }))).listen(process.env.PORT, "localhost")' &
    old=$!
    until [ -n "$(listener)" ]; do sleep 0.1; done
    said=$(vellum mark "${root}/cv" ask-1 seen 2>&1)
    [[ "${said}" == *'runs older code than this checkout'* ]] && [ "$(listener)" = "${old}" ] \
      && pass 'older code: the command says so by name and restarts nothing' || fail 'older code' "«${said}», listener $(listener)"
    kill "${old}"
    trash "${root}"
    echo "server: $((checks - fails)) ✅ · ${fails} 🐞"
    [ "${fails}" = 0 ] || exit 1
    ;;

  stop)
    # a start that failed prints no job: its words must not name what goes to the trash
    [[ "${2:?pid}" =~ ^[0-9]+$ && "${3:?job}" == /*/tmp.*/speak ]] || { echo "kit: stop wants the pid and the job that start printed" >&2; exit 2; }
    kill "${2}" 2>/dev/null
    trash "$(dirname "${3}")"
    echo "stopped ${2}, trashed $(dirname "${3}")"
    ;;

  red-anchors)
    node "$(dirname "$0")/probes/red-anchors.mjs"
    ;;

  *)
    awk 'NR > 1 && !/^#/ { exit } NR > 1' "$0"
    exit 2
    ;;
esac
