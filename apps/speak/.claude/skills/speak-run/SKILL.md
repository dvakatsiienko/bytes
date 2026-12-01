---
name: speak-run
description: Load BEFORE you run, start, build, screenshot or click through speak, the voice admin — «run speak», «open the voice admin», «preview a voice», a change under `apps/speak/` that needs proof in the real page.
---

# speak-run

📌 hand-written from chords-run's shape (2026-09-29); regenerate with `/run-skill-generator speak` if it drifts.

speak is a vite + react page served with its api (`apps/speak/admin.ts`) by `apps/speak/server.ts`. the api reaches
the x-speak daemon (launchd, sources in `apps/speak/daemon`) over its control socket. drive the page with **`agent-browser`**, the api
with **`curl`**. commands run from the bytes repo root.

## start

**the main checkout**: the launchd job `x-speak-admin` keeps the server on **:7386** always — nothing to start. ready
check: `curl -sf -o /dev/null -w '%{http_code}' 127.0.0.1:7386/` prints 200.

**a worktree** serves its own tree beside it, on 7386 + its offset (**:7396** for the first worktree):

```bash
bun run --filter speak admin:build
cd apps/speak && bun run admin        # run_in_background, under `timeout 7200`; note its task id
```

- a ui change: `bun run --filter speak admin:build`, then reload — the server reads `dist/` on every request
- a `server.ts` or `admin.ts` change: restart the server (the main checkout: `bun run --cwd ~/frame schedule:restart x-speak-admin`)
- ui work with hmr: `bun run dev:speak` runs vite on :7387 plus the offset, proxying `/api` to the admin
- the daemon must run for status, preview and save: `launchctl print gui/$(id -u)/com.dima.x-speak | grep state`
- 📌 a save in the main checkout writes dima's real settings, `~/Library/Application Support/speak/config.json` — copy it
  aside first and put it back after, byte-for-byte (`cmp`); a worktree's server refuses a save unless it was started with a fake daemon's socket, `bun run admin <socket>`
- a daemon change heard before it is installed: `bun run speak:try "<text>"`, from a worktree too; it speaks through the mac's speakers and refuses while the live daemon reads
- a daemon build that went wrong: `bun run speak:rollback` from the main checkout, announced like any relaunch
- 📌 every server talks to the one live daemon: ▶ speaks through the mac's speakers, from a worktree too

## drive

```bash
export AGENT_BROWSER_SESSION="$(agent-browser session id --scope worktree --prefix speak)"
agent-browser open http://127.0.0.1:7386/
agent-browser wait "[data-engine]"
```

- a language's page: `/` english, `/uk`, `/ru`; only that language's section, `#col-<lang>`, is on the page
- a card: `#col-<en|uk|ru> [data-engine=<engine>]`; its `data-look` is `lead` (the big card), `light`, `rest` or `off` (off the line)
- a chain's order: `[...document.querySelectorAll("#col-en ol [data-engine]")].map(e => e.dataset.engine)`
- the save line: `footer [role=status]`
- the api: `curl -sf 127.0.0.1:7386/api/status`, `/api/config`, `/api/voices`

## stop

`agent-browser close` the session. leave both launchd jobs running; a worktree's own server stops by the task id
noted at its start, and its port is free after.
