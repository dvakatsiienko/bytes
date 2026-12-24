# AGENTS.md — vellum, where the designer's asks reach dima

**The problem it solves**: an agent with a question about a spot on a picture could only describe the spot in
words, or send a screenshot with an arrow. dima then hunted for it on a big canvas, and his answers got lost on
the way back. In vellum the question is pinned to the element itself: dima opens a link, lands on the exact spot
with the question beside it, and answers in place. Every word he types is kept and reaches the agent.

**How an agent uses it**: write the questions into the job's `asks.json`, `bun run vellum round <job>`, send him
the one link it prints, `bun run vellum wait <job>`, and mark what you applied: § the designer's loop.

Two things live in it: the **loupe**, the designer's asks on a design job's boards, and the **canvas**, a drawing any agent makes for dima: § drawing a canvas. Local only: `bun run start`, no vercel project, no deploy. Scripts: `package.json`.

## The authorities — read before changing

- **`PRODUCT.md`** — the want, the users, the v1 cut and its out list. impeccable's file.
- **`FTR.md` + `GLOSSARY.md`** — every feature with its check, and the words they use. Read your
  section before changing what the app does.
- **`DESIGN.md`** — the look. impeccable's file: never hand-edit it.
- `docs/adr/0001-the-stack.md` — why iframes on a zoom surface; `0002-the-log.md` — why the
  replies are lines, a file per round; `0003-a-server-of-its-own.md` — why the server is not vite's;
  `0004-a-canvas-is-gits-file.md` — why a drawing sits in a repo and its log does not; `0005-a-layout-of-our-own.md` — why
  no layout library, and why no arrow's way is saved; `0006-a-board-on-a-canvas-is-locked-in.md` — why a board there is a page with nobody's rights; `0007-every-board-is-locked-in.md` — why the loupe's boards are too, and how the page still finds an element in one.

## The shape

- the log, `replies/round-<n>.jsonl` in the job, is the one truth of what was said: a line per reply (`answer`,
  `reopen`), `sent` (a handover, naming the replies it took), `delivered` (a `wait` printed it, so it is read), `seen` (read with no `wait`) and
  `applied`. Lines are only added; their order decides, never a time. A reply sits in the round it was said
  in, and what became of it sits in the same file, so a finished round's file can be deleted alone.
- `vellum round` makes the round's file and stamps each new ask with its `round` in `asks.json`; keep that
  field when you rewrite the asks, and drop it when you give an id to another question. It is how an ask of a cleared round reads «cleared» and not «open».

One folder a part, each with one door, its `index.ts`; an import goes to the door. `cli/`, `scripts/` and
`server/main.ts` are where a program starts, so they have none; `server/place.ts`, `server/errors.ts`, `server/inside.ts` and `server/browser.ts` (the hidden browser that takes pictures) are open to all three. The page (`src/`) imports `wire/`, `layout/`
and its own folders, never `server/` or `cli/`, and inside `src/` only downwards: `shell` → `asks`, `comments`, `surface`, `canvas` →
`outbox`, `board`, `tick` → `keys` → `undo`, `nav`, `geometry`, `words`, `remembered`.

- `wire/` — what the page, the server and the command share: the link shapes, the request bodies, the views, and how an element
  of a board is found again (`comments.ts`, a comment and what may be written about it; `parts.ts`, a board as a plain tree; `address.ts`, the rule: the hidden number first, if the element there still has something of the old one; with no number, or one that several share, two of label, text and path; else «moved»). `ask-state.ts` and `comment-state.ts`: where an answer and a comment stand (`stand`: with him, ready, sent, read, taken back …) and who was told, one function each. The server asks them with its log, the page with his waiting presses laid over what the server told (`src/outbox/in-force.ts`), so a new rule about ready, sent or told goes there and nowhere else; `server/store/states.test.ts` holds both sides to one table. `canvas.ts`: a canvas's parts and what an edit may ask. `one-line.ts`: a part's words inside a line an agent reads; a branch can bring any words, so none is printed raw.
