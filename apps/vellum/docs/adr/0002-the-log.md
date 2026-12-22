# What dima says is kept as lines that are only added, a file per round

Every reply, handover, delivery, seen and applied is one line in the job's `replies/round-<n>.jsonl`, and everything the page and the designer see is read back from it. The file before it, `answers.json`, held one record per ask that each change rewrote, and compared times to guess what had been sent: seven ways an answer never reached the designer came from that. A line is never changed, so a handover can name the exact replies it took, and an older version of an answer is still there to read.

## Considered options

- **SQLite** — transactions and queries, but a binary file in studio's git, and nothing here needs a query a read of a few hundred lines cannot answer.
- **one file for the whole job** — the simplest, but it only grows, and the designer has no use for a round it worked off. a file per round is cleared by deleting it.
- **one file per reply** — no two writers ever meet, but the order is lost and a round is dozens of files.
- **`answers.json` with more fields** — still one record per ask, so an old version is gone the moment it changes.

## Consequences

- a line never leans on another file: it carries its question and the pick in force, and what became of a reply is written beside it.
- an ask in `asks.json` carries its round, so a missing file reads as «cleared» and not as «never answered».
- the order of the lines decides what came first, never their times.
- a line a crash cut short is stepped over, and the cli names it.
- two processes add lines at the same time; each adds its lines in one write.
- an old `answers.json` is read once and left alone. asks its rounds had dropped come in without their question.
