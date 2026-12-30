# vellum

Where the designer's questions reach dima, each one pinned to an element on a live screen and answered in place, and where he and the agents draw how something works.

## Language

**Lens**:
The mode of vellum for design work: a design's screens with the designer's decisions beside them.
_Avoid_: loupe (its name before), the app (that is vellum)

**Design**:
One app being designed in studio (`studio/designs/<app>/`); its screens and decisions belong to it. Every link and every call names its design.
_Avoid_: job (its name before), project, blueprint (that is a drawing)

**Canvas**:
The one large surface things lie on, a design's or a blueprint's: what he pans and zooms. A drawing is no canvas, it is a blueprint.
_Avoid_: desk (that is its look)

**Designs folder**:
The one folder whose designs a server holds: studio's for the main checkout, a folder of copies for a worktree or a test.
_Avoid_: root, workspace

**Server**:
The one program that writes a design and tells open pages what changed. Each checkout has its own; the page and the command only talk to it.
_Avoid_: api, backend, dev server (that is vite, for work on the page)

**Take back**:
His own comment gone from the page, while no agent has answered it; an agent that read it is told. «undo» gives it back.
_Avoid_: delete, remove

**Throw away**:
Words or a press of his that the server never got, gone from this browser. «undo» gives them back.
_Avoid_: discard, dismiss

**Screen**:
One artboard of a design, a `.dc.html` file, rendered live from the studio files. Locked in: its script reaches its own folder and nothing of vellum.
_Avoid_: board (its name before), frame, comp, the glass he looks at (that is the window)

**Decision**:
One question from the designer to dima, pinned to an element on a screen: a pick, a confirm, a compare or an open question, with a recommendation. One written before the word changed keeps its id, `ask-3`; it is found by its number, and everything shown says «decision-3».
_Avoid_: ask (its name before), comment, question (as the record), ballot

**Pin**:
The element a decision points at, marked `id="decision-N"` in its screen; the id comes off when the decision is applied.
_Avoid_: anchor, marker

**Round**:
The set of decisions the designer writes at once; dima gets one link per round, in the chat, and the designer gets the answers back in handovers.
_Avoid_: batch, phase

**Handover**:
What dima's press gives the designer, all at once, and wakes it with: never a tick by itself. It takes every decision ticked or taken back since the one before and leaves the others; a decision its round dropped goes as it stands, since nobody can tick it any more. It names the replies it takes, so what was sent never depends on time. The comments with a word of dima's that the designer has not read go with it, or alone.
_Avoid_: submit, push

**Reply**:
One thing dima said about a decision — a pick, a note, a tick, several at once, or a reopen — one line in the log.
_Avoid_: entry, record

**Log**:
The design's `replies/round-<n>.jsonl` files: every reply, handover, delivery and applied, one line each, only ever added to; a reply sits in the round it was said in. Everything the app shows is read from it.
_Avoid_: history, archive, database

**Answer**:
Where a decision's replies leave it — the option he picked, by its words, or «you decide», plus a thread of notes. It counts once the decision is ticked. A note never clears the pick.
_Avoid_: vote, verdict

**Tick**:
Dima's word that a decision is answered: it makes the decision **ready**. A pick or a note alone leaves the decision open, and any change after the tick takes it off, until he brings back what the designer has; the tick needs a pick, «you decide» or a note. On a comment that asks it is a yes, to the agent's pick when it has one, and needs nothing else; with no pick and words of his beside it, those words are the answer.
_Avoid_: submit, confirm, approve

**Taken back**:
An answer the designer has and dima unticked or reopened. It waits like a ready decision, and the designer is told once; ticked again unchanged it stands as it was and nothing is told. One with another pick or new words is **changed**: the designer keeps the one he ticked last, or gets it at its next look, and hears of nothing else until dima ticks the new one. Picked anew after a reopen it stays taken back. A comment is taken back when dima removes it before any agent answered; an agent that read it is told.
_Avoid_: revoked, cancelled

**Settled**:
A decision that is done with: the designer has dima's answer as it stands, and nothing about it waits for him or for a new pin. The list leaves settled decisions out until he turns them on.
_Avoid_: processed, stale, archived, resolved (that is a comment)