- `layout/` — how large a part is, where it stands and how the arrows run, worked out with no page, for the page, the command and the server alike. `words-width.ts`: how much room words need, from `widths.ts`, a table of the
  page's own letters; `scripts/words-measure.ts <url>` makes it again after a new font or size, and the kit's `canvas` holds it against the page, so a macOS that draws wider letters reads red. `part-size.ts`: a part's size from its words, and a design board's from its page (`Shapes`, looked up by the server before it lays out).
  `parts-file.ts`: a drawing as an agent writes it by hand, a line a part; `place-parts.ts`: rows, columns and sections; `draw-parts.ts` makes a canvas of both. `levels.ts`: how a drawing looks with some of its levels open. The file has the closed places alone, so whoever draws, measures or checks a drawing asks `seenWith` first, and what is written goes back through its `fileAt`, a part he puts somewhere through `landing.ts`: the nearest place that lasts beside an open level, each neighbour on the side he saw it on; it gives back a `Hold`: how all stood aside after each edit of his, by the section. `seenWith` draws a section by it only while its parts stand just as after one of those, and lays it out anew once anybody else changed one, so a new edit of his that keeps the rest still goes through `Seen.after`; `dig-parts.ts`: a parts file into one level. `tidy.ts`: new places for a canvas or a section by the order it is read in now (`reading-order.ts`), round what is pinned; what is new, by an `add` (`spotFor`) or a dig, must read last, so a new way to place a part asks `readOrder` first; `best-gaps.ts`: how far apart, for both. `routes.ts`: each arrow's way round the parts and the place of its words; it
  stands in no file and is worked out anew on every change, so 2,000 parts take 30 ms, a hub of 200 arrows 300, and a new rule there is timed first; the page asks `routesAfter`, which works out nothing that did not change, and searches no way while he drags. `check.ts`: what reads badly in a drawing. `grounds.ts`: which boxes others stand on, so arrows run over them, and how high each lies; the page, the routes and the check ask it. `edit.ts`: what an edit, or an undo of one, makes of the parts; an undo looks at each field alone. `resize.ts`: the one resize for his mouse, his keys and the server, for every kind, and what it stops at. `part-line.ts`: a part as an agent reads it, and its mark.
- `server/store/` — a job on disk. `log.ts`: the log as plain functions (line shapes, the fold into threads, what is
  staged, what a `wait` prints); `log-file.ts`: its files; `job-log.ts`: the job's log. An older job's `answers.json`
  reads as a log too (`old-answers.ts`); the server alone turns it into one, once, which `.answers-imported` says; `asks-file.ts`:
  the designer's `asks.json`, of which the app writes `round` and `pushed` alone, through `stampAsks`; `boards.ts`: the boards folder it names (`canvas.json` + `*.dc.html`); `ask-state.ts`:
  where each ask stands; `job-view.ts`: the job as the page shows it; `job-writes.ts`: every change dima or the designer makes.
- `server/comments/` — what dima and the agents say about an element, both ways. The lines are `wire/comment-lines.ts`, held to their types alone: a limit goes on `commentWrite`, or old words can't be read any more. Two servers can give one number twice; `addLine` tells them apart; the fold, whose
  turn a comment is (`turnOf`, the one place that says it) and what a tick or a replay makes of one that asks (`markAs`; a mark is a `reply` line with one more field and words an older build can show) are `wire/comment-state.ts`. `comment-log.ts`: what an agent may do, and the next number; `comment-file.ts`: one file of lines, read, decided on and added to. It
  knows no job, so a canvas can hold its comments too. `store/job-comments.ts` gives it the job's file, `replies/comments.jsonl`, which no clear takes,
  and says where each element is now. What an agent is shown is written down as read before the words leave, so dima can't reword behind its back.
  `comment-pictures.ts`: the pictures dima adds, a file each in `pictures/` beside the comments. A picture comes first, by `PUT`, and a word that names one that is not there is refused; its kind is read from its first bytes (`wire/pictures.ts`), on the way in and out.
