# Every design board runs locked in, the loupe's too

> written with the names before 28 Dec 2026; `GLOSSARY.md` has each word of today with the one it had

A board is a page an agent wrote. In the loupe it ran from vellum's own address, so the page could reach in to place the ring and find a commented element, and the board's script could as well read every job and answer in dima's name. The canvas's boards were locked in first (ADR-0006). Now all of them are: each answer under `/boards/` says `sandbox allow-scripts`, in the loupe and in the list of jobs alike, with ADR-0006's list of what may be loaded.

In a tab of its own a board gets another name instead: a link to `localhost:5181/boards/<job>/<file>` leads to `boards.localhost:5181`, the same server, where nothing but boards is served. To the browser that is another site, so vellum is as far from it as from any page on the web. It has an origin there because a try page needs one: it shows boards of its folder in frames and reaches into them (`cv/try.html`).

The page can't look in any more, so the served copy, never the file, carries one script of ours, `src/in-board/`. It does in the board what the page did from outside, with the same code, and tells the page by messages: where the pin and the commented elements are, which element is at a spot, which key was pressed.

## Considered options

- **the canvas's own way, a key made for one wake** — the keys lie in memory and there are 50 of them; the loupe shows many boards at once, and a restart would leave each frame on a dead address.
- **the ring drawn by our script, in the board** — exact in a scroll, but it is told as fast as it was read before: one frame late, both ways (measured 23 Dec 2026, 120 Hz: 8.5 ms at the median against 8.3).
- **an address of job, file and version alone** — a board has no origin, so its files are given to any page that asks, and another site in the same browser is such a page. So the address holds a seal, made of the job's name and a secret kept on this mac (`board-key`, beside the kept boards). It is good after a restart.

## Consequences

- a board shares its window with our script, so it can tell anything our script can, falsely. The page holds each message to a shape, a size and a number, drops what answers an older question, and believes a board about itself alone: at worst its own ring is in the wrong place, or its own comment reads «moved».
- a key out of a board may move or open, by Esc and the rows of `src/keys/table.ts` with `outOfScreen`, and never answers: a digit, Enter, `r` and `a` count only when the page itself has the keys. A move counts only from the live board that has them, with no line half typed. A board could also end its own turn while he types in it, so that his next key lands on the page: after a board had his keys, one that answers counts only after a press on the page, Tab, Esc, or a second with no key at all. A key pressed after a longer pause is taken as his. A press within 0.4 s after a board stepped to another ask or opened the panel counts for nothing either: he has not seen what lies under his hand. A canvas's woken board is held to the same. The same second counts from the moment the page opens when another page led the tab here, which the server sees and says (`server-timing`): his Enter in a board in a tab can do that.
- a board has his keys only while he is in it. A press on the page, or Tab out of it, ends that: a loupe's board is a cover again, a canvas's runs on and needs a press to be used. The browser lets a page that had a key or a press of his take the focus for a while after, so one that takes it out of his line runs anew, his line has the focus back, and the half reply is not saved. After that no rest is enough: a key answers only once he pressed on the page, Tab or Esc.
- a frame that left its board is brought back, by what our script says or by its silence. That is no lock: what a frame is led to keeps the frame's sandbox, and `/api` answers only the page and the command.
- two boards opened one after the other in the same tab: the second can read the address of the first from the tab's history, and so its seal. A name for each job would shut it; all jobs are the designer's, so it stays open until one is not.
- a board in the loupe has no storage of its own and opens no window. The server gives a board no service worker: all boards in tabs share one name, and a worker of one would read the address, and so the seal, of every other. In a tab nothing stops its script from leading that tab to another site, with what stands in its own folder.
- a board reads its own boards folder and nothing a link in it leads to. A job whose boards lie in the job's own folder shows none: his answers lie there.
- a live board can say that he holds a file over it when he does not; then each line on the page shows that it takes files, and that is all.
- ADR-0006's last line holds here too: a board can tell a server on the web what stands in its own folder, and nothing else.