**You decide**:
A choice every decision has beside its options: dima leaves the pick to the designer. With a note and no option it is his own answer, and the designer reads it as that. It is stored as a field of its own, never as an option's words.
_Avoid_: skip, no answer

**Note**:
One line dima adds to a decision's answer with a tick, with its time; notes stack oldest first. One he edits stands in the place of the old one, and the log keeps both; none is ever overwritten, a reopen included.
_Avoid_: comment, message

**Draft**:
Words typed and pictures added in a line, kept in the browser. A decision's go with its tick alone; a comment's are saved as he leaves the line, and under one that asks they wait for the tick. It belongs to the question, a decision's or a comment's, not to the id or number alone.
_Avoid_: unsent note

**Set aside**:
Words he half typed for a question that an agent changed since. They stand above the line, answer nothing, and one press puts them back.
_Avoid_: archived, old draft

**Press**:
Anything dima does that writes: a pick, a tick, a hold, a reopen, a send, a word on a comment. It has an id of its own, so the server takes it once however often it is sent.
_Avoid_: action, event, mutation

**Not saved yet**:
A press the server does not have: held up because nobody answers, or refused because the design changed since. It is kept in the browser, for all tabs, until it lands or he throws it away.
_Avoid_: pending, offline, not sent

**Staged**:
Saved and not handed over yet, ticked or not; only the ticked ones go.
_Avoid_: pending, queued

**Decision states**:
open (a pick with no tick, or an answer taken back, included): it waits for him → sent (ticked, called or not) → read (a `wait` or `replies --new` printed it) → applied (its screen changed), which its mark calls «built»; one that is read can be reopened, and keeps its pick. A decision whose round was cleared is «cleared»: neither open nor answered.

**Clearing**:
Moving a finished round's file to the Trash, by `vellum clear` or by hand. `vellum clear` keeps a round while it holds a reply the designer was not given, an open decision with replies, an answer he touched again later and has not sent anew, or a line nobody can read; a file deleted by hand is gone with all in it.
_Avoid_: archive, reset

**Ring**:
The highlight vellum draws over a pinned element when a deep link opens it; drawn by the app, never injected into the screen.
_Avoid_: focus ring, outline

**Lamp**:
The one purple mark of the panel, a dot on a decision that waits, a ring round the mark of an open one that waits no more, its number on a comment: it is on what is open, or on the first thing that waits for dima, and on a design that waits. The ring and the line to it are its light.
_Avoid_: dot, badge, highlight

**Fold**:
To close the open decision or comment of the list, by a click on its head or `←`: the row stays, and the view of the screens does not move. The panel is put away, never folded.
_Avoid_: collapse, minimise

**Hidden number**:
Six random letters and digits on each element of a screen, in the screen's own file (`data-vellum`), written by `vellum round` and never shown. The element keeps it for life, so a comment finds it again.
_Avoid_: id, stamp, key

**Spot gone**:
The state of a decision whose pin is gone from its screen's current revision. The decision is locked until the designer pins it again: it takes no answer and is left out of every count and handover. An answer ticked before that is **stuck**: it goes with the next call after the pin is back, and the designer is told by name. A decision whose screen left the canvas is locked the same way, «screen gone».
_Avoid_: target moved, broken, stale (alone)

**Topic**:
The words that opened a comment. They stand first in the list, larger than all else; what the comment is on stands last.
_Avoid_: title, subject