- `server/canvas/` — a drawing in one file of a repo, `<repo>/vellum/<name>.canvas.json`, which git changes when it likes. `canvas-file.ts` (its text, a part a line) touches no disk;
  `canvas-store.ts` is one canvas: an edit goes into `edit-log.ts`'s lines first, then into the file (`server/write-whole.ts`), then gets a mark, so a death anywhere loses none and puts none there twice; `versions.ts` keeps what a checkout or a hand
  replaced; `unseen.ts`: whether an edit would go over what its writer has not seen, told by the mark or by who touched each field last, so a new edit that changes a part goes through it; `drawn-by-him.ts`: what dima drew between two of his edits, for the agent he calls; a call's line in the comments' log keeps the two. `touched.ts`: who had which field last, where a layout and an undo say nothing of their own, and how far each section's corner went, so that what is said on an empty spot of it stands still: the comments' log keeps the spot as from the corner before any resize, so it is right in whatever drawing git brings back. What git or a hand changed is a line of the log too, `past vellum`, written when the file is read next, so nobody guesses it later; where an edit touched a field, its value in the file is held against what that edit left, and what differs is a hand's; `edit-log.ts` also says which edit an undo or a redo means. `holds.ts`: what dima has in his hand, by the signs his page gives every 5 s; an agent's edit of it is «not now» until his own edit is in the file, which ends the hold. An edit nobody can write this moment is «not now», a 503, and may be sent again by its id; a refused one never lands; `canvas-comments.ts`: what is said on its parts and empty spots, by the rules of `server/comments/`, with no round: an agent reads each word at once, and his «call an agent» only wakes its `wait`; an empty spot belongs to one drawing of the name (`drawingOf`), a part by its number to one too; `canvases.ts` finds one by its name in the repos; `says.ts` is its line in the list. git may put a link there at any moment, so every look at the file and every write asks `isLink` again. The log and the kept drawings lie in `~/.local/share/vellum/canvases/<repo>/<name>/`, never in a repo: both are public.
- `server/awake/` — a design board that runs on a canvas, locked in (ADR-0006). `find-board.ts`: which board a part means, or why none, and it writes nothing in the job; `awake.ts`: the key of each wake, the files it opens, and what every answer under it says the board may do. `http/awake-api.ts` sends them. `pictures.ts`: a picture of each board in view, light and dark apart, in the canvas's own store, `boards/`, and beside them `<board>.gone`, whose own time is since when that board is missed; a page tells every few seconds what is in view, and a new one is taken when a file that board asked for was saved and all of them were still for 5 s. The lock needs three things more: the page lets its frames show vellum's own address alone and stands in no frame itself, each frame round such a board has `sandbox="allow-scripts"`, and `guards.ts` answers `/api`, and `/boards` with no seal, to vellum's page alone. The loupe's boards have the same lock.
- `server/inside.ts` — the one rule for links: a job's file, or a board it names, goes through `inJobs` right before each open, a file among the board copies through `inCopies`. A new read or write of a job does the same.
- `server/lines/` — a file of lines on disk: added in one write, read back with a broken line named. `store/in-turn.ts`: every write of a job, one after another.
- `server/numbers/` — the hidden number of each element of a board, `data-vellum`, written into the board's file when a round is
  announced. `markup.ts` reads the file's tags; `number-board.ts` numbers one text; `put-back.ts` lines up a file that lost them all with
  the last round's copy (`~/.local/state/vellum/boards/`, or `.vellum/boards` beside copied jobs); `swap-file.ts` writes a file the
  designer may be saving; the file it took the place of is kept beside the copies until the next round, which names a save that
  went into it (`found/`, never deleted).
