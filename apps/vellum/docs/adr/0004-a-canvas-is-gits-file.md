# A canvas is a file in the repo it explains, and git may change it under the server

> written with the names before 28 Dec 2026; `GLOSSARY.md` has each word of today with the one it had

A drawing lives in `<repo>/vellum/<name>.canvas.json`, beside the code it shows, so it is read, reviewed, branched and taken back like the code. Git then changes it whenever it likes: whoever changed the file last is right, and an edit goes on top of what the file holds. What git cannot give is ours: each edit is a line in a log outside the repo before it is in the file, and gets a mark after, so a server killed anywhere loses no edit and does none twice.

## Considered options

- **everything in vellum's own store, exported to git on demand** — one writer and no surprises, but the file in the repo goes stale, and a branch no longer carries its drawing.
- **the log in the repo too** — one place for all, but both repos are public and a log merges badly.
- **the file alone, no log** — enough until a server dies in the middle: then nobody knows whether an edit landed, and one sent again is there twice.
- **a lock against git** — git asks no one.

## Consequences

- one part is one line, in id order, so adding or deleting one changes its line alone; no formatter may touch `*.canvas.json`.
- the server looks at the file again right before it writes and does the edit anew when it changed. An outside change in the few milliseconds after that look is written over: moving the file aside first would close the gap, but it hides the file for 150 ms an edit and leaves files a commit could pick up.
- the last 20 drawings that came from outside or were replaced are kept in the store, since git has no copy of what nobody committed.
- the highest number ever given is in the store, not in the file. A fresh clone has no store and may give a deleted number again.
- one server holds a canvas, never two: a second checkout's server serves none unless `VELLUM_REPOS` and `VELLUM_DATA` say which, and a second server on one data folder says who holds it and stops (`server/one-server.ts`).
