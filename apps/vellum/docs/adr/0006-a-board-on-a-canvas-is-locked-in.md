# A design board on a canvas runs locked in, with no origin of its own

> written with the names before 28 Dec 2026; `GLOSSARY.md` has each word of today with the one it had

📌 since ADR-0007 the loupe's boards are locked in too: where this page says that the loupe's way has vellum's rights, it tells how it was, and `/boards` with a seal in its address answers any page.

A design board is a page with somebody's script in it. In the loupe it is served from vellum's own address, so the ring and the comments can reach into it, and it could as well write a comment as dima. A canvas comes with a git branch, and what it names must not get that. So a board on a canvas is served from `/awake/<key>/`, a key made for one wake, and each answer says `sandbox allow-scripts` with a list of what may be loaded: the files of its own folder, the fonts, and the runtime's own scripts by their whole address.

## Considered options

- **`sandbox` on the iframe alone** — nothing in a tab or in any other frame that opens the same address. In the answer it holds wherever that is opened. The frame has it too: a board can lead its frame to another address, and what comes back from there carries no lock of ours.
- **a second port for boards** — another origin, so the page is safe, but the board keeps an origin: storage, a service worker, and calls between two boards.
- **the loupe's way, with trust** — no work, until a branch brings a drawing that names a board which writes as dima.

## Consequences

- the page can't look into such a board, so no ring and no comment on an element there: a comment holds to the whole part, and the loupe is one press away.
- keys pressed in it stay in it. The copy that is served, never the file, carries one line that tells the page of Esc.
- `sandbox` lets a frame lead itself away, so three things hold it: the page allows its frames vellum's own address alone (`frame-src 'self'`) and stands in no frame itself (`frame-ancestors 'none'`: led to the loupe's page, a board would have its own file opened there); every frame such a board stands in has `sandbox="allow-scripts"`, which stays with the frame wherever it is led; and `/api` and `/boards` answer no request the browser says is not from vellum's page. Without the last two a board could lead itself to its own file under `/boards/` and run there with vellum's rights. The server refuses a board that is opened in a tab.
- a board is drawn as in the loupe: all 99 of the studio's gave the same picture both ways (23 Dec 2026).
- not closed: no rule of a browser stops WebRTC or `<link rel="prerender">`, so a board could tell a server on the web what stands in its own folder. It can read nothing else.