- `server/http/` — the server, as one request handler (`handler.ts` lists its paths): a call names its job,
  `/api/jobs/<job>/…`, `/boards/<job>/<seal>/<file>` (`boards-api.ts`; the seal is `awake/seal.ts`'s, and a link with none leads to the one that has it, in a tab at `boards.localhost`, where nothing else is served), or its canvas, `/api/canvases/<name>/…` (`canvas-api.ts`; `canvas-news.ts` and `watch-canvases.ts` tell its pages of a change, `stream.ts` is how both kinds are told). `jobs.ts`: which jobs there are, and the pages that listen to one;
  `watch-job.ts`: a changed job file, told to those pages as a server-sent event; `follow-folder.ts`: a folder that comes late or is made anew, for a job's boards and a repo's drawings; `guards.ts`: localhost's own names,
  the page's own origin, json alone, and a picture he adds as itself. `server/main.ts` listens, `server/place.ts` says where: this checkout's port and jobs.
- `cli/` — the agents' side, a file a verb: `round`, `wait`, `mark`, `replies`, `comments`, `clear`, and `canvas`, which draws (`bun run vellum --help`);
  `picture.ts` shoots a canvas's page (`agent-browser`, a tool of the mac); `words.ts` is what it prints (`vellum.ts` takes the control characters out of every print), `in-parts.ts` cuts a long print for a Monitor, which drops the rest of a line past 500 characters, the end of a print past 3,000, and whole prints past ten in a row, which come back one every 2 s: `say.ts` keeps that time over all prints of a `wait`. It reads the job's files itself and writes only through the server (`client.ts`, the one place that calls it, for a job and a drawing), which
  `ensure-server.ts` starts when it is down: the server of the checkout the command sits in, or the one `VELLUM_URL` names. `wait-core.ts` is the one `wait`: what is new, print, mark, try again; `wait.ts` tells it of a job, by its files, and `canvas-comments.ts` of a drawing, by the server. An error sets the exit code and the command ends by itself: a `process.exit` behind a print cuts it at a pipe.
- `src/asks/` — the question list: the list, one ask, its note line, the round's status, the keys, the presses. `away.ts`: which asks are settled and out of the list; it asks `isSent` and holds no rule of its own about what the designer has.
  `drafts.ts`: words typed and not saved yet, in localStorage under a key with no app name in it, and a note he gave while he changes it; `late-words.ts`: a paste that comes just after his tick.
- `src/comments/` — the comment list, one comment and its line (`adding.ts`: what was not taken into a line, and why), the line a click on a board or a drawing opens, and the writes, for a job and a canvas alike (`CommentHome`). `src/outbox/`: every press that writes is stored here first (localStorage, an entry a press) and sent from here, oldest first, by one tab at a time
  under a lock; a canvas's go by its home, `canvas/<name>`, where a job has its name. Asks and comments are drawn as if what is in it had landed, and a comment says «not saved yet»; one that is stopped changes nothing. A new way to write goes through `addPress`, never a call of its own. `steps-behind.ts`: which ⌘Z and ⇧⌘Z stop with an edit that is refused: all that may have counted on it, for working out which one meant it was wrong three times. A press waits while the server is away, answers 503 (a job file it cannot read right now) or any other 500, or has no such job; a 400 refuses it. `src/http/` (the calls) and `src/drafts/` (typed words in localStorage, a store a kind; with no room there in IndexedDB, and with none in either the line says so; each line has the time of its last change and the newest wins, and a `BroadcastChannel` tells the other tabs what localStorage could not take) serve both lists. `src/disk/`: one call on IndexedDB. `src/remembered/`: how he left a list or a drawing, a text a name in localStorage; a store's function that is a hook is named `use…`, or the React Compiler skips its call and the page breaks. `src/pictures/`: the pictures he adds, named at the drop and on their way into IndexedDB from then on (`kept.ts`: whoever needs the bytes waits there, and nothing else does; a sign in localStorage tells the other tabs that a page still has it in hand, for any of them may send the words), a line and a press hold the name alone; the outbox sends each before the words, and one that can't get there stops only what he pressed on that comment; it lets go of it once both landed, and what nothing names goes after a week. A file dropped beside a line would make the browser leave the page: `files-over.ts` stops that. `large-picture.tsx`: one of them over the page, and no key pressed there reaches the page. `src/undo/`: what he threw away or took back, offered again for ten seconds; whatever takes words away calls `offerUndo`.
- `src/tick/` — ticking, for the asks and for a comment that asks: the button and its hold, what the same hand presses just after (`just-pressed.ts`), what it pastes just after (`late-words.ts`).
- `src/words/` — words as he sees them, an agent's or his own: `links.ts` finds the web addresses in them, `linked-words.tsx` draws them, `press-link.ts` tells a press from a drag that selects (chrome begins no selection in a link), `word-card.tsx` stands a why apart. Words drawn anywhere on the page go through `LinkedWords`, or through `plainWords` where no link can stand (a button, a title, one cut line). No hidden words in them: a selection is read aloud as it is.
- `src/surface/` — pan and zoom; it is told which board to frame and knows no ask. `src/board/` — one board's frame
  and the ring on its pin; `frame.ts` alone talks to the script in a board, also for the element under the comment pointer, and `heard.ts` holds what comes back to its shape: a board can tell anything falsely, so nothing it says may answer, write or name another board; `bubbles.tsx`: the comments on it. `src/geometry/` — rects and zoom as plain functions. `src/nav/` — the path and moving along it; `came-from.ts`: the drawing he came from into the loupe.
- `src/keys/` — who has a key: one listener for the page, and `who-takes.ts`, plain functions from a press and how each part of the page stands to one act, the takers in one list with what lies on top first. A part that takes keys registers with `useKeys`; a new key is a line there and in its test, never a listener. Beside it only `answer-guard`, `new-build`, the script in a board and the loupe's own (`use-ask-keys.ts`, a live board's Esc) hear keys; a line and a dialog keep their own.
- `src/canvas/` — a drawing on the page, by React Flow, which only draws, pans and zooms: every press and selection is ours (`drawing.tsx`). `hand.ts`: what follows from a part in his hand, worked out from the drawing at every move and never stored; `use-hand.ts`: how a hold begins and every way it ends, and a new gesture goes there; `use-hold.ts` tells the server of it while it lasts; `size-handles.tsx`: the eight handles, and a press alone on one goes to what lies under it; `draw.ts` and `use-draw.ts`: the same for a new shape under his pen, by the tool that `shell/toolbar.tsx` shows; its number is the server's to give, so till that told it nobody can take the part in hand (`coming`, `client.ts`); `use-stroke.ts` is the way of his mouse with any tool, `draw-arrow.ts` and `use-draw-arrow.ts` the arrow; `use-writing.ts`: the one line of words this window has open in a part, kept by `part-drafts.ts` under a lock, so no two windows write in one; `use-part-line.ts`: what becomes of the words once it is left, and `use-refused-words.ts` puts those the server refused into it again (`src/outbox/refused-words.ts`; his `change` says in `was` what words it goes over); `held-place.tsx`: the marked section and the landing; an edit of his goes out by `editDrawing`. `use-flow.ts`: the drawing as the library takes it; `says.ts`: what is said over it. `view.ts` is the one owner of the view: what he looks at and an event go in, the moves come out, and nothing waits for a later edit; a new way to move the view is an event there. `parts.tsx`: how each kind looks; `place.ts`: the way from part to part; `marks.tsx`: the comments on it; `awake.tsx`: the one board he woke, over its part and not in it, so no edit of the drawing touches it; `open-levels.ts`: which levels he has open, in localStorage; `boards.ts`: which design boards are in the window, told to the server every 3 s, and where each picture is.
- `src/in-board/` — the one script of ours that runs in every board of the loupe, before its own (ADR-0007): where the pin and the commented elements are, the element at a spot, links held, keys told. `scripts/page-build.ts` makes `dist/vellum-in-board.js` of it, so a change there shows after `page:build`. What the two say to each other is `wire/board-talk.ts`.
- `src/shell/` — the page itself: it finds the open ask and its pin, and holds the error boundaries and the tab.