**Comment**:
Words on one element of a screen, or on a part or an empty spot of a blueprint, by dima or an agent, with the answers under it. It has a number of its own in the design or the blueprint, `#5`, never given out again, and it outlives the round.
_Avoid_: decision (that is the designer's question with options), note, thread

**Comment that asks**:
An agent's comment it opened as a question to dima, with its own pick or none. He ticks it, asks for a replay, or writes; the agent's next question stands under the same number.
_Avoid_: decision (that is the designer's, with options), poll

**Replay**:
Dima's word that a comment that asks needs another round: the question comes back changed, with his words in mind.
_Avoid_: retry, reject, no

**Added picture**:
A picture dima put with his words on a comment. It has a name of its own, a file beside the comments, and is safe in the browser until the server has it.
_Avoid_: attachment, image, picture (alone: that is also a screen's or a blueprint's)

**Turn**:
Whose word a comment waits for: an agent's after dima spoke or anybody reopened it, dima's after an agent spoke, nobody's once it is resolved. One that asks waits for dima until he ticks it or wants a replay, whatever he wrote; one he opened again after it was resolved waits for an agent.
_Avoid_: status, assignee

**Claim**:
An agent's word that it is on a comment, so no other agent answers it. It ends with the answer, or after ten minutes.
_Avoid_: lock, assign

**Told**:
Somebody who has to hear an answer has it: the designer by a call or a look of its own, the agent that asked in a comment by a look. What was told is news once he takes it back; what was not leaves no trace.
_Avoid_: seen, notified

**New to the designer**:
A comment with a word or an act of dima's that no call carried, the designer has not read and no agent answered or resolved since: «wake the designer» is there for it. On a blueprint it is «new», to any agent.
_Avoid_: unread, pending

**Standing**:
Where dima's last word on a comment is, in a word or two on its row: sent, or on a drawing not read yet; the designer has it; read by clio; clio is on it; waiting for clio. On one that asks «ticked» or «replay» stands before it, or «not ticked». Nothing stands there once it is his turn.
_Avoid_: state, status

**Listening**:
A `wait` of the design or the blueprint runs right now, so a handover reaches its agent within seconds; on a blueprint dima makes one with «wake an agent». With none the page says «called 13:20, waits for the designer» once he called, on a blueprint «called 13:20, waits for an agent», and the next `wait` gets it at its start.
_Avoid_: online, connected

**Needs you**:
The comments whose turn is dima's, first in the list, and counted on its tab.
_Avoid_: inbox, waiting (alone)

**New answer**:
A comment an agent resolved that dima has not looked at. It keeps its place and its bubble until he opened it and left it, or pressed «mark all read».
_Avoid_: resolved and new, seen, done

**Bubble**:
A comment's number, drawn at the corner of its element, the same size at every zoom. `n` takes them all away and puts them back.
_Avoid_: pin (that is a decision's), marker, badge

**Moved comment**:
A comment whose element is not in the screen any more; on a blueprint its part or section, and the page says «gone». It keeps its words, sits on no other element, and is back on its own once that returns.
_Avoid_: orphan, lost

**Blueprint**:
A drawing an agent makes for dima, or he himself, one file in a repo: parts and the arrows between them. It has a name of its own across all repos, and belongs to no design.
_Avoid_: canvas (its name before), screen (that is a designer's artboard), diagram, map

**Part**:
Anything on a blueprint: a box, a circle, a text, a section, a design's screen or an arrow. Its id, `b4`, says its kind and is its own for good.
_Avoid_: node, element (that is on a screen), shape

**Awake**:
A design's screen on a blueprint that runs, the one dima woke: it has the pointer and the keys until he lets it go. Locked in, it reaches its own folder and nothing of vellum.
_Avoid_: live (that is a screen in the lens), active, open

**Parts file**:
A drawing as an agent writes it, a line a part and a line an arrow, with no place and no size. A blueprint is drawn from it once.
_Avoid_: source, script, spec

**A part's mark**:
The sign behind an id as the command prints it, `b4~k3f9`: how that part stood at that moment, and with it what a delete would take along. Sent back with an edit it says what its writer had seen.
_Avoid_: version (an answer's, `decision-1@2`), hash

**Not now**:
The answer to an edit while nobody can write the drawing's file, or while dima has the part in his hand: nothing was done, and the same edit may be sent again. A refused one never lands.
_Avoid_: refused, failed

**Level**:
A section that opens and closes. Closed it is one tile that says how much it holds, and that is how the file has it; opening it writes nothing. Open it lies over the drawing, one at a time, and what is open in it over that.
_Avoid_: group, layer, folder, collapsed section

**About**:
What a part is about, in a few sentences an agent gives it. He reads it on a card of its own once he picks the part.
_Avoid_: description, details, tooltip

**Dig**:
To draw a parts file into one level of a blueprint that is there. What was in it keeps its id and its comments, and moves only to make room.
_Avoid_: expand, zoom in, merge

**Fault**:
One thing that reads badly in a drawing, named with its parts: an arrow behind a box, words that are cut, two parts on each other.
_Avoid_: error, warning

**Tidy**:
To lay a blueprint or a section out anew in the order it is read now. What is said in it stays, only places and sizes change.
_Avoid_: format, auto-layout, clean up

**Pinned part**:
A part whose place somebody gave. A tidy leaves it there and lays the rest out round it, until it is freed.
_Avoid_: locked, fixed

**Placed by dima**:
A pinned part that his own hand put in its place, by the mouse or by keys. It stays there: a layout goes round it, and an edit that needs its room is refused by its name. An agent reads it in the list of the parts.
_Avoid_: his part, dragged

**Hold**:
A part in his hand, from the press to where he lets go. All else stands as he saw it till then, and no agent changes that part or a section round it.
_Avoid_: drag (that is the mouse's alone), grab

**Tool**:
What a press of the mouse means on a drawing: to pick, to draw a box, a circle, a section, a text, an arrow or a plain line, or to comment. One is on at a time, each has a letter.
_Avoid_: mode, pen, brush

**Frame**:
What he draws over empty room with no tool on: it picks each part it touches.
_Avoid_: marquee, lasso, selection box

**Handle**:
One of the eight small squares round the picked part, by which he makes it larger or smaller: four corners, four sides.
_Avoid_: grip (that is an arrow's), knob, resizer

**Grip**:
One of the two round marks at the ends of the picked arrow, by which he puts that end elsewhere.
_Avoid_: handle (that is a part's), dot

**Head**:
The bar at the top left of every page: the mode, the two modes side by side, `?`, the gear, and last the name of what is open.
_Avoid_: header, title bar, logo

**Panel**:
What stands at the side of a page: the decisions or the comments, put away and back with `p`. **A part's panel** is the small one beside the picked part, with its colour, its letters and its look, or an arrow's kind.
_Avoid_: sidebar, inspector, popup

**Landing**:
The place a part in his hand will take once he lets go.
_Avoid_: drop spot, target

**Picture**:
A png of a blueprint as dima sees it, for an agent to look at.
_Avoid_: screenshot, export

**Section**:
A part that holds other parts. They move with it and go with it.
_Avoid_: group, frame, container

**Edit**:
One change to a blueprint by one command, with an id of its own, so it lands once however often it is sent.
_Avoid_: press (that is dima's), operation

**Loose end**:
An end of an arrow on no part: a spot in a section or on the desk, `40,80 in s1`. It goes nowhere yet, until dima or an agent joins it.
_Avoid_: dangling end, free end (that one is on a part, and the layout picks where)

**Stray arrow**:
An arrow or a line with a loose end, or two: it is drawn, and goes nowhere yet.
_Avoid_: loose arrow, dangling arrow, unconnected arrow

**Place of an end**:
Where on its part an arrow ends: a side and how far along it, `right 25`, or the `centre`. An end with none is picked by the layout, anew each time.
_Avoid_: anchor, port, connection point

**Colour**:
One of five a part or an arrow may have, by name: none, blue, green, yellow, red. What it means is the drawing's own.
_Avoid_: tint, theme, status

**Settings**:
What is true on every page of vellum, behind the gear in the head, or `,`: today the theme alone. What is set on one part stands in the panel beside it.
_Avoid_: preferences, options

**Letters**:
How large a part's words are: small, normal or large. Normal stands in no file.
_Avoid_: font size, text size

**Arrow that lost its end**:
An arrow to a part that is not there any more. It stays in the file and is named, not drawn; `looseArrows` in the code finds these.
_Avoid_: loose arrow, stray arrow (that one is drawn), broken arrow, orphan

**Kept drawing**:
A blueprint as it was before git or a hand replaced it, one of the last twenty, or before dima deleted it; it can be recovered.
_Avoid_: backup, version (that is the file's format)

**Deleted blueprint**:
One dima deleted, whole in the archive, with its last drawing and all that was said on it. It is called what it was, and its name is free for others.
_Avoid_: removed, archived

**Archive**:
All the deleted blueprints, under the list of the others. It is of blueprints alone.
_Avoid_: trash, bin, history

**Recover**:
To bring a deleted blueprint, or a kept drawing, back as it was. Where a live one has the name, the one that comes back takes another.
_Avoid_: give back, restore
