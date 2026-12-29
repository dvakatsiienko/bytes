#!/usr/bin/env bash
# kit.sh <verb> — vellum's verify steps. What each one checks stands in SKILL.md beside this file, and nowhere else.
#   start                       a private copy of fixtures/speak and a server on it; prints `design=<dir> port=<port> pid=<pid>`
#   walk <port> <design>           every FTR.md line on that server and design
#   broken <port> <design> · ticks <port> <design> · parallel <port> <design> [n] · typed <port> <design> <pid>
#                               on that same server; typed stops it and prints the pid of its own
#   essentials <port> [/path…] · probe <port> <name> [/path] · loads <port> [/path…] · screens <port>
#   stop <pid> <design>            ends that server and trashes the copy
#   agents, asking, bar, chat, comment-pictures, comments, design-cards, edit, first-pick, full, line, links, locked, long, notes, numbers, pins, presses, rows, server,
#   settled, still, tie, told, two-hands, undo, way, words, sitting [old app] [design]
#                               on servers of their own
#   blueprint, hand, head, over, theme   the drawings, and what is on every page, in throwaway repos
#   red-anchors                 is each line a `red:` names still in the code; no server
# A verb with no <port> takes a hundred ports no other run has; one with it wants the port `start` printed.
# The checks print `✅` or `🐞` and exit 1 on any 🐞. Run from anywhere inside a checkout. Nothing here writes the studio design or fixtures/speak itself.
set -uo pipefail

app=$(git rev-parse --show-toplevel)/apps/vellum
kit=$(cd "$(dirname "$0")" && pwd)
# a run builds the page, and the server dima uses hands that very folder out
live=$(lsof -nP -t -iTCP:"${KIT_LIVE_PORT:-5181}" -sTCP:LISTEN 2>/dev/null | head -1)
if [ -n "${live}" ] && [ "${1:-}" != red-anchors ] && lsof -a -p "${live}" -d cwd -Fn | grep -qxF "n${app}"; then
  echo "kit: dima's page on ${KIT_LIVE_PORT:-5181} is served from this checkout, and a run would build it anew under him: run it from your own tree (~/projects/bytes/.claude/worktrees/…)" >&2
  exit 2
fi
# a hundred ports no other run has: the claim is a link that names this run, and goes with it; the one of `start` names its design and goes
# with `stop`, or once it is older than the server may be: `typed` has that server away for a while
claims="${HOME}/.local/state/vellum/kit-ports"
claim() {
  local base
  mkdir -p "${claims}"
  find "${claims}" -type l -mmin +90 -delete
  for base in $(seq 20000 100 44900); do
    ln -sn $$ "${claims}/${base}" 2>/dev/null || continue
    if lsof -nP -iTCP:"${base}-$((base + 99))" -sTCP:LISTEN >/dev/null; then rm "${claims}/${base}"; continue; fi
    # another run may have swept an old claim a moment after this one took its place
    [ "$(readlink "${claims}/${base}")" = $$ ] || continue
    trap 'rm "'"${claims}/${base}"'"' EXIT
    claimed=${base}
    return
  done
  echo 'kit: no free ports' >&2
  exit 2
}
case "${1:-}" in
  '' | walk | essentials | probe | broken | parallel | typed | ticks | loads | screens | stop | red-anchors) ;;
  *) [[ "${2:-}" =~ ^[0-9]+$ ]] || { claim; set -- "$1" "${claimed}" "${@:2}"; } ;;
esac
# the command talks to the kit's own server, and starts none
case "${2:-}" in '' | *[!0-9]*) ;; *) export VELLUM_URL="http://localhost:${2}" ;; esac
# a browser per port, so runs on different ports go side by side
export AGENT_BROWSER_SESSION="${AGENT_BROWSER_SESSION:-verify-vellum-${2:-}}"
# a browser per port would pile up
case "${1:-}" in probe | loads | screens) trap 'agent-browser close >/dev/null 2>&1' EXIT ;; esac
fails=0

checks=0
pass() { echo "✅ $1"; checks=$((checks + 1)); }
fail() { echo "🐞 $1 — $2"; fails=$((fails + 1)); checks=$((checks + 1)); }
js() { agent-browser eval "$(cat "${kit}/probes/$1.js")" | tr -d '\\' | sed -e 's/^"//' -e 's/"$//'; }
in_screen() { node "${kit}/probes/in-screen.mjs" "$1"; }
key() { agent-browser eval "(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: '$1' })); return 1; })()" >/dev/null; }
# an in-page move, the way a link click makes one: pushState, then the popstate the route store hears
go() { agent-browser eval "(() => { history.pushState(null, '', '$1'); dispatchEvent(new PopStateEvent('popstate')); return 1; })()" >/dev/null; sleep 1; }
page() { (cd "${app}" && node scripts/page-build.ts --if-stale >/dev/null) || { echo 'kit: the page does not build' >&2; exit 1; }; }
# a line of stdin is a check of the drawings and its part: each on a port of its own from <port> up, at most <most> at once
side_by_side() {
  local count=0 run
  while read -ra run; do
    while [ "$(jobs -rp | wc -l)" -ge "$1" ]; do sleep 0.2; done
    timeout 170 node "${kit}/probes/blueprint-${run[0]}.mjs" $((port + count)) ${run[@]+"${run[@]:1}"} </dev/null & runs+=($!)
    count=$((count + 1))
  done
}
all_ended() { for run in "${runs[@]}"; do wait "${run}" || fails=1; done; }
api() { curl -s "localhost:${port}/api/designs/speak" | jq -r "$1"; }
post() { curl -s -X POST "localhost:${port}/api/designs/speak/$1" -H 'content-type: application/json' -d "$2" >/dev/null; }
title() { agent-browser get title; }
# hands over what is ticked, as his button does; that button, pressed; is it there
call() { post send "{\"key\":\"$1\"}"; }
wake() { agent-browser click '[data-wake]' >/dev/null; }
wakes() { agent-browser get count '[data-wake]'; }
# words typed in the line, which is then left: they stay in it
note() { agent-browser eval "(() => { const i = document.querySelector('textarea[aria-label^=\"add a note\"]'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(i, '$1'); i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); i.blur(); return 1; })()" >/dev/null; sleep 0.6; }

