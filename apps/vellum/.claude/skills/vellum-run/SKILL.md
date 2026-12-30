---
name: vellum-run
description: Load BEFORE you run, start, screenshot or verify vellum — «run lens», «open /speak/ask/2», «does the ring show», «answer an ask in the browser», «open /speak/decision/2», «answer a decision», «vellum round», «vellum wait», a check of the replies.
---

# vellum-run — start it, drive it, stop it

vellum is a small server that hands out a built page and a json api. you drive the page with
`agent-browser` (load `x:drive-browser` first) and the api and the designer's side with `curl` and
`bun run vellum`. all paths below are relative to `apps/vellum`.

## 1. a private design and a private port

the server reads and writes every design in its `VELLUM_DESIGNS` folder. `fixtures/speak` is shared with every other session in this
tree, so a run of yours answers decisions in someone else's test. copy it first, without its
`replies/`, so the copy starts with three open decisions.

```bash
[ -d fixtures/speak/screens ] || bun run lens:fixture
S=$(mktemp -d) && rsync -a --exclude replies fixtures/speak/ "$S/speak/"
P=5291
lsof -nP -iTCP:$P -sTCP:LISTEN
```

- `bun run lens:fixture` needs `~/projects/studio/designs/speak/takes/merge/project`; it plants `ask-1` and
  `ask-2` and leaves `ask-3` with no pin, so `ask-3` reads «its spot is gone» (before
  29 Dec «its spot is gone, the designer marks it anew»). it also clears
  `fixtures/speak/replies/` under any server already running on it — so it runs only when the
  screens are missing.
- `bun run start` alone takes `5181 + .worktree-offset`, and stops with «port … is taken» when another server
  holds it. an explicit `PORT` wins. in a worktree it also stops without `VELLUM_DESIGNS`. the `lsof` line must print
  nothing; if it prints a listener, pick another `P`.
- `.runtime/dc-runtime.js` must exist — every screen loads it as `./support.js`. without it the screens
  are blank and `/screens/<design>/support.js` answers 404.

## 2. start

```bash
VELLUM_DESIGNS="$S" PORT=$P bun run start > "$S/dev.log" 2>&1 &
for i in $(seq 1 40); do curl -sf localhost:$P/api/designs/speak >/dev/null && break; sleep 0.25; done
curl -s localhost:$P/api/designs/speak | jq -c '{title, decisions: [.decisions[] | {id, state}]}'
```

`bun run start` builds the page first when it is older than its source; a page change made while the server runs needs
`bun run page:build` and a reload.

done when the last line prints `"title":"speak — merge v1.19"` and three `open` decisions.

## 3. drive the page

```bash
export AGENT_BROWSER_SESSION=vellum-run
agent-browser set viewport 1440 900
agent-browser open "http://localhost:$P/speak/decision/2"
agent-browser wait '[data-ring="ask-2"]'
agent-browser get title
agent-browser screenshot "$S/ask-2.png"
```

- the ring is `[data-ring="<decision id>"]`, drawn by the app over the iframe. read its box with
  `agent-browser eval '(() => document.querySelector("[data-ring]")?.getBoundingClientRect().toJSON())()'`.
- the title carries the open count: `(3) speak · vellum`, then `speak · vellum` once all are answered.
- a moved target has no ring; the panel shows «its spot is gone». wait on it with
  `agent-browser wait --text "its spot is gone"`.

### answer with a key — one event, never `press`

```bash
agent-browser eval '(() => { window.dispatchEvent(new KeyboardEvent("keydown", {key: "Enter"})); })()'
sleep 1; tail -1 "$S/speak/replies/round-1.jsonl"
```

the panel listens on `window`, so a dispatched event is the real path. `Enter` ticks the
pick, or takes the recommendation with nothing picked; `"1"`–`"9"` pick an option, `"0"` is «you decide», `"j"` / `"k"` step between decisions. move to another decision with
`agent-browser eval '(() => { history.pushState(null, "", "/speak/decision/1"); dispatchEvent(new PopStateEvent("popstate")); })()'`
— an in-page move, the way a link makes one; `open` on a new path reloads the page.

## 4. drive the api and the designer's side

```bash
curl -s -X POST localhost:$P/api/designs/speak/reopen -H 'content-type: application/json' -d '{"id":"ask-2"}'
curl -s -X POST localhost:$P/api/designs/speak/answer -H 'content-type: application/json' -d '{"id":"ask-2","isReady":true,"pick":null,"note":"fine by me"}'   # no isReady: saved, not ticked
curl -s -X POST localhost:$P/api/designs/speak/send -H 'content-type: application/json' -d '{}'
export VELLUM_URL=http://localhost:$P   # the command talks to your server and starts none
bun run vellum round "$S/speak"
bun run vellum mark "$S/speak" decision-2 applied v1.20
bun run vellum replies "$S/speak" --decision decision-2
curl -s localhost:$P/api/designs/speak | jq -c '[.decisions[] | {id, state}]'
```

- `vellum round` prints the one line with its link and stamps the round; a second call exits 1 with «round 1 was
  pushed already», or tells of the designer's comments no link told of yet. a fresh copy of the fixture resets it.
- `vellum wait <design>` prints one block a call of his and never exits — nothing for a tick.
  test it under a timeout: `(timeout 8 node cli/vellum.ts wait "$S/speak"; true) &`, then tick
  some decisions and press «wake the designer» (or `curl -s -X POST localhost:$P/api/designs/speak/send -H 'content-type: application/json' -d '{}'`)
  — it prints `round 1 handed over (send to designer): 3 answers` and one `  decision-N: …` line each.
- a comment by hand: open a screen (`/speak/screen/Main`), dispatch the key `c`, then `agent-browser mouse move|down|up` on an
  element and `keyboard type` the words; Enter saves it. an agent's side, on the same server:
  `bun run vellum comments "$S/speak" claim --as clio`, then `answer --as clio` with `#1 resolve done` lines on its input.
- a write with a foreign `Origin` header, or without `content-type: application/json`, gets 403.

## 5. stop

```bash
agent-browser close
kill $(lsof -nP -iTCP:$P -sTCP:LISTEN -t)
trash "$S"
```

done when `lsof -nP -iTCP:$P -sTCP:LISTEN` prints nothing. kill only the listener on YOUR `P`.

## gotchas

- 📌 **`agent-browser press <key>` sends ~480 keydowns** (counted: 477 for one `press x`, focus on
  `BODY`). each one is an answer, so the log keeps growing, and the daemon hangs so
  hard that the next `eval` and even `close` time out. after a hang: `agent-browser close` under a
  `timeout`, then a fresh `open` starts a new browser.
- the first deep-link load after the server starts can miss the ring at a fixed 2.5 s wait; it showed
  3 of 3 times after that. wait on `[data-ring=…]`, never on a sleep.
- an in-page move (pushState + popstate) keeps the page: listeners and globals from an earlier `eval`
  are still there. `agent-browser open` on any path is a fresh load.
- `agent-browser wait 'text=…'` is not a text wait; it hangs. use `wait --text "…"`.
