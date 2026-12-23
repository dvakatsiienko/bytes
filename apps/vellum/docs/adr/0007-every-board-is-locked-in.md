# Every design board runs locked in, the loupe's too

A board is a page an agent wrote. In the loupe it ran from vellum's own address, so the page could reach in to place the ring and find a commented element, and the board's script could as well read every job and answer in dima's name. The canvas's boards were locked in first (ADR-0006). Now all of them are: each answer under `/boards/` says `sandbox allow-scripts`, in a frame, in the list of jobs and in a tab alike, with ADR-0006's list of what may be loaded.

The page can't look in any more, so the served copy, never the file, carries one script of ours, `src/in-board/`. It does in the board what the page did from outside, with the same code, and tells the page by messages: where the pin and the commented elements are, which element is at a spot, which key was pressed.

## Considered options

- **the canvas's own way, a key made for one wake** — the keys lie in memory and there are 50 of them; the loupe shows many boards at once, and a restart would leave each frame on a dead address.
- **the ring drawn by our script, in the board** — exact in a scroll, but it is told as fast as it was read before: one frame late, both ways (measured 23 Dec 2026, 120 Hz: 8.5 ms at the median against 8.3).
- **an address of job, file and version alone** — a board has no origin, so its files are given to any page that asks, and another site in the same browser is such a page. So the address holds a seal, made of the job's name and a secret kept on this mac (`board-key`, beside the kept boards). It is good after a restart.

## Consequences

- a board shares its window with our script, so it can tell anything our script can, falsely. The page holds each message to a shape, a size and a number, drops what answers an older question, and believes a board about itself alone: at worst its own ring is in the wrong place, or its own comment reads «moved».
- a key out of a board may move or open, `c j k p ?` and Esc, and never answers: a digit, Enter, `r` and `a` count only when the page itself has the keys. A move counts only from the live board that has them, with no line half typed.
- a frame that left its board is brought back, by what our script says or by its silence. That is no lock: what a frame is led to keeps the frame's sandbox, and `/api` answers only the page and the command.
- a board has no storage of its own and opens no window. A link to a board, `/boards/<job>/<file>`, still opens it in a tab and leads to its sealed address; in a tab nothing stops its script from leading that tab to another site, with what stands in its own folder.
- ADR-0006's last line holds here too: a board can tell a server on the web what stands in its own folder, and nothing else.