case "${1:-}" in
  start)
    port=$2
    if lsof -nP -iTCP:"${port}" -sTCP:LISTEN >/dev/null; then echo "kit: port ${port} is taken" >&2; exit 2; fi
    [ -f "${app}/.runtime/dc-runtime.js" ] || { echo "kit: no .runtime/dc-runtime.js — bun run worktree:seed copies it from the main checkout; AGENTS.md: the runtime" >&2; exit 2; }
    (cd "${app}" && node scripts/lens-fixture.ts --if-missing >/dev/null) || exit 2
    design=$(mktemp -d)/speak
    rsync -a --exclude replies "${app}/fixtures/speak/" "${design}/"
    cd "${app}" || exit 2
    node scripts/page-build.ts --if-stale >/dev/null || { echo "kit: the page does not build" >&2; exit 1; }
    VELLUM_DESIGNS="$(dirname "${design}")" PORT="${port}" timeout 3600 node server/main.ts > "${design}/../dev.log" 2>&1 &
    pid=$!
    for _ in $(seq 1 60); do curl -sf "localhost:${port}/api/designs/speak" >/dev/null && break; sleep 0.25; done
    curl -sf "localhost:${port}/api/designs/speak" >/dev/null || { echo "kit: the server did not answer — ${design}/../dev.log" >&2; exit 1; }
    if [ -n "${claimed:-}" ]; then ln -sfn "${design}" "${claims}/${claimed}"; trap - EXIT; fi
    echo "design=${design} port=${port} pid=${pid}"
    ;;

  walk)
    port=${2:?port}
    design=${3:?design}
    url="http://localhost:${port}"
    agent-browser close >/dev/null 2>&1
    agent-browser set viewport 1440 900 >/dev/null

    # 🧭 the open count — before anything is answered
    # a cold load of the decision path: a fresh tab straight onto /speak/decision/2
    agent-browser open "${url}/speak/decision/2" >/dev/null
    agent-browser wait '[data-ring="ask-2"]' >/dev/null
    sleep 1.5
    js kept >/dev/null
    # the fixture holds 3 decisions; ask-3's spot is gone, so it is locked and left out of every count
    [ "$(title)" = '(2) speak · vellum' ] && [ "$(js favicon)" = 2 ] \
      && pass 'the open count: 2 live open decisions (the moved one locked) → (2) speak · vellum, favicon 2' \
      || fail 'the open count' "title «$(title)», favicon «$(js favicon)»"

    # 🧭 one link per round — first, while every decision is open
    first=$(cd "${app}" && node cli/vellum.ts round "${design}" 2>/dev/null)
    second=$(cd "${app}" && node cli/vellum.ts round "${design}" 2>&1 | tail -1)
    code=$?
    [ "$(printf '%s\n' "${first}" | wc -l | tr -d ' ')" = 1 ] && [[ "${first}" == *"2 decisions → http://localhost:${port}/speak/decision/1"* ]] && [ "${code}" = 1 ] \
      && pass "one link per round: «${first}», a second call refused" \
      || fail 'one link per round' "first «${first}», second «${second}» (exit ${code})"
    # the numbers it wrote, against the screens the design was copied from; round 3 below puts lost ones back
    numbers=$(node "${kit}/probes/hidden-numbers.mjs" "${design}/screens" "${app}/fixtures/speak/screens")

    # 🧭 a deep link opens a decision at its pin — at the framed zoom, then 0.37 and 2.0
    ring=$(in_screen ring)
    for target in 0.37 2.0; do
      node "${kit}/probes/pinch.mjs" "$(agent-browser get cdp-url)" "${port}" "${target}" >/dev/null
      sleep 0.6
      ring="${ring} | $(in_screen ring)"
    done
    worst=$(printf '%s' "${ring}" | grep -oE 'delta=[0-9.]+' | cut -d= -f2 | sort -n | tail -1)
    scales=$(printf '%s' "${ring}" | grep -oE 'scale=[0-9.]+' | cut -d= -f2 | tr '\n' ' ')
    awk "BEGIN{exit !(${worst:-99} <= 2)}" \
      && pass "a deep link opens a decision at its pin: ring within ${worst} px at zoom ${scales}(chrome)" \
      || fail 'a deep link opens a decision at its pin' "${ring}"

    # the ring follows its pin when the screen's own layout moves, long after the load
    before=$(in_screen push)
    ring=$(in_screen ring)
    delta=$(grep -oE 'delta=[0-9.]+' <<< "${ring}" | cut -d= -f2)
    [ "${before}" = 'pushed 60' ] && awk "BEGIN{exit !(${delta:-99} <= 2)}" \
      && pass "the ring follows its pin: 60 px down in a slow second inside the screen, ring within ${delta} px" \
      || fail 'the ring follows its pin' "${before}, ${ring}"

    # 🧭 a moved target says so
    go '/speak/decision/3'
    sleep 0.6
    moved=$(js framed)
    spot=$(agent-browser get text aside | grep -o 'its spot is gone' | wc -l | tr -d ' ')
    [ "${spot}" = 2 ] && [ "${moved}" = 'whole admin-900 no-ring' ] \
      && pass 'a moved target says so, on its row and open: «its spot is gone», the whole screen framed, no ring' \
      || fail 'a moved target says so' "${spot} times, ${moved}"

    # 🧭 picking and ticking — Enter takes the recommendation and ticks it, 2 picks option 2, Enter ticks that
    go '/speak/decision/1'
    # Enter on a focused link follows the link and answers nothing
    sent=$(js enter-on-link)
    sleep 1
    early=$(api '[.decisions[] | select(.answer) | .id] | tojson')
    agent-browser eval '(() => { document.activeElement?.blur(); return 1; })()' >/dev/null
    key Enter
    sleep 1
    go '/speak/decision/2'
    key 2
    sleep 1
    open=$(api '.decisions[1].state')
    key Enter
    sleep 1
    picks="$(api '[.decisions[0,1].answer.pick] | tojson') rev $(jq -r 'select(.kind == "answer").rev | length' "${design}/replies/round-1.jsonl" | sort -u | tr '\n' ' ')"
    [ "${sent}" = 'sent from the ask-2 link' ] && [ "${early}" = '[]' ] && [ "${picks}" = '[0,1] rev 8 ' ] && [ "${open}" = open ] && [ "$(agent-browser get text aside | grep -cx sent)" -ge 2 ] && ! agent-browser get text aside | grep -qx read \
      && pass 'answering a decision: Enter → option 1, 2 → option 2 and still open until Enter ticks it, each with a screen revision and «sent»; Enter on a link answers nothing' \
      || fail 'answering a decision' "Enter on a link: «${sent}» → ${early}, answers ${picks}, before the tick «${open}»"

    call kit-first

    # 🧭 a decision's question is text — plain, selectable, outside every link
    question=$(js question)
    [ "${question}" = 'plain, 1 jump links' ] \
      && pass 'the question is text: plain and selectable; a click on the head folds, the screen line is the one jump' \
      || fail 'the question is text' "${question}"

    # 🧭 notes — words he left in the line are in no file; two notes an older build saved with no tick stand in the line again
    lines=$(wc -l < "${design}/replies/round-1.jsonl")
    note 'only typed'
    [ "$(wc -l < "${design}/replies/round-1.jsonl")" = "${lines}" ] && [ "$(agent-browser get value 'aside textarea')" = 'only typed' ] \
      && pass 'notes: words he leaves in the line stay there, and the file gains no line' \
      || fail 'notes, left in the line' "«$(agent-browser get value 'aside textarea')», $(tail -1 "${design}/replies/round-1.jsonl")"
    note ''
    post answer '{"id":"ask-2","pick":null,"note":"first note"}'
    post answer '{"id":"ask-2","pick":null,"note":"second note"}'
    sleep 1
    thread=$(api '.decisions[1].answer | [.pick, [.notes[].text], (.notes | all(.at | length > 0))] | tojson')
    shown=$(agent-browser get value 'aside textarea' | tr '\n' ' ')
    [ "${thread}" = '[1,["first note","second note"],true]' ] && [[ "${shown}" == *'first note'*'second note'* ]] \
      && pass 'notes: two notes saved with no tick keep the pick (option 2) and stand in the line, oldest first' \
      || fail 'notes' "answers ${thread}, line «${shown}»"

    # 🧭 a decision's life is visible — a mark means the version handed over, so one over notes he ticked since is refused
    key Enter
    sleep 1
    refused=$(cd "${app}" && node cli/vellum.ts mark "${design}" ask-2 seen 2>&1)
    covered=$(agent-browser get text '[data-open]' | grep -qx read && echo 1 || echo 0)
    call kit-second
    sleep 0.5
    (cd "${app}" && node cli/vellum.ts mark "${design}" ask-2 seen >/dev/null)
    sleep 1
    seen=$(agent-browser get text '[data-open]' | grep -qx read && echo 1 || echo 0)
    (cd "${app}" && node cli/vellum.ts mark "${design}" ask-2 applied v1.20 >/dev/null)
    sleep 1
    href=$(js applied)
    [ "${covered}" = 0 ] && [[ "${refused}" == *'decision-2 not marked: dima changed it since'* ]] && [ "${seen}" = 1 ] && [ "${href}" = '/speak/screen/admin-1728' ] \
      && pass "a decision's life is visible: a mark is refused over a note ticked since; once handed over, read, then applied in v1.20 → ${href}" \
      || fail "a decision's life is visible" "first mark «${refused}», read ${seen}, applied link «${href}»"

    # 🧭 a moved target says so — the moved decision is locked: a key picks nothing, its options are off, its line writes a comment
    go '/speak/decision/3'
    key 1
    sleep 1.2
    locked=$(agent-browser eval "(() => { const row = document.querySelector('[data-decision][data-open]'); const options = [...row.querySelectorAll('button[aria-pressed]')]; return [options.length > 0 && options.every((b) => b.disabled), !row.querySelector('form button') && !!row.querySelector('textarea[aria-label^=answer]'), !row.textContent.includes('reopen')].join(' '); })()" | tr -d '"')
    picked=$(api '.decisions[2].answer // null | tojson')
    status=$(curl -s -o /dev/null -w '%{http_code}' -X POST "${url}/api/designs/speak/answer" -H 'content-type: application/json' -d '{"id":"ask-3","pick":0,"note":""}')
    [ "${locked}" = 'true true true' ] && [ "${picked}" = null ] && [ "${status}" = 400 ] \
      && pass 'a moved decision is locked: 1 picks nothing, the options are off, no tick or reopen, its line writes a comment, and the api answers 400' \
      || fail 'a moved decision is locked' "ui «${locked}», on file ${picked}, api ${status}"

    # 🧭 the open count — gone once every live decision is answered
    [ "$(title)" = 'speak · vellum' ] && [ "$(js favicon)" = 0 ] \
      && pass 'the open count: every live decision answered → speak · vellum, no favicon count' \
      || fail 'the open count, all answered' "title «$(title)», favicon «$(js favicon)»"

    # 🧭 only nearby screens are live
    go '/speak/screen/admin-chain-of-one'
    sleep 0.8
    near=$(js frames)
    live=$(printf '%s' "${near}" | cut -d' ' -f1)
    [ "${live}" -ge 1 ] && [ "${live}" -lt 25 ] \
      && pass "only nearby screens are live: ${near} of 25 when one screen is framed" \
      || fail 'only nearby screens are live' "${near}"

    # 🧭 a click on the minimap goes there — at two zooms, with a still hand and a shaking one; a drag still pans
    map=$(node "${kit}/probes/minimap.mjs" "$(agent-browser get cdp-url)" "${port}")
    go '/speak'
    map="${map} | $(node "${kit}/probes/minimap.mjs" "$(agent-browser get cdp-url)" "${port}")"
    miss=$(grep -oE 'worst=[0-9.]+' <<< "${map}" | cut -d= -f2 | sort -n | tail -1)
    dragged=$(grep -oE 'drag=[0-9. -]+' <<< "${map}" | sed 's/drag=//' | tr ' ' '\n' | awk 'NF && ($1 < 0.8 || $1 > 1.2) { bad = 1 } END { print bad ? "off" : "right" }')
    awk "BEGIN{exit !(${miss:-99} <= 5)}" && [ "${dragged}" = right ] && [ "$(grep -o 'zoom kept' <<< "${map}" | wc -l | tr -d ' ')" = 2 ] \
      && pass "a click on the minimap goes there: ${map}" \
      || fail 'a click on the minimap' "${map}"
    go '/speak/screen/admin-chain-of-one'

    # 🧭 a screen made interactive
    agent-browser click '[data-screen="admin-chain-of-one"] button' >/dev/null
    sleep 0.4
    on=$(js live)
    in_screen esc >/dev/null
    sleep 0.4
    off=$(js live)
    [ "${on}" = 'auto' ] && [ "${off}" = 'none' ] \
      && pass 'a screen made interactive: a click → it takes the pointer; Esc inside it → panning' \
      || fail 'a screen made interactive' "after click «${on}», after Esc «${off}»"

    # 🧭 a screen's own links stay inside it — the comp's logo points at «/», vellum itself
    agent-browser click '[data-screen="admin-chain-of-one"] button' >/dev/null
    sleep 0.4
    clicked=$(in_screen link)
    in_screen esc >/dev/null
    [[ "${clicked}" == clicked*', every frame on its screen, kept' ]] \
      && pass "a screen's own links stay inside it: ${clicked}" \
      || fail "a screen's own links stay inside it" "${clicked}"

    # 🧭 a deep link opens a decision at its pin — moving between decisions and screens never reloads the page
    [ "$(js kept)" = kept ] \
      && pass 'moving between decisions and screens: one page marker held across every move of the walk' \
      || fail 'moving between decisions and screens' 'the page reloaded'

    # 🧭 a deep link opens a decision at its pin — a path naming a design that is not there says so, over the list of designs
    agent-browser open "${url}/nope/decision/1" >/dev/null
    agent-browser wait 'main li a' >/dev/null
    other=$(agent-browser eval "(() => document.querySelector('[role=alert]')?.textContent.trim() + ' ' + [...document.querySelectorAll('main li a')].map((a) => a.pathname).join(' '))()" | tr -d '"')
    agent-browser click 'main li a' >/dev/null
    agent-browser wait 'aside li' >/dev/null
    [ "${other}" = 'no design named «nope» /speak' ] && [ "$(agent-browser get url)" = "${url}/speak" ] \
      && pass 'a design that is not there: /nope/decision/1 says so over the list of designs, and a click opens /speak' \
      || fail 'a design that is not there' "${other}, then $(agent-browser get url)"

    # 🧭 a screen reached by Tab comes into view — admin · 900 sits half under the panel at 1280
    agent-browser set viewport 1280 800 >/dev/null
    agent-browser open "${url}/speak/decision/2" >/dev/null
    agent-browser wait '[data-ring="ask-2"]' >/dev/null
    sleep 1
    tabs=$(node "${kit}/probes/tab.mjs" "$(agent-browser get cdp-url)" "${port}" '[data-screen="admin-900"] button')
    sleep 0.6
    seen=$(js onscreen)
    agent-browser set viewport 1440 900 >/dev/null
    [ "${seen}" = 'whole admin-900' ] \
      && pass "a screen reached by Tab comes into view: admin · 900 whole in the window after ${tabs} Tabs at 1280" \
      || fail 'a screen reached by Tab comes into view' "after ${tabs} Tabs: ${seen}"

    # 🧭 a tick wakes nobody — nothing on both answers, one block when he presses the button
    # the handovers made while no wait ran come first, each once
    log=$(mktemp)
    behind=$(jq -s '[.[] | select(.kind == "sent")] | length' "${design}/replies/round-1.jsonl")
    (cd "${app}" && exec timeout 60 node cli/vellum.ts wait "${design}" >> "${log}" 2>&1) &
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
    post answer '{"id":"ask-2","isReady":true,"pick":0,"note":""}'
    sleep 2.5
    early=$(grep -c 'handed over' "${log}")
    start=$(date +%s)
    wake
    while [ $(($(date +%s) - start)) -lt 5 ] && ! grep -q 'handed over' "${log}"; do sleep 0.2; done
    woke=$(($(date +%s) - start))
    [ "${early}" = 0 ] && grep -q 'handed over (send to designer): 2 answers' "${log}" && grep -q 'decision-1@2: «keep the dark footer» — ' "${log}" && grep -q 'note: kit probe' "${log}" \
      && pass "a tick wakes nobody: nothing on the last one either, one block of 2 answers ${woke} s after his press" \
      || fail 'a tick wakes nobody' "early ${early}: $(tr '\n' ' ' < "${log}" | cut -c1-240)"

    # 🧭 a new session — one line of what the last one was given, never all of it again
    kill "${waiter}" 2>/dev/null
    sleep 0.3
    : > "${log}.new"
    (cd "${app}" && exec timeout 60 node cli/vellum.ts wait "${design}" >> "${log}.new" 2>&1) &
    waiter=$!
    sleep 2
    left=$(grep 'given before, not applied or answered yet: decision-1@2, decision-2@3 — ' "${log}.new")
    [ -n "${left}" ] && ! grep -q 'handed over' "${log}.new" && (cd "${app}" && eval "node cli/vellum.ts ${left##*bun run vellum }") 2>/dev/null | grep -q 'kit probe' \
      && pass 'a wait of a new session: one line names what was given and not applied, and its call prints it' \
      || fail 'a wait of a new session' "$(tr '\n' ' ' < "${log}.new" | cut -c1-400)"
    kill "${waiter}" 2>/dev/null
    (cd "${app}" && exec timeout 60 node cli/vellum.ts wait "${design}" >> "${log}" 2>&1) &
    waiter=$!
    sleep 1.5

    # 🧭 the designer marks many — the line the block ends on, run as it stands, with an id that is not there
    read=$(api '[.decisions[0,1].state] | tojson')
    line=$(grep -oE 'mark .* applied VERSION' "${log}" | tail -1)
    many=$(cd "${app}" && eval "node cli/vellum.ts ${line/ applied VERSION/ ask-9 applied v1.20}" 2>&1)
    states=$(api '[.decisions[0,1].state] | tojson')
    [ "${read}" = '["read","read"]' ] && [ "${states}" = '["applied","applied"]' ] && [[ "${many}" == *'decision-1@2, decision-2@3 applied in v1.20'*'decision-9 not marked: there is no such decision'* ]] \
      && pass 'printed is read, with no command; the line wait printed marks both applied by version, an unknown id is named' \
      || fail 'marks in one call' "«${line}», read ${read} → ${states}, «${many}»"

    # 🧭 an answer taken back — the button tells it, and a note with no tick is told nowhere
    agent-browser open "${url}/speak" >/dev/null
    agent-browser wait 'aside li' >/dev/null
    sleep 0.6
    waited="$(grep -c 'handed over' "${log}") $(wakes)"
    post reopen '{"id":"ask-1"}'
    agent-browser wait '[data-wake]' >/dev/null
    wake
    sent=$(date +%s)
    while [ $(($(date +%s) - sent)) -lt 5 ] && ! grep -q 'decision-1@3: taken back' "${log}"; do sleep 0.2; done
    post answer '{"id":"ask-1","pick":null,"note":"after the handover"}'
    sleep 2
    after="$(grep -c 'handed over' "${log}") $(wakes)"
    [ "${waited}" = '1 0' ] && grep -q 'handed over (send to designer): 0 answers, 1 still open' "${log}" && grep -q 'decision-1@3: taken back' "${log}" && ! grep -q 'note: after the handover' "${log}" && [ "${after}" = '2 0' ] \
      && pass 'an answer taken back: the button is there for it and tells it as one block, then is gone; a note with no tick brings no button and is told nowhere' \
      || fail 'an answer taken back' "before ${waited}, after ${after}, log $(tr '\n' ' ' < "${log}" | cut -c1-200)"

    # ticked again, and handed over once more
    post answer '{"id":"ask-1","isReady":true,"pick":null,"note":""}'
    call kit-third

    # 🧭 a tick wakes nobody — a handover that lands while decisions.json is half-written prints once the file mends
    cp "${design}/decisions.json" "${design}/decisions.good"
    printf '{broken' > "${design}/decisions.json"
    jq -c 'select(.kind == "answer" and .decision == "ask-2") | .id = "kit-late"' "${design}/replies/round-1.jsonl" | tail -1 > "${design}/late"
    echo '{"at":"2026-12-22T12:00:00.000Z","author":"dima","by":"send to designer","handover":"kit-late","id":"kit-late-sent","kind":"sent","replies":["kit-late"],"round":1}' >> "${design}/late"
    cat "${design}/late" >> "${design}/replies/round-1.jsonl"
    sleep 1.5
    mv "${design}/decisions.good" "${design}/decisions.json"
    mended=$(date +%s)
    while [ $(($(date +%s) - mended)) -lt 5 ] && [ "$(grep -c 'handed over' "${log}")" -lt 4 ]; do sleep 0.2; done
    [ "$(grep -c 'handed over' "${log}")" = 4 ] \
      && pass 'the designer wakes after a half-written decisions.json: the handover prints once the file mends' \
      || fail 'a handover during a half-written decisions.json' "$(tr '\n' ' ' < "${log}" | cut -c1-240)"

    # 🧭 what dima said, found again — every version of one decision, and a note by one of its words
    versions=$(cd "${app}" && node cli/vellum.ts replies "${design}" --decision ask-1)
    found=$(cd "${app}" && node cli/vellum.ts replies "${design}" --search 'FIRST note')
    [ "$(grep -cE '^  [0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}  ' <<< "${versions}")" = 6 ] && grep -q reopened <<< "${versions}" \
      && [ "$(grep -c '^decision-' <<< "${found}")" = 1 ] && [[ "${found}" == decision-2* ]] \
      && pass 'vellum replies: decision-1 with its 6 lines and times, the reopen among them; --search finds a note of decision-2' \
      || fail 'vellum replies' "$(tr '\n' ' ' <<< "${versions}" | cut -c1-240) · found $(head -1 <<< "${found}")"

    # 🧭 finished rounds are cleared — rounds 1 to 3; round 2's handover is one no wait printed
    round() {
      jq --argjson n "$1" '.round = $n | .decisions += [{screen: "Main.dc.html", id: "ask-1\($n)", kind: "pick", options: ["yes", "no"], question: "kit round \($n)?"}]' "${design}/decisions.json" > "${design}/decisions.next" && mv "${design}/decisions.next" "${design}/decisions.json"
      sed -i '' "s/ id=\"ask-1\"/&><i id=\"ask-1$1\"><\/i/" "${design}/screens/Main.dc.html"
      (cd "${app}" && node cli/vellum.ts round "${design}" >/dev/null)
    }
    round 2
    kill "${waiter}" 2>/dev/null
    post answer '{"id":"ask-12","isReady":true,"pick":0,"note":"said in round two"}'
    call kit-two
    cp "${design}/screens/admin-900.dc.html" "${design}/numbered"
    node "${kit}/probes/hidden-numbers.mjs" "${design}/screens" strip admin-900.dc.html
    lost=$(grep -c data-vellum "${design}/screens/admin-900.dc.html")
    round 3
    back=$(cmp "${design}/numbered" "${design}/screens/admin-900.dc.html" 2>&1 && echo same)
    [[ "${numbers}" == *' screens, '* ]] && [ "${lost} ${back}" = '0 same' ] \
      && pass "hidden numbers: ${numbers}, each once in its file and nothing else changed; a screen that lost them all has the same ones after the next round" \
      || fail 'hidden numbers' "${numbers}; after the loss ${lost} left, then «${back}»"
    post answer '{"id":"ask-13","isReady":true,"pick":1,"note":"said in round three"}'
    call kit-three
    now=$(cd "${app}" && node cli/vellum.ts replies "${design}" | grep -c '^decision-')
    all=$(cd "${app}" && node cli/vellum.ts replies "${design}" --all | grep -c '^decision-')
    kept=$(cd "${app}" && node cli/vellum.ts clear "${design}" 2>&1)
    files=$(ls "${design}/replies" | tr '\n' ' ')
    late=$(cd "${app}" && timeout 4 node cli/vellum.ts wait "${design}" 2>/dev/null)
    gone=$(cd "${app}" && node cli/vellum.ts replies "${design}" --decision ask-2)
    [ "${now} ${all}" = '1 4' ] && [ "${files}" = 'round-2.jsonl round-3.jsonl ' ] && [[ "${kept}" == *'round 2 stays: '* ]] \
      && [[ "${late}" == *'said in round two'*'said in round three'* ]] && [[ "${gone}" == 'decision-2, round 1, cleared'* ]] && [ "$(api '[.decisions[] | select(.state == "open" and (.isMoved | not))] | length')" = 0 ] \
      && pass 'finished rounds: replies shows round 3 alone, clear bins round 1 and keeps round 2 by name, the next wait prints both, no old decision opens again' \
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
    for path in "${@:-/speak/decision/2}"; do
      # a fresh browser per view: the second view in a reused session carries the first one's focus and frames
      n=$((n + 1))
      # the allows and their reasons: SKILL.md, «look»
      # and fresh per run: a reused session keeps the console errors of the last one
      session="${AGENT_BROWSER_SESSION}-essentials-$$-${n}"
      out=$(AGENT_BROWSER_SESSION="${session}" "${run}" "http://localhost:${port}${path}" --wait 'li a' \
        --allow 'covered=use T1 .* covered by|^… [0-9]+ more$' \
        --allow 'tab=button «use T1 .*: jumps back up.* from button «use T1' \
        --allow 'covered=^a «comment [0-9]+: .* covered by (?!a «comment |button[^ ]* «use )' \
        --allow 'tab=a «(waits for you|sent|read|built|decision-[0-9]+|comment [0-9]+|#?[0-9]+).*: no visible focus ring' \
        --allow 'truncation=^span .* cut with no title$' \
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
    design=${3:?design}
    keep="$(dirname "${design}")/decisions.keep"
    cp -p "${design}/decisions.json" "${keep}"
    # whatever happens below, the design gets its own decisions.json back
    trap 'cat "${keep}" > "${design}/decisions.json"; agent-browser close >/dev/null 2>&1' EXIT
    agent-browser set viewport 1440 900 >/dev/null
    agent-browser open "http://localhost:${port}/$(basename "${design}")" >/dev/null
    agent-browser wait 'aside li' >/dev/null
    printf '{broken' > "${design}/decisions.json"
    held=$(agent-browser wait --text 'showing the last good version' --timeout 12000 >/dev/null 2>&1 && echo banner || echo 'no banner')
    held="${held}, $(agent-browser get count 'aside li') decisions, $(agent-browser get text '[role=alert]')"
    agent-browser open "http://localhost:${port}/$(basename "${design}")" >/dev/null
    shown=$(agent-browser wait --text 'vellum cannot read the design' --timeout 12000 >/dev/null 2>&1 && agent-browser get text '[role=alert] p' || echo 'no alert')
    cat "${keep}" > "${design}/decisions.json"
    back=$(agent-browser wait 'aside li' --timeout 8000 >/dev/null 2>&1 && echo decisions || echo 'no decisions')
    same=$(cmp -s "${keep}" "${design}/decisions.json" && echo same || echo differs)
    [ "${held} · ${shown} · ${back} · ${same}" = 'banner, 3 decisions, showing the last good version decisions.json: line 1 is no json · decisions.json: line 1 is no json · decisions · same' ] \
      && pass 'a broken decisions.json: an open page keeps its 3 decisions under a banner, a cold one says «vellum cannot read the design», both name the line, and the decisions come back once the file is restored byte for byte' \
      || fail 'a broken decisions.json' "${held} · ${shown} · ${back} · the file ${same}"
    exit $((fails > 0))
    ;;

  parallel)
    port=${2:?port}
    design=${3:?design}
    n=${4:-8}
    [[ "${n}" =~ ^[1-9][0-9]*$ ]] || { echo "kit: n is a count, not «${n}»" >&2; exit 2; }
    tag="parallel-$$"
    codes=$(for i in $(seq 1 "${n}"); do
      curl -s -o /dev/null -w '%{http_code}\n' -X POST "localhost:${port}/api/designs/speak/answer" -H 'content-type: application/json' \
        -d "{\"id\":\"ask-1\",\"pick\":null,\"note\":\"${tag} ${i}\"}" &
    done; wait)
    ok=$(printf '%s\n' "${codes}" | grep -c '^200$')
    landed=$(jq -s --arg tag "${tag}" '[.[] | select(.kind == "answer").note | select(startswith($tag))] | unique | length' "${design}/replies/round-1.jsonl")
    [ "${ok}" = "${n}" ] && [ "${landed}" = "${n}" ] \
      && pass "parallel POSTs: ${n} notes posted at once, all ${n} in the log" \
      || fail 'parallel POSTs' "${ok} of ${n} answered 200, ${landed} of ${n} in the log"
    exit $((fails > 0))
    ;;

  typed)
    port=${2:?port}
    design=${3:?design}
    pid=${4:?pid}
    url="http://localhost:${port}"
    line='textarea[aria-label^="add a note"]'
    held() { agent-browser get value "${line}" 2>/dev/null; }
    notes() { jq -r 'select(.kind == "answer").note' "${design}/replies/round-1.jsonl" 2>/dev/null | grep -cx "$1"; }
    panel() { agent-browser get text aside | tr -s '\n ' ' '; }
    open() {
      agent-browser open "${url}/speak/decision/$1" >/dev/null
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

    # another decision, with no blur: the words wait in their own line, and the list says so
    go '/speak/decision/2'
    sleep 0.6
    empty="«$(held)»"; listed=$(panel)
    go '/speak/decision/1'
    sleep 0.6
    [ "${empty}" = '«»' ] && [[ "${listed}" == *'words, not ticked'* ]] && [ "$(held)" = 'over a reload' ] && [ ! -s "${design}/replies/round-1.jsonl" ] \
      && pass 'typed words: another decision and back: they stand in their own line, the list says «words, not ticked», the file has no line' \
      || fail 'typed words, another decision' "ask-2 ${empty}, back «$(held)», «${listed}», $(cat "${design}/replies/round-1.jsonl" 2>/dev/null)"
    go '/speak/decision/2'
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
    two=$(held); go '/speak/decision/1'; sleep 0.6; one=$(held); go '/speak/decision/2'; sleep 0.6
    [ "${two}" = 'then the desk' ] && [ "${one}" = 'over a reload' ] && [ ! -s "${design}/replies/round-1.jsonl" ] \
      && pass 'typed words: a press on the desk and a reload leave both lines as they were, and the file has no line' \
      || fail 'typed words, the desk' "ask-2 «${two}», ask-1 «${one}», $(cat "${design}/replies/round-1.jsonl" 2>/dev/null)"

    # Enter leads on to the next decision, and a digit the same hand still types picks nothing there
    agent-browser focus "${line}" >/dev/null
    agent-browser keyboard type ', an answer' >/dev/null
    agent-browser eval "$(cat "${kit}/probes/enter-in-line.js"); window.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }));" >/dev/null
    sleep 1
    [[ "$(agent-browser get url)" == */speak/decision/1 ]] && [ "$(api '[.decisions[] | [.state, .answer.pick]] | .[0:2] | tojson')" = '[["open",null],["answered",null]]' ] && [ "$(wc -l < "${design}/replies/round-1.jsonl" | tr -d ' ')" = 1 ] && grep -q 'then the desk' "${design}/replies/round-1.jsonl" \
      && pass 'typed words: Enter answers with the note, one line in the file, and opens the next decision, and a digit typed right after it picks nothing' \
      || fail 'typed words, Enter' "$(agent-browser get url), $(api '[.decisions[] | [.state, .answer.pick]] | tojson')"
    go '/speak/decision/2'
    agent-browser focus "${line}" >/dev/null
    agent-browser keyboard type '2 more' >/dev/null

    # the server dies: the save says so, the words stay, also on another decision and after the restart
    kill "${pid}"
    while lsof -nP -iTCP:"${port}" -sTCP:LISTEN >/dev/null; do sleep 0.2; done
    agent-browser eval "$(cat "${kit}/probes/enter-in-line.js")" >/dev/null
    sleep 1.5
    said=$(panel)
    go '/speak/decision/1'
    marked=$(panel)
    key 2
    sleep 0.6
    waiting=$(panel)
    go '/speak/decision/2'
    dead="«$(held)» $(panel)"
    cd "${app}" || exit 2
    VELLUM_DESIGNS="$(dirname "${design}")" PORT="${port}" timeout 3600 node server/main.ts > "${design}/../dev.log" 2>&1 &
    pid=$!
    for _ in $(seq 1 60); do curl -sf "localhost:${port}/api/designs/speak" >/dev/null && break; sleep 0.25; done
    # the page that stood open all the while hears the new server, with no reload
    agent-browser eval '(() => { window.__sameTab = true; return 1; })()' >/dev/null
    jq '.decisions[0].question = "said after the restart?"' "${design}/decisions.json" > "${design}/decisions.next" && mv "${design}/decisions.next" "${design}/decisions.json"
    agent-browser wait --text 'said after the restart?' --timeout 8000 >/dev/null 2>&1 && heard=yes || heard=no
    [ "${heard}" = yes ] && [ "$(agent-browser eval 'window.__sameTab === true')" = true ] \
      && pass 'a restarted server: the open page shows the next change by itself' \
      || fail 'a restarted server' "heard ${heard}, same tab $(agent-browser eval 'window.__sameTab === true')"
    sleep 1.5
    open 2
    [[ "${said}" == *'1 of yours not saved the local server does not answer'* ]] && [[ "${marked}" == *'your answer is not saved'* ]] \
      && [[ "${dead}" == '«» '*'2 more'*'not saved yet'* ]] && [ -z "$(held)" ] && [ "$(notes '2 more')" = 1 ] && [ "$(api '.decisions[1].state')" = answered ] \
      && pass 'typed words: with the server dead the save says so, the list marks the decision, the words stand under the decision as not saved, and the tick lands by itself, once, after the restart' \
      || fail 'typed words, a dead server' "said «$(grep -o 'not saved[^.]*' <<< "${said}" | head -1)», then «$(grep -o '.\{30\}not saved.\{20\}' <<< "${dead}" | tr '\n' ' ')», $(notes '2 more') on file, ask-2 $(api '.decisions[1].state')"
    [[ "${waiting}" == *'2 of yours not saved the local server does not answer'* ]] \
      && pass 'a pick with the server dead: the page counts it as not saved' \
      || fail 'a pick with the server dead' "$(grep -o '[^.]*saved[^.]*' <<< "${waiting}" | head -2 | tr '\n' ' ')"
    agent-browser focus "${line}" >/dev/null
    agent-browser keyboard type 'left over' >/dev/null

    # a new round gives the id to another question: the old words are not its own
    jq '.round = 2 | .decisions[1].question = "another question?"' "${design}/decisions.json" > "${design}/decisions.next" && mv "${design}/decisions.next" "${design}/decisions.json"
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
    design=${3:?design}
    url="http://localhost:${port}"
    log=$(mktemp)
    # three decisions more, pinned in Main: a long question, one with no options, a plain pick
    jq '.decisions += [
      {screen: "Main.dc.html", id: "ask-4", kind: "pick", options: ["yes", "no"], question: (([range(60)] | map("word\(.)") | join(" ")) + " LASTWORD")},
      {screen: "Main.dc.html", id: "ask-5", kind: "open", question: "what else?"},
      {screen: "Main.dc.html", id: "ask-6", kind: "pick", options: ["left", "right"], recommend: 1, question: "which side?"}]' "${design}/decisions.json" > "${design}/decisions.next" && mv "${design}/decisions.next" "${design}/decisions.json"
    sed -i '' 's/ id="ask-1"/&><i id="ask-4"><\/i><i id="ask-5"><\/i><i id="ask-6"><\/i/' "${design}/screens/Main.dc.html"
    said() { api ".decisions[] | select(.id == \"ask-$1\") | [.state, .answer.picked, .answer.youDecide] | tojson"; }
    sends() { jq -s '[.[] | select(.kind == "sent")] | length' "${design}/replies/round-1.jsonl"; }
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
    (cd "${app}" && exec timeout 120 node cli/vellum.ts wait "${design}" > "${log}" 2>&1) &
    waiter=$!
    agent-browser close >/dev/null 2>&1
    agent-browser set viewport 1440 900 >/dev/null
    agent-browser open "${url}/speak/decision/1" >/dev/null
    agent-browser wait 'aside form button' >/dev/null
    sleep 1

    off=$(tick)
    press 1; one=$(said 1); press 1; none=$(said 1); press 1; press 2; two=$(said 1)
    [ "${one}" = '["open","keep the dark footer",false]' ] && [ "${none}" = '["open",null,false]' ] && [ "${two}" = '["open","put the strip on the page",false]' ] && [ "$(sends)" = 0 ] \
      && pass '5a a pick: 1 picks, 1 again unpicks, 2 moves it; the decision stays open, nothing is sent' \
      || fail '5a a pick' "${one} ${none} ${two}"

    # a tick opens the next decision, so the ticked one is opened again to read it
    hold 0.02; go '/speak/decision/1'; sleep 0.4; ticked="$(said 1) $(tick)"; hold 0.02; unticked=$(said 1); press Enter; again=$(said 1)
    [ "${off}" = 'tick, off' ] && [ "${ticked}" = '["answered","put the strip on the page",false] tick pressed, on' ] \
      && [ "${unticked}" = "${two}" ] && [[ "${again}" == '["answered"'* ]] && [ "$(sends)" = 0 ] \
      && pass '5b the tick: off with nothing said; a press leaves it pressed in, again keeps the pick, Enter ticks, and nobody is woken' \
      || fail '5b the tick' "«${off}» → ${ticked} → ${unticked} → ${again}, sent $(sends)"

    # ask-6 recommends option 2: read a moment too early, the Enter would tick that, or ask-5
    go '/speak/decision/5'
    node "${kit}/probes/keys-busy.mjs" "$(agent-browser get cdp-url)" "${port}" 300 j 2 1 Enter
    sleep 1; fast="$(said 6) $(said 5)"; go '/speak/decision/6'; press 1
    [ "${fast}" = '["answered","left",false] ["open",null,null]' ] \
      && pass '5b fast keys: j, 2, 1, Enter, all before the page draws once, tick option 1 of the next decision and nothing else' \
      || fail '5b fast keys' "ask-6 and ask-5: ${fast}"

    go '/speak/decision/1'; hold 0.55; late="$(said 1) $(sends)"
    go '/speak/decision/2'; press 0; press Enter
    go '/speak/decision/6'; press 1; six=$(bar)
    go '/speak/decision/4'; press 2; hold 1.4
    [ "${late}" = "${again} 0" ] && [ "$(sends)" = 1 ] && [ "$(said 6)" = '["open","left",false]' ] && sleep 0.5 \
      && grep -q 'handed over (send to designer): 3 answers' "${log}" && grep -q 'decision-2@1: you decide — ' "${log}" && grep -q 'decision-4@1: «no» — ' "${log}" \
      && pass '5c a hold: let go late it does nothing; held to its end it ticks and wakes for that decision and the two ticked before, «you decide» in those words; the open ones stay' \
      || fail '5c a hold' "late ${late}, sent $(sends), ask-6 $(said 6), $(tr '\n' ' ' < "${log}" | cut -c1-240)"

    go '/speak/decision/5'
    agent-browser focus 'aside textarea' >/dev/null
    agent-browser keyboard type 'fine' >/dev/null
    agent-browser eval "$(cat "${kit}/probes/enter-in-line.js")" >/dev/null
    sleep 0.7
    go '/speak/decision/6'; last=$(tick)
    # a second tab typed under ask-5 and has not left its line
    agent-browser eval "$(cat "${kit}/probes/other-tab.js")" >/dev/null
    sleep 0.4
    hold 0.02; kept="$(sends) $(bar)"
    go '/speak/decision/5'; press Enter; all="$(sends) $(wakes)"; wake; sleep 1
    [[ "${six}" == '3 wait for you '* ]] && [ "${last}" = 'tick, on' ] \
      && [ "${kept// /}" = 1 ] && [ "${all}" = '1 1' ] && [ "$(sends) $(wakes)" = '2 0' ] && grep -q 'note: half a thought' "${log}" \
      && pass '5d the last tick: a tick like each before it, and it wakes nobody, the one with words of a second tab neither; then his press hands all of it over in one block' \
      || fail '5d the last tick' "bar «${six}», tick «${last}», then «${kept}», all ticked ${all}, sent $(sends), button $(wakes)"

    agent-browser open "${url}/speak/decision/5" >/dev/null
    agent-browser wait 'aside form button' >/dev/null
    sleep 0.6
    stands="$(tick) $(wakes)"; hold 0.02; back="$(bar)$(wakes)"; hold 0.02
    [ "${stands}" = 'tick pressed, on 0' ] && [ "${back}" = '1 waits for you 1' ] && [ "$(bar)$(wakes)" = ' 0' ] && [ "$(sends)" = 2 ] \
      && pass '5h a reload keeps the tick; an answer the designer has, unticked, waits for him and brings the button, and ticked again unchanged there is nothing to tell' \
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

  settled | asking | comments | comment-pictures | design-cards | presses | pins | long | bar | chat | links | way | line | undo | edit | full | words | locked | two-hands | told | agents | sitting | still | first-pick | notes | numbers | rows | tie)
    port=${2:?port}
    probe=$1
    more=("${@:3}")
    part() {
      # one that died left its browser open, with his words in it
      AGENT_BROWSER_SESSION="verify-vellum-$2" agent-browser close >/dev/null 2>&1 || true
      started=$("$0" start "$2") || { echo "🐞 $1 — ${started}"; return 1; }
      read -r design _ pid <<<"$(sed -E 's/(design|port|pid)=//g' <<<"${started}")"
      said=$(VELLUM_URL="http://localhost:$2" timeout 170 node "${kit}/probes/${probe}.mjs" "$1" "$2" "${design}" "${pid}" "verify-vellum-$2" ${more[@]+"${more[@]}"} 2>&1)
      code=$?
      AGENT_BROWSER_SESSION="verify-vellum-$2" agent-browser close >/dev/null 2>&1 || true
      printf '%s\n' "${said}"
      again=$(grep -oE 'pid=[0-9]+$' <<<"${said}" | cut -d= -f2)
      "$0" stop "${again:-${pid}}" "${design}" >/dev/null
      return "${code}"
    }
    case "${probe}" in asking) parts=(design blueprint) ;; comments) parts=(talk screens) ;; comment-pictures) parts=(line lost late) ;; presses) parts=(gone hung) ;; way) parts=(decisions comments) ;; locked) parts=(tells takes leaves rings news) ;; sitting) parts=(sitting); [ -z "${3:-}" ] || parts+=(build) ;; two-hands) parts=(tick tabs lines others later) ;; told) parts=(heard away hands tabs back) ;; edit) parts=(given late) ;; rows) parts=(wide phone) ;; full) parts=(room old) ;; *) parts=(all) ;; esac
    runs=()
    for index in "${!parts[@]}"; do part "${parts[${index}]}" $((port + index)) & runs+=($!); done
    for run in "${runs[@]}"; do wait "${run}" || fails=1; done
    exit "${fails}"
    ;;

  blueprint)
    port=${2:?port}
    page
    timeout 170 node "${kit}/probes/blueprint-kills.mjs" 10 & runs=($!)
    # `screens` takes the port above its own too, so it is the last
    side_by_side 17 <<'PARTS'