## The job and the runtime

- **the server** is `bun run start`: `localhost:5181` plus the worktree's offset. It builds the page when it is older than its source and hands it out, so a later
  page change shows after `bun run page:build` and a reload, with no restart; a server change needs one: `/api/health` tells which code runs, and the command says so when that
  is older than the checkout; it never restarts a server. A command starts the server when it is down, its log in
  `~/.local/state/vellum/`. Typed words
  are kept per address, so the page dima uses stays on `localhost:5181`. `bun run dev` is vite on the port above it,
  for work on the page: it passes `/api`, `/awake` and `/boards` to the server, which must run.
- **the jobs** are the folders with an `asks.json` under `VELLUM_JOBS`, default `~/projects/studio/jobs`. A
  worktree has no default and its server refuses to start without one: code that is not merged never writes a real round.
  The test job is `fixtures/speak`: `bun run loupe:fixture` copies the studio speak boards into
  `fixtures/speak/boards` (gitignored), plants the pins for `ask-1` and `ask-2`, and clears
  `replies/`. Tests and sixth sense rounds use a copy of it, never the studio job.
- **the drawings** are in the repos of `VELLUM_REPOS` (`:` between them; default `~/frame` and this checkout), their edits in `VELLUM_DATA` (default `~/.local/share/vellum`). A worktree has no default for either and serves no
  canvas without both. A check draws in a throwaway repo, never in frame or bytes.
