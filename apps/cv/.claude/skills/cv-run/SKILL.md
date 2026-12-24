---
name: cv-run
description: Run, start or screenshot cv — dima's public cv site (`/` and `/cv`), a next dev server for a worktree or codie's live changes, driven with agent-browser. Use when asked to run cv, start its dev server, show codie's changes, or screenshot it.
---

# run cv

A static Next.js 16 site with two routes: `/` (the cover) and `/cv` (the CV). One process, `next dev`, on `3000 + offset` — `:3000` in the main checkout, `:3010` for the first worktree. It reads no secrets and writes nothing: the tracked `apps/cv/.env` is empty, and no page calls an api. Drive it with `agent-browser`.

Paths are relative to the bytes repo root unless they start with `apps/cv`.

## Run: a worktree (the codie path)

```bash
git worktree add .claude/worktrees/<slug> -b codie/<slug> main
bun run worktree:seed .claude/worktrees/<slug>        # ~4 s; prints «next apps 3010» for offset 10
cd .claude/worktrees/<slug>/apps/cv && bun run dev    # run_in_background — note its task id
```

In the main checkout the same `bun run dev` serves `:3000`. Nothing serves cv there by default — check the port before starting.

Ready in ~2 s:

```bash
timeout 60 bash -c 'until curl -sf -o /dev/null localhost:3010; do sleep 1; done'
curl -s -o /dev/null -w '%{http_code}\n' localhost:3010/cv   # 200
```

A `run` pass stops the server when its check is done. Codie serving the tree for dima keeps it up until the worktree goes — that lifetime is codie's contract (`x:crew-codie`), not this skill's.

## Drive

```bash
export AGENT_BROWSER_SESSION=cv-run
agent-browser set viewport 1280 800
agent-browser open http://localhost:3010
agent-browser wait --load load
agent-browser snapshot -i                           # links «Cover» «CV», the switch «Dark theme»
agent-browser screenshot <path>/cv-cover.png
agent-browser click @e2                             # «CV» (ref from the snapshot)
agent-browser wait --url '**/cv'
agent-browser find role switch click --name 'Dark theme'
agent-browser eval '(() => document.documentElement.className)()'   # ends in «dark»
agent-browser screenshot <path>/cv-dark.png
agent-browser console                               # healthy: «[HMR] connected»
agent-browser close
```

Look at the screenshots: one light plate with a bar over it; `/` holds the dark display with four apps, `/cv` two columns of jobs and facts.

## The built site

```bash
cd apps/cv && bun run build && PORT=3020 bun run serve    # run_in_background
```

The build's own list must show every page static.

## Stop

Stop the background task that ran `bun run dev` (TaskStop with its task id, or the PID captured when it started) — never a PID found by port lookup, and never the PID Next prints in its «already running» message. Then:

```bash
lsof -nP -iTCP:3010 -sTCP:LISTEN    # prints nothing
lsof -nP -iTCP:9229 -sTCP:LISTEN    # prints nothing: the --inspect debugger went with it
git worktree remove .claude/worktrees/<slug>
```

## Test

```bash
cd apps/cv && bun run typecheck && bun run test
bun run content:check        # the words against dima's private source, on his mac only
bun run paper:check          # the pdf read back: its words, links and sheets
bun run paper:write          # prints the pdf and a sent link's picture anew, after a changed word
```

## Gotchas

- **the four next apps share base port 3000** — `cv`, `figmentation`, `financial` and `x-com-chat` all start on `3000 + offset`. Only one of them can hold the port per tree; check `lsof -nP -iTCP:3010 -sTCP:LISTEN` before starting, and report a taken port — never kill it.
- **`--inspect` binds `127.0.0.1:9229`** — a second next server anywhere on the mac prints «Starting inspector on 127.0.0.1:9229 failed: address already in use» and keeps running. It is only a warning.
- **one `next dev` per app dir** — a second start in the same `apps/cv` exits with «Another next dev server is already running» and names the first server's PID. Use the running one.
- **the theme sticks** — next-themes keeps the pick in the browser's `localStorage`. After «Dark», `/` also opens dark in the same `AGENT_BROWSER_SESSION`; press the switch again to reset.
- **hmr reaches the tree in under 3 s** — an edit to a page showed on `:3010` without a reload.
- the Next.js dev-tools button («Open Next.js Dev Tools», bottom left) sits in every dev screenshot — known, not a finding.
