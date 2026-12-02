# AGENTS.md: speak

read-aloud on dima's mac, in two parts that share this home:

- **x-speak**, the daemon (`daemon/`, swift, launchd): owns the hotkeys, the engines and the pill
- **the voice admin** (`src/`, vite + react + tailwind, one page): built to `dist/` and served with its api by
  `server.ts` on 127.0.0.1:7386, always on through the launchd job `x-speak-admin`; it holds no settings, every api call goes to the daemon

not deployed anywhere, and it carries no `vercel.json`: it talks to this mac's daemon, which holds this mac's settings.

- dev: `bun run dev:speak` runs vite on 7387, proxying `/api` to the admin on 7386; a worktree gets both ports plus its offset, and each side binds an explicit `PORT` when one is set
- a ui change is live after `bun run --filter speak admin:build` (the server reads `dist/` on every request)
- a `server.ts` (the paths, the listening) or `admin.ts` (the api) change needs `bun run --cwd ~/frame schedule:restart x-speak-admin`

📌 before changing what the app does, read your section of `FTR.md` + `GLOSSARY.md` and `PRODUCT.md` (impeccable `init`, the product record);
`DESIGN.md` (impeccable `document`) is the look record — read it before changing how anything renders. both
are impeccable's files: change them through it, never by hand.
📌 before a design or build change, read `docs/readaloud-playbook.md`: the read-aloud practices, the bar and the voice safety rule.