- **the runtime**: every board loads `./support.js`, the Claude Design runtime. It lives at
  `.runtime/dc-runtime.js` (gitignored, ~190 kB), read from the canvas with `Artifact read <canvas
  url>` and `path: artifact-type/dc-runtime.js`; `bun run worktree:seed` copies the main checkout's into a
  new worktree. It is pinned per Design release; refresh it when
  boards render wrong. Without it the boards are blank and `/boards/<job>/support.js` answers 404.

## The designer's loop

1. write `asks.json` in the job: `round`, `boards` (the take's project folder, relative to the
   job, never outside the jobs folder), and the asks — `id` (`ask-N`), `board`, `kind`, `question`, `options`, `recommend`, `why`.
   A web link in a question, its `why` or a comment is written `[one word](https://…)`: he sees the word and it opens in a new tab; a bare address, `localhost:5181/x` too, is shortened. In an option it is short text and no link.
   Mark each pin in its board's markup as `id="ask-N"` — «target moved» is read from the file's
   text, so a pin the runtime adds later reads as moved.
2. `bun run vellum round <job>` — checks the file, stamps the round, prints one line with one link. Write that line to dima in your
   chat, once. It goes out with your comments alone too, and a second call for the same round tells of your comments no link told of yet; with none it exits 1. It writes a hidden number, `data-vellum`, into every
   element of the boards: read a board again before you edit it, leave the numbers as they are, add none yourself.
