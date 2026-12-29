# A drawing is laid out by our own rules, and no arrow's way is saved

> written with the names before 28 Dec 2026; `GLOSSARY.md` has each word of today with the one it had

An agent writes the parts and the order they are read in; `layout/` makes the places and the sizes, and runs the same for the command, the server and the page. It follows the order of the lines and guesses at no meaning, so a drawing changes where its words changed and nowhere else. Only places and sizes go into the file. The way of each arrow is worked out from the parts, anew at every change, so a hand edit or a checkout can leave no stale line.

## Considered options

- **`elkjs`** — it orders by the arrows, so one new arrow may turn a whole drawing round, and our own rules (rows as written, pinned parts, equal gaps) would undo most of it. Another package for a first draft we then redo.
- **words measured off the app's font file** — the font has no Ukrainian letters and no emoji; the page takes those from the mac. A table of widths read once from the page itself holds both, and the kit reads it again on each run.
- **the arrows' ways in the file** — cheaper to draw, but any change from outside leaves them wrong, and each edit would touch many lines in git.

## Consequences

- a new rule for arrows is timed first: 2,000 parts take 10 ms, and the page waits for it at every edit.
- `layout/` imports nothing of `node:`, since the page holds it too.
- a drawing of some 200 parts and 250 arrows may find no layout that reads well. It is refused whole, by the fault, and nothing is saved.
- a macOS that draws wider letters turns the kit red; `scripts/words-measure.ts` makes the table again.