📌 **kit**: speak's controls are `@ui/kit`'s (switch, slider, number field, popover, command, sonner, toggle group, tooltip); an icon-only control's hint is `Hint` (`src/components/Hint.tsx`), the kit's tooltip dressed as the pill's chrome, one 24 px bubble on hover and on keyboard focus, and the font is Inter, shipped with the app; its palette is `design/tokens.json`, which `src/theme.css` maps onto the kit's names (`tokens.test.ts` holds the two in step, `script/tokens-contrast.sh` checks each theme's text pairs). night is `.dark` on `<html>`, set from the system's scheme in `index.html`. an engine's mark lives in `src/marks/`, fetched by `x:art-kit`'s `logo.ts --store`; a `.test.tsx` runs in vitest's browser project, a real chrome.

## the daemon

the admin reaches x-speak only through `~/.local/share/x-speak/control.sock` — one json line each way: `status`,
`voices`, `config`, `save`, `heart`, `reload`, `preview`, `read`, `pause`, `stop`, `wave`, `restart`, `set-key`, and for a look `panel-demo`, `panel-hide`, for a test `block-main`. `save` takes the changed keys (null takes one out) and the version `config` gave; `heart` one voice, on or off; `set-key` an engine's key, written to the keychain and never sent back. `preview` answers its read's number, and `status` names the read that plays and how far it is (`heard`, the sound past over the sound rendered so far). `read` (a text, the F4 chain) is x-mod-stash orbit's 🔊.
the chain, voices, speed, gain and budget live in `~/Library/Application Support/speak/config.json`, outside every repo; the daemon
alone writes it, re-reads it on the next F4 after a hand edit, and names its path in `status`. 📌 `daemon/config.json` here is the tracked seed a
new mac copies there and the tests load: an edit of it changes nothing dima hears.

- **a rule lives in `daemon/core/`, what touches the mac lives beside it**: the core imports Foundation alone, the tests build all of it by glob, and `App` in `main.swift` makes every part and hands it what it needs. `daemon:test` fails on another import there, on a module-level value anywhere but a private constant of the core's, and on a place on this mac named outside `core/paths.swift`
- **an engine is its file and its catalogue lines**: `core/engine-<id>.swift` holds what it asks, what it renders, its voices and its balance, `core/engine.swift` its case and its line in `type`; the page draws what the `voices` op lists (its brand mark and hue are `EngineMark.tsx`'s). two places still name one: `Config.fallback` (kokoro, then the mac voice, with no settings to read), and `main.swift`, which makes, warms and listens to kokoro's server alone: a second engine with a local server is wired there too. a voice id enters a list after a real call answered 200: a library voice answers 402 on a restricted key. a new engine is one commit (speechify's, `fe5b4cf7`, is the model): its file, its case, the seed's chain and row, its mark, its tests; the tests read the engine list from the catalogue. a removed one: settings that still name it load with it skipped and a log line; a rollback onto a build that lacks one takes its name out of the settings while that build runs (`x-speak.engines`, written by each build)
- **the settings' shape, ranges and defaults are `contract/config.schema.json`'s**: the page reads its numbers from it, and the swift test drives each name, bound and default in it through the decoder; a new setting lands in the schema first
- **the socket's ops, their fields, the replies and an engine's states are `contract/wire.schema.json`'s**: `core/wire.swift` is the daemon's side, and the swift test drives every name there through it; `wire.test.ts` holds the page's types to it and `admin.ts` takes its ops from it. a new op or field lands in the schema first
- **a word, a unit or a ⌘C-only app is data**: `core/word-lists.swift` is what ships and what the golden cases run on; `word-lists.json` beside the settings adds to it or overrules it, read on the next press after an edit. the daemon never writes it
- **the binary lives outside every repo**: `bun run --filter speak daemon:build` tests, compiles, signs with «x-speak local signing» and installs to `~/.local/libexec/x-speak/x-speak`, the path its Accessibility grant is given to; it never touches launchd. `bun run --filter speak daemon:relaunch` restarts the job onto it, and refuses while the daemon is speaking
- **the way back**: a build keeps the running binary it replaces as `x-speak.prev` beside it (one that never started, or whose main thread is stuck, never pushes it out; after a rollback a build is refused until the one put back answers; one build or rollback at a time, by the `x-speak.lock` folder); the first relaunch onto a build waits for its **start mark** and, with none in 45 s or one that says macos refused F4 (`no-f4`), runs the rollback by itself (`x-speak.unstarted` holds the hash it watches; a login's start is not watched); `bun run speak:rollback` swaps the two, relaunches and waits for `status`, and says which binary runs, whether the settings are the same and whether the config argument moved. a daemon from before the settings moved reads the file its argument names: the rollback copies today's settings there, only while that file is as the move left it (`config.json.moved-from`), else it refuses. 📌 once the launchd job names the new place and the old file becomes the seed, `config.json.moved-from` goes to the trash: until then a change of the old file stops every build and relaunch
- **the two launchd plists live in frame** (`~/frame/schedule/jobs/x-speak`, `x-speak-admin`), frame's one home for every launchd job; they point into this app
- **a changed program in a job's plist costs one killed start at the next login** (a crash report, «Launch Constraint Violation», then the 30 s retry passes); a rebuild onto the same path costs none. the mechanics: `~/frame/schedule/AGENTS.md`
- **kokoro's server starts through `daemon/kokoro-marks.py`**, which `daemon:build` installs beside the binary: it adds the marks route to mlx-audio's server with the tool's own python, and no mlx-audio file is patched, because `--switch` reinstalls the tool
- **kokoro's engine moves through `bun run speak:kokoro-backup` alone**: a backup, a candidate beside the live tool, the check (which also asks the marks route for one line), `--switch`; the live server takes it at its next start. 📌 `script/kokoro-backup.test.sh --real` starts a real server on 7395 over clones of dima's tool and model: by hand, on a word. espeak, inside the tool, keeps 160 letters of the path to its data: a tool in a long folder dies on its first word
- **no swift file names a repo path**: the launchd job hands the daemon `--config <path>` (the daemon's settings have their one place whatever it names, and a log line says so when it names another; a one-shot speaks with it) and its keys runner as `--keys-run <path>` (frame's `script/op-run.sh`). with no `--config` the daemon exits with a usage line, and launchd restarts it every 30 s
- **a second x-speak beside the live one is never started by hand**: it unlinks the live control socket and registers the same hotkeys. the one exception is `bun run speak:try "<text>"`: it speaks one text and leaves, takes neither, gets no cloud keys, never starts the kokoro server, and stays quiet while the live daemon reads
- **the live daemon is dima's most-used tool** — a rebuild and relaunch cuts any read in progress; announce the swap
  first and check the control socket's `status` is not speaking (live tests cut his reads twice on FRM-283)
- **a normalizer rule starts from the real grab**, never a guessed input: the Claude app glues list items and drops
  line breaks, Slack's accessibility focus is the empty message box — one real F4 beat every guess (FRM-283, 10-01)
- **the daemon logs to stderr**: `~/.local/share/x-speak/daemon.err.log`, one line per press (how the text came, its length and its first and last 40 characters), one per chunk as it begins and one naming the engine once it spoke. it holds what dima selects, so the daemon makes the file his alone at each start

## hazards

- **a dnd-kit reorder applies `move()` on every drag-over**, with the snapshot back on a cancel or an undone drop (`src/chain.ts`) — applying it only
  on drop fought dnd-kit's optimistic dom move, and the page and the ranks disagreed after a keyboard drag
- **the kit's toggle sizes every svg inside it to 16 px unless the svg has a `size-` class**: a wave drawn in a toggle tile (the curve) takes `size-full`
- **only a chain card registers with dnd-kit** — it stamps `role` and a tab stop on what it registers, which broke
  the list semantics on the cards outside the chain
- **a worktree's server never saves the live settings**: it plays through the live daemon, and takes a save only when started with a fake daemon's socket, `bun run admin <socket>`
- **«start» is the admin's one launchd call**: `POST /api/start` runs `launchctl kickstart gui/<uid>/com.dima.x-speak` by that exact label, and only the main checkout's server is handed it (`server.ts`); a worktree's refuses it, fake socket or not
- **the fake daemon is `fake-daemon.ts`**: `node fake-daemon.ts '<fixture>' <socket>` answers as x-speak would for one admin board (all live, a chain of one, a benched lead, no key, the speechify card, a rejected save), each fixture holding its board's chain, states and words over the live daemon's replies copied 1 Dec (`fake-daemon.json`); a preview's read plays until `stop`, its `heard` running 0 to 1 over 8 s. the daemon down is the admin on a socket nothing listens on. it refuses a path that is no socket, and the live daemon's. `admin.test.ts` drives the same fake. it writes its pid to `<socket>.pid` at start: its teardown is `kill "$(cat <socket>.pid)"`, never a kill by name
- **the api answers to localhost's own names alone**: another page can point its name at 127.0.0.1 and pass as same-origin
- **a write's `Origin`, when it has one, is the server's own**: the vite proxy keeps the page's host (`changeOrigin: false`) so the dev page passes
- **an engine's key in the keychain** is made by the admin's «set key» (the daemon adds the item, so it reads it as its owner) or by `security add-generic-password -s x-speak -a <engine> -T ~/.local/libexec/x-speak/x-speak -w`; one without the `-T` reads as missing, never a window, and takes a «set key» write it gives back to `security` alone, so the save reads it back and is refused with the delete line. the writer's test (`daemon/test-keychain/`) runs on a throwaway keychain of its own: `security create-keychain` leaves the search list as it was
- **every write to the api carries `content-type: application/json`**, or the server answers 415: that header is what keeps another web page from driving the daemon; a `curl -X PUT` needs `-H 'content-type: application/json'`
- **the swift tests run only on the mac**: `bun run --filter speak daemon:test`, run by lefthook on a commit under `daemon/` or `script/`; bytes' linux ci runs no swift
