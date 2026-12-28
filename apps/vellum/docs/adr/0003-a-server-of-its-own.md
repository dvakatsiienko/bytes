# The app has a server of its own, for every job, and it is the one writer

> written with the names before 28 Dec 2026; `GLOSSARY.md` has each word of today with the one it had

vellum's server is a plain node program (`server/`): it holds every job in one folder, hands out the built page, the boards and a json api that names the job in each call, and tells open pages what changed. The designer's command writes only through it, and starts it when it is down. Until then the server lived inside vite's dev server and held one job, picked at its start: a second job needed a restart with another setting, the command and the page both wrote the job's files, and dima's daily page depended on a tool made for writing the page.

## Considered options

- **stay in vite's plugin** — nothing to build, and hot reload for free. But a vite restart, a config change or a failed module takes down the page dima types in, and its reload channel is private to vite.
- **vite for the page, our server for the api alone** — two programs to start and keep alive for one page. Kept for work on the page only (`bun run dev`).
- **no server for the command, files alone** — works with the server down, but then two programs write one job, and an open page learns of a change only by watching.
- **a launchd job, always on** — one more thing to install and to restart after each merge. The command that needs the server starts it.

## Consequences

- the port is the lock: two commands that start a server at once end with one, and both use it.
- typed words are kept by the browser per address, so the page dima uses stays on `localhost:5181`; a new port or a hostname would hide them.
- a browser holds six connections to one address, and an open page keeps one for its event stream: a page in the background gives its own up and asks every 15 s.
- a running server keeps its old code after a merge. `/api/health` tells which code runs, and the command says so when the checkout is newer; it restarts nothing by itself.
- a command talks to the server of the checkout it sits in. A worktree's has no default jobs folder, so code that is not merged never writes a real round.
- hot reload lives in `bun run dev` alone; elsewhere a page change needs a build and a reload.