3. `bun run vellum wait <job>` under `Monitor` — one block per handover (the last open ask ticked, or
   dima's «send all» or a held tick, «send to designer» in the block), never one per answer; an ask not ticked stays. A Monitor ends after 30 minutes at most and says so: start the same one again,
   every time, as long as the round is open. dima's page shows whether a `wait` runs. A handover made while no `wait` ran is printed at the
   next start; two waits at once both print, and a new one says again what a forgotten one took.
   A `wait` that starts says in one line what was given before and is not applied or answered yet, and the calls that print it.
4. once the board changed, mark what you applied, many asks in one call, with the line the block ends on:
   `bun run vellum mark <job> ask-1@2 ask-4@1 applied v1.20`. What `wait` printed counts as read by itself. `ask-1@2` is the second
   version of ask-1 you were given; a bare `ask-1` means the last one. An ask dima changed since is named and not
   marked: read the next handover, and leave its pin on the board. Take a pin id off once its ask is applied.
   «stuck» in a block, or from `vellum round`: he answered that ask and its pin or its board is gone, so put `id="ask-N"` back on the element.
   «ask-3, answered in a comment since its pin was gone» in a block: that comment is his answer. Act on it, put the pin back, and resolve the comment.
   «taken back» in a block means: do not build that answer, the ask is open again.
   A long one comes as «part 1 of 6»: read them all before you start. A `\` at a line's end means the next line goes on with it, four spaces further in. If a part is missing, or the last one says «too long for here», run its last line.
5. `bun run vellum replies <job>` — what dima said in this round, one short block an ask. `--new`, `--round <n>`,
   `--ask <ask-id>` and `--search <text>` look through every round, `--all` prints them all (for a retro).
6. comments, dima's and yours: a handover's block brings the ones he sent, whole, and ends on the call that answers them. Any agent may read
   or answer them, each by its own name: `bun run vellum comments <job> --as <name>` lists all that is open, `claim` takes on every one that waits for an
   agent («process comments»), `answer` takes many answers in one call, `open` leaves a comment of your own: begin with your question, dima sees the first words large. When he can answer it with a yes, add `--pick "<what you would take>"`, or `--ask` with no pick: he ticks it or presses «replay», and a list then says `ticked` (do it, resolve it), `answered` (no pick of yours: do what his words say) or `replay` (`#7 reply <the next question>`, `#7 pick <yours>`). A line `picture: <path>` under his words is a picture he added: open the file, his answer may be in it alone. Resolve what you did; a `reply` is a
   question and leaves it open for dima. A handover prints a comment as it was when he sent it, so an answer may be refused because he said more: read it again. On a board made of a template `open` may name a spot the drawn board has not: then it reads «moved».
7. `bun run vellum clear <job>` once a round is worked off: finished rounds go to the Trash, and one that holds
   a reply you were not given, an open ask with replies, or a line that cannot be read, stays, by name.

## Drawing a canvas

Write a parts file in your scratch, a line a part with no place and no size, and `bun run vellum canvas <name> draw bytes <file>` lays it out as a new canvas or names what is wrong; `bun run vellum --help` has the
file's words, `layout/samples/` some of them; `mods.parts` has levels and words about each part. It draws once: from then on change the canvas by one command a part (`add`, `change`, `move`, `delete`), with your name, `--as clio`. Every id is printed with its mark, `b4~k3f9`: use it as printed, and you never go over what dima or another agent changed since; refused, you get the part as it is now and the mark to send next. `undo` takes back your own last edit, whatever it was, `redo` does it again. An `add` with no x,y finds a spot, and `canvas <name> tidy` lays all of it out anew, as one edit that `undo` takes back; a part you gave an x,y is pinned and stays, until `free`. `bun run vellum canvas <name>` prints the parts and the link for dima.
A map begins with at most nine tiles; what he may ask about is a `level` from the start, empty if need be. Asked to go deeper, `canvas <name> dig <level> <file>` draws a parts file into it and prints the link that opens it: send him that one. Dig the same level again with its ids as names to change it, `gone b4` takes one away.
What reads badly after an edit stands in its answer, «a1 runs behind b4», and `canvas <name> check` lists all of it. `canvas <name> picture [id] [light|dark]` prints the path of a png of it: look at it before you send him the link. `canvas <name> comments --as <you>` is what dima said on it, `canvas <name> wait --as <you>` under a Monitor prints a block each time he presses «call an agent»: what he drew since the last one, a line a part as it stands now, and his comments. Commit the file yourself.

## Gotchas

- React Flow draws no arrow to a node whose handle it does not know, and a node object made anew has none until it is measured: in a drag that was most frames. So each node says its one hidden handle itself (`HANDLES`), and `parts.tsx` draws the line `routesOf` gives.
- a blurred shadow or a grain on a canvas's part is drawn anew at every step of a zoom: with 2,000 parts that was a frame of 109 ms. A node or edge object made anew draws its part anew, so `use-flow.ts` keeps them.

- **`agent-browser press <key>` sends ~480 keydowns**, and each one is an answer. Drive keys with
  one dispatched `KeyboardEvent` (`vellum-run`).
- a browser holds six connections to one address for all its tabs, and an event stream keeps one: a tab in the
  background closes its own and asks every 15 s instead (`src/http/follow.ts`).
- the wheel is ours, not the library's (ADR-0001): a pinch or ⌘-scroll zooms around the pointer, a
  plain scroll pans. On a `react-zoom-pan-pinch` bump, check `setTransform` and `Virtualize` still
  take the same arguments.