cli
page look
page git
words
comments
talk
pictures
awake
gone
old-names
levels
over
about
card
peek
keys two
keys moves
keys frame
edits
screens
PARTS
    all_ended
    # it times each picture, and fourteen browsers beside it are not what he has
    timeout 170 node "${kit}/probes/blueprint-draw.mjs" "${port}" || fails=1
    exit "${fails}"
    ;;

  hand)
    port=${2:?port}
    page
    runs=()
    # a browser and a server each: more than eight at once slow each other down, and fill the mac
    side_by_side 8 <<'PARTS'
hand moves
hand beside
hand ends
hand keys
hand order
held waits
held long
size near
size far
size stops
tools first
tools spot
tools row
tools down
tools strays
tools held
tools over
tools looks
typed old
typed meanwhile
typed lost
typed refused
arrow drawn
arrow none
arrow lost
arrow page
arrow stray
ends places
ends others
ends drawn
ends keys
ends kinds
panel rows
panel reads
panel around
panel grounds
panel levels
panel worn
panel sizes
panel meanwhile
round round
round covers
round long
copies beside
copies paste
copies cut
copies drag
modes hand
modes frame
modes several
after
new
rename
list
into
sheet
back
beside
called
seen
PARTS
    all_ended
    exit "${fails}"
    ;;

  head | over | theme)
    port=${2:?port}
    page
    timeout 170 node "${kit}/probes/$1.mjs" "${port}"
    ;;

  loads)
    port=${2:?port}
    shift 2
    # the first path opens cold, the rest are in-page moves: a screen must survive both
    [ $# -gt 0 ] || set -- /speak /speak/decision/1
    visited="$*"
    agent-browser set viewport 1440 900 >/dev/null
    # the page holds still — the loads and the mounted frames read the same twice, 1 s apart, 15 s at most —
    # before each move and before the count: screens mount in waves, and a reload comes after the first render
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
    [[ "${counts}" == *' screens' && "${counts}" != '0 screens' ]] \
      && pass "iframe loads: ${counts} over ${visited}, each loaded once" \
      || fail 'iframe loads' "${counts}"
    exit $((fails > 0))
    ;;

  screens)
    port=${2:?port}
    agent-browser set viewport 1440 900 >/dev/null
    agent-browser open "http://localhost:${port}/$(api .name)" >/dev/null
    agent-browser wait 'aside li' >/dev/null
    while read -r path name; do
      go "${path}"
      framed=$(js framed)
      [[ "${framed}" == "whole ${name} "* ]] && pass "${path}" || fail "${path}" "${framed}"
    done < <(api '.name as $design | .screens[] | "/\($design)/screen/\(.name | @uri) \(.name)"')
    [ "${checks}" -gt 0 ] || fail 'the variant path list' "the design on :${port} lists no screens"
    echo "screens: $((checks - fails)) ✅ · ${fails} 🐞"
    exit $((fails > 0))
    ;;

  server)
    port=${2:?port}
    if lsof -nP -iTCP:"${port}" -sTCP:LISTEN >/dev/null; then echo "kit: port ${port} is taken" >&2; exit 2; fi
    (cd "${app}" && node scripts/lens-fixture.ts --if-missing >/dev/null) || exit 2
    unset VELLUM_URL VELLUM_DESIGNS
    export PORT="${port}"
    root=$(mktemp -d)
    for name in cv 'my speak'; do rsync -a --exclude replies "${app}/fixtures/speak/" "${root}/${name}/"; done
    vellum() { (cd "${app}" && node cli/vellum.ts "$@"); }
    listener() { lsof -nP -iTCP:"${port}" -sTCP:LISTEN -t | sort -u; }

    # 🧭 nobody starts the server — a worktree with no designs folder reads any design and writes nothing
    if [ -f "${app}/../../.git" ]; then
      mkdir "${root}/cv/replies"
      echo '{"decision":"ask-1","at":"2026-10-02T12:00:00.000Z","author":"dima","id":"a","kind":"answer","note":"","pick":null,"question":"","ready":true,"rev":"a","round":1,"youDecide":true}' > "${root}/cv/replies/round-1.jsonl"
      before=$(ls -A "${root}/cv"; shasum "${root}/cv/decisions.json")
      read=$(vellum replies "${root}/cv" 2>/dev/null)
      vellum round "${root}/cv" >/dev/null 2>&1; code=$?
      [[ "${read}" == *'decision-1, round 1'* ]] && [ "${code}" != 0 ] && [ -z "$(listener)" ] && [ "${before}" = "$(ls -A "${root}/cv"; shasum "${root}/cv/decisions.json")" ] \
        && pass 'no designs folder: replies reads a design, round is refused, and nothing is written or started' \
        || fail 'no designs folder' "exit ${code}, listener «$(listener)», «${read}», now $(ls -A "${root}/cv" | tr '\n' ' ')"
      trash "${root}/cv/replies"
    fi

    # two commands at once on two designs, the server down
    export VELLUM_DESIGNS="${root}"
    vellum round "${root}/cv" > "${root}/one" 2>/dev/null &
    first=$!
    vellum round "${root}/my speak" > "${root}/two" 2>/dev/null
    wait "${first}"
    [ "$(listener | wc -l | tr -d ' ')" = 1 ] && [ "$(jq -s -c 'map(.pushed)' "${root}/cv/decisions.json" "${root}/my speak/decisions.json")" = '[1,1]' ] \
      && grep -q "/cv/decision/1" "${root}/one" && grep -q "/my%20speak/decision/1" "${root}/two" \
      && pass 'two commands at once: one server, each round in its own design' \
      || fail 'two commands at once' "$(listener | wc -l) servers, «$(cat "${root}/one")», «$(cat "${root}/two")»"

    # 🧭 the list of designs
    agent-browser close >/dev/null 2>&1
    agent-browser set viewport 1440 900 >/dev/null
    agent-browser open "http://localhost:${port}/cv/decision/1" >/dev/null
    agent-browser wait '[data-ring="ask-1"]' >/dev/null
    line='textarea[aria-label^="add a note"]'
    agent-browser focus "${line}" >/dev/null
    agent-browser keyboard type 'left by the logo' >/dev/null
    go '/'
    agent-browser wait 'main li a' >/dev/null
    names=$(agent-browser eval '[...document.querySelectorAll("main li a")].map((a) => a.textContent.trim()).sort().join()' | tr -d '"')
    [ "${names}" = 'cv,my speak' ] && [ "$(title)" = vellum ] && [ "$(js favicon)" != 2 ] \
      && pass 'the list of designs: both by name, and the tab drops the count of the design before' \
      || fail 'the list of designs' "«${names}», title «$(title)», favicon «$(js favicon)»"
    go '/cv/decision/1'
    agent-browser wait "${line}" >/dev/null
    [ "$(agent-browser get value "${line}")" = 'left by the logo' ] && ! grep -q 'left by the logo' "${root}/cv/replies/round-1.jsonl" 2>/dev/null \
      && pass 'typed words: the list of designs and back: they stand in the line, and the file has none of them' \
      || fail 'typed words, the list of designs' "«$(agent-browser get value "${line}")», $(cat "${root}/cv/replies/round-1.jsonl")"
    go '/'
    agent-browser wait 'main li a' >/dev/null
    agent-browser find text 'my speak' click >/dev/null
    agent-browser wait --text 'lens' >/dev/null; sleep 1
    [ "$(title)" = '(2) my speak · vellum' ] && pass 'a design with a space in its name opens from the list' || fail 'a design with a space' "title «$(title)»"

    # 🧭 the open count — a tab in the background has no channel, and asks by itself
    agent-browser eval '(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); return 1; })()' >/dev/null
    sleep 1
    curl -sf -X POST "localhost:${port}/api/designs/my%20speak/answer" -H 'content-type: application/json' -d '{"id":"ask-1","isReady":true,"pick":0,"note":""}' >/dev/null
    sleep 2; soon=$(title); sleep 15
    [ "${soon}" = '(2) my speak · vellum' ] && [ "$(title)" = '(1) my speak · vellum' ] \
      && pass 'a tab that says it is hidden: it asks by itself, and its count follows within 15 s' \
      || fail 'a tab in the background' "after 2 s «${soon}», after 17 s «$(title)»"

    # a design that goes away and comes back is heard again
    agent-browser eval '(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); return 1; })()' >/dev/null
    sleep 1
    mv "${root}/my speak" "${root}/away"; sleep 3; away=$(title)
    mv "${root}/away" "${root}/my speak"; sleep 4; back=$(title)
    curl -sf -X POST "localhost:${port}/api/designs/my%20speak/reopen" -H 'content-type: application/json' -d '{"id":"ask-1"}' >/dev/null; sleep 1
    [ "${away}" = vellum ] && [ "${back}" = '(1) my speak · vellum' ] && [ "$(title)" = '(2) my speak · vellum' ] && pass 'a design folder that goes away and comes back: the open page hears it again' \
      || fail 'a design folder that came back' "titles «${away}», «${back}», «$(title)»"
    agent-browser close >/dev/null 2>&1

    # older code: named, and left running
    kill "$(listener)"
    while [ -n "$(listener)" ]; do sleep 0.2; done
    ROOT="${root}" node -e 'require("node:http").createServer((q, r) => r.end(JSON.stringify({ app: "vellum", code: "old", designs: process.env.ROOT, pid: process.pid, started: "" }))).listen(process.env.PORT, "localhost")' &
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
    # a start that failed prints no design: its words must not name what goes to the trash
    [[ "${2:?pid}" =~ ^[0-9]+$ && "${3:?design}" == /*/tmp.*/speak ]] || { echo "kit: stop wants the pid and the design that start printed" >&2; exit 2; }
    kill "${2}" 2>/dev/null
    for one in "${claims}"/*; do [ "$(readlink "${one}")" != "${3}" ] || rm "${one}"; done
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
