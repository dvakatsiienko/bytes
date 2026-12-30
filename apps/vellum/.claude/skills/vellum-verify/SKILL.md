---
name: vellum-verify
description: Load BEFORE you verify a vellum change or report one done — «verify lens», «check the ftr lines», «does the ring hold», codie's «final», a sixth sense round on apps/vellum.
---

# verify vellum

The kit drives every `FTR.md` line on a private server and a private copy of the test design, and
prints one `✅` or `🐞` line per check. How to start, drive and stop the app by hand is
`vellum-run`; this skill is the walk.

## the walk — every change

📌 call `kit.sh` by its literal path and keep probes in scratch files: a worktree-isolated session refuses a computed command name (`$K walk`) and an inline `agent-browser eval` (BYT-117 codie, ~6 refused calls).

From the tree under test (paths relative to `apps/vellum`):

```bash
K=.claude/skills/vellum-verify/kit.sh
$K start                      # prints design=<dir> port=<port> pid=<pid>
$K walk <port> <design>          # one line per ftr check, then `ftr: <n> ✅ · <m> 🐞`
$K stop <pid> <design>
```

- the kit sets `VELLUM_URL` to its own server for every verb that takes a port, so no command it runs starts or
  reaches another one; `start` builds the page when it is older than its source.
- each run takes a hundred ports that no other run has, so any two go side by side; a verb that needs a server of `start` wants the port it printed.
- `start` copies `fixtures/speak` without its answers, so every walk begins at three open decisions. It
  never touches `fixtures/speak` itself or the studio design.
- a run over 20 s starts in the background and the work goes on; until the commit only the tests your change reaches, `vitest --changed`; the whole suite once, at the end.
- a check finds a part of the page by its `data-` mark or its words, never by a class: a new look must not turn it red.
- the walk keys with one dispatched `KeyboardEvent` and pinches through CDP `Input`, never
  `agent-browser press` (~480 keydowns, each one an answer).
- a new or changed ftr line gets its check in `walk` in the same commit, and a probe in `probes/`
  when it reads the page; a line the kit cannot drive stays ⬜ with the reason in the report.

Done when every line the change touched prints `✅`, and the report quotes the `ftr:` line.

- 📌 a fresh tree needs no hand step: `bun run worktree:seed` copies `.runtime/dc-runtime.js` from the
  main checkout, and `start` builds the fixture screens when they are missing.

## the edge checks — on the same server, after the walk

Each prints one `✅` or `🐞` line and exits 1 on any 🐞. Each `red:` line is the planted defect that
turned it red once — swap that line, run the check, put the line back. `$K red-anchors` tells which of them are gone from the code. A change to a check is
proven the same way. `broken` and `parallel` write to the design: each of them, and a walk after
them, needs a fresh `start`.

- `$K typed <port> <design> <pid>` — **typed words**: a half-typed line through a reload, another decision, a press on
  the desk, Enter, a dead server the tick outlives, and a reused decision id, and an open page through a restart. It stops the server `<pid>` and starts its own, whose
  pid it prints: `stop` that one. It answers decisions, so it wants a fresh `start`.
  - red: `src/drafts/index.ts` `localStorage.setItem(key, text);` taken out → `🐞 typed words, a reload — «»`
- `$K ticks <port> <design>` — **the question list by real presses**: pick and unpick, the tick, the hold, the last
  tick with words half typed in a second tab, an answer taken back, a long question whole at two widths. It adds three
  decisions to the design, so it wants a fresh `start`.
  - red: `src/tick/use-hold.ts` `if (performance.now() - pressedAt < TAP_MS) on.tap()` → `on.tap()` → `🐞 5c a hold`;
    `server/store/design-writes.ts` `if (ready && input.isReady && input.sendNow)` → `if (ready && input.isReady)` → `🐞 5d the last tick`
- `$K comments` — **comments both ways**, about 40 s: twenty by hand on four screens, a batch claimed and
  answered, «needs you» and «new answers» (before 29 Dec «resolved, new»), the handover with picks and comments in one block, words changed and taken
  back, forty on one screen, an element that goes and comes back, an answer typed to a dead server, words cut off with their page. It starts and stops
  two servers of its own, and drives the real command.
  - red: `src/comments/comment-panel.tsx` `if (left?.isNew && !hasScreenKeys())` → `if (!left)` → `🐞 10c opened by its link`; `isInLine || ` taken out → `🐞 an agent resolves`;
    `src/screen/bubble.tsx` `openInPlace(event);` → `handleLinkClick(event);` → `🐞 10f forty on one screen`
- `$K asking` — **a comment that asks him**, on a design and on a drawing side by side, about 45 s: tick, replay, a hold, words
  with no tick, a next round with words half typed for the one before, keys alone, a key while a screen has the focus, a dead server with a second tab, a tick on the round before
  - red: `src/nav/answer-guard.ts` `if (!held || isTyping(event.target)) return;` → `return;` → `🐞 a key while a screen has the focus`;
    `src/outbox/unsaved-presses.tsx` `isGone || isOfSeveral(press) || (isMark(press) && !lacksPicture(press))` → `isGone` → `🐞 a tick pressed on the round before`
- `$K words` — **web links in vellum's words, and the card of a why**, about 25 s: a press, the keys, a hover, a copy, a half-typed line, a given note,
  a closed row, the three-line fold, a drawing. It starts and stops a server of its own
  - red: `src/words/linked-words.tsx` `target = '_blank'` taken out → `🐞 a press opens a new tab`; `onMouseDown` taken out → `🐞 words half typed stay in the line`
- `$K comment-pictures` — **the pictures he adds**, about a minute: a full browser, a real drag by chrome's own protocol, a paste, one taken out,
  refusals, a drop beside the line, another window, a reload, the agent's paths; a dead server with two of 15 MB, one killed in the middle, two pages; a send and a reload right behind a drop, one that never gets there. A new comment on a drawing takes one in `$K blueprint`.
  - red: `src/shell/main.tsx` `guardDrops(window);` taken out → `🐞 a drop beside the line`; `src/comments/adding.ts` `addPicture(name, about, picture.name);` → `picture.kept.then(() => addPicture(name, about, picture.name));` → `🐞 Enter pressed right behind a paste`;
    `src/outbox/outbox.ts` `lacksPicture({ ...press, refused: why })` → `false` → `🐞 a server that can’t keep the picture`;
    `src/comments/adding.ts` `if (isPressed(draft.key)) return;` taken out, or `src/pictures/kept.ts` `return held.some((lock) => lock.name === lockOf(name));` → `return false;` → `🐞 a disk that keeps no picture`
- `$K pins` — **a moved target says so**, and what goes away under him, about 25 s: a pin, a question, a cleared round, a screen and its file, a half-written
  `decisions.json`, a browser with no room. It starts and stops its own server
  - red: `server/store/design-view.ts` `threads.locked.has(thread)` → `false` → `🐞 an answer whose pin went away`; `src/http/index.ts` `response.status >= 500` → `response.status >= 504` → `🐞 a press on a half-written decisions.json waits`
- `$K still` — **the view in every frame**, about 20 s: a refresh on a decision, where he panned to and on a comment, a design's bare link, and a trip far, near, with reduced motion and with a scroll that coasts through it
  - red: `src/surface/surface.tsx` `const view = kept?.view ?? framedIn(size);` → `const view = framedIn(size);` → `🐞 a refresh on a decision`;
    `src/surface/surface.tsx` `!isFarTrip(from, view, sizeOf(wrapper))` → `true` → `🐞 a far screen fades over`;
    `else if (run.began < askedAtRef.current) return;` taken out → `🐞 a scroll that coasts through a far trip`;
    `if (isZoom) askedAtRef.current = 0;` → `if (isZoom) void 0;` → `🐞 a zoom ends the trip`
- `$K first-pick` — **the first pick holds**, about 40 s: twenty refreshes over two tabs, each with another option picked at once; the news a second late and out of order
  - red: `src/outbox/outbox.ts` `...leaving.map((press) => ({ at: nextStep(), press })),` taken out → both `🐞`, all of the 20
- `$K line` — **the line from the panel to the spot**, about 25 s: read after every paint of a pinch, a drag, two glides and a scroll, at
  three zooms: one piece, ends on the ring, or on an arrow at the edge the spot lies behind. red: draw it in `requestAnimationFrame` on a move
- `$K chat [folder for shots]` — **an open comment as a chat**, about 10 s: his words at the right, an agent's at the left, one size, a name where the speaker changes, the time on hover, what an agent would take and his tick in their bubbles, the chip, at 1440 and 390
  - red: `src/comments/chat.tsx` `isHis ? 'items-end' : 'items-start'` → `'items-start'` → `🐞 1440 his words stand at the right`; `words[ index - 1 ]?.by !== word.by` → `true` → `🐞 1440 the name stands once`
- `$K tie` — **what ties an open comment to its spot**, about 50 s: line and corners on three kinds of art, away after 5 s, off and on by the number and `esc`
  - red: `src/shell/tie.ts` `root.dataset.rests = '';` taken out → `🐞 the view stood still`; `src/keys/who-takes.ts` `now.tie?.isOn ? [ 'tie', 'hide' ] : undefined;` → `undefined;` → `🐞 \`esc\` turns them off`;
    `src/screen/bubble.tsx` `tie();` taken out → `🐞 its number on the screen`;
    `src/screen/screen.tsx` `new Event(RING_MOVED_EVENT)` → `new Event(MOVED_EVENT)` → `🐞 the element walks by itself`
- `$K design-cards` — **the list of designs**, about 25 s: five made-up designs, wide and narrow, light and dark: a quiet one says nothing, one that waits says its first question or comment and bare numbers, the comments' in a drop
  - red: `src/shell/design-list.tsx` `decisions[ 0 ]?.question ?? firstNeedsYou` → `firstNeedsYou` → `🐞 one that waits`
  - the lists of drawings are parts of `$K hand`, alone `node probes/blueprint-list.mjs <port>` and `node probes/blueprint-rename.mjs <port>`:
    red: `server/blueprint/blueprints.ts` `{ outline: outlineOf(read.blueprint), says` → `{ says` → `🐞 a drawing shows its own shapes`; `src/outbox/outbox.ts` `press.storeId !== storeId,` → `false,` → `🐞 none of it lands on the later drawing`; `cli/blueprint-comments.ts` `const meant = storeId === undefined ? {} : { [ STORE_ID ]: storeId };` → `const meant = {};` → `🐞 a \`wait\` of the deleted one`; `src/shell/deleted-blueprints.tsx` `props.hasTwin ?` → `false ?` → `🐞 two of one name say their hour`; `if (typed === '' || typed === name) return false;` → `if (typed !== undefined) return false;` → `🐞 its name is free at once`; `server/http/blueprint-news.ts` `(meant) => meant === undefined || meant === storeId,` → `() => true,` → `🐞 a \`wait\` of the deleted one`; `src/blueprint/client.ts` `all?.filter((one) => one.name !== name),` → `all,` → `🐞 an undo pressed at once`; `src/shell/blueprint-page.tsx` `key = { view?.storeId }` taken out → `🐞 what he cut in a drawing that is deleted since` (`$K hand`'s `blueprint-copies cut`)
- `$K full` — **a browser with no room left**, about 30 s: what the page says then, and words an older build left in its other store: alone, beside other words of that line, thrown away, with no room for them
  - red: `src/drafts/index.ts` `const whole = texts.find((one) => hasAll(one.draft, draft));` → `const whole = texts[ 0 ];` → `🐞 the line is ticked` and `🐞 two tabs with words of their own`;
    `took: [ idOf(there) ]` → `took: []` → `🐞 ticked, they come back in no tab`
- `$K locked` — **a screen can't act as vellum**, about 40 s: its own script tries to read and to write in the lens, in the list of designs and in a tab, tells false
  keys and places, leads its frame away, and four screens stand over a restart. A check looks into a screen with `inScreen` (`probes/drive.mjs`), never from the page.
  - red: `src/comments/comment-panel.tsx` `left?.isNew && !hasScreenKeys()` → `left?.isNew` → `🐞 a live screen that steps through`
- `$K two-hands` — **his words between two hands**, about 50 s: a double press on the last tick, a second tab on
  his half sentence, a cut line of his answers, a tick and the button with the server away, another agent's question, a refused tick with an answer behind it
  - red: `src/decisions/use-save-answer.ts` `if (!isResting(tickOf(decision))) save(decision, { isReady: false })` with no `if` → `🐞 a double click on the last tick`; `src/comments/client.ts` `isTypedHere(name) && saveLine(name, kind)`
    → `saveLine(name, kind)` → `🐞 a second tab that leaves by j`; `wire/comments.ts` `&& !isForAsker(comment)` taken out → `🐞 his answer to another agent`
- `$K told` — **what the page says of a tick and a call, against the server**, about 40 s: another agent's look, a sent pick brought back,
  a tick that landed as the server died, a tick put back with the server away, a resolve behind a refused tick, a late paste, a call the server hangs on, a hold over a press that lands, another pick under a held tick, a pin that is gone, two tabs
  - red: `src/tick/tick-button.tsx` `key = { props.holding }` taken out → `🐞 another pick while the tick is held`; `wire/decision-state.ts` `isSettled({ pick, ready: true, youDecide }, said.notes, told)` → `false` → both `🐞 another option on an answer`; `src/decisions/round-status.tsx` `{ isSending || !call ? (` → `{ !call ? (` → the second `🐞 a call on its way`; the first eight on `fab682d7`. The kit serves the tree the shell stands in, so an old build is tried from its own folder
- `$K sitting [old app] [design]` — **«your words must never get lost»**, about a minute: one long sitting with two tabs, a second server,
  two restarts, a late picture and an agent that asks twice, every word he typed looked for at its end, in the log or in sight. `old app`, the `apps/vellum` of the build that is live,
  adds what that build left in the browser, opened by this one. `design`: over a copy of it, dima's own cv design as well. Run with both before a build goes live
  - red: `src/outbox/outbox.ts` `localStorage.setItem( PREFIX + press.place, inOldNames(JSON.stringify(press)), );` taken out → all five; `src/pictures/kept.ts` `takeInHand(name, file);` → `inHand.set(name, file);` → `🐞 a word and a send wait out a dead server, and a large picture`
- `$K edit` — **a note he gave, changed**, about 30 s: before and after the designer read it, half changed over a reload, rubbed out,
  «keep the old words», «delete» and its undo, where the two buttons stand, a note alone and «you decide», a long one, words pasted just after the tick and too late
  - red: `src/tick/late-words.ts` `if (performance.now() - ticked.at > LATE_MS) return;` taken out → `🐞 after five seconds a paste`; `src/decisions/decision-order.ts` `isOwnAnswer` → `false` → `🐞 a note with no option, ticked`; `src/decisions/use-save-answer.ts` `if (!note || isResting(notesOf(decision))) return;` → `if (!note) return;` → `🐞 «delete» takes one note away`
- `$K notes` — **nothing under the line where he types**, about 20 s: decisions with two notes, four choices and a long why, opened one after the other at two widths, and a note he adds; every button in sight is hit at its middle
  - red: `src/decisions/decision-list.tsx` `restOverLine,` taken out → `🐞 at 390 px the two notes`; `src/decisions/over-the-line.ts` `if (!note && isAtEnd && topOf(decision) < topOf(list))` → `if (false)` → `🐞 at 390 px no choice`
- `$K numbers` — **comments on or off**, about 20 s: far out, by `n` and by the button, over a reload, one opened from the panel, `c`, and `n` in a line; on a drawing `blueprint about` does it
  - red: `src/surface/surface.tsx` `props.hasNumbers || number === props.openComment` → `true` → `🐞 \`n\` takes every trace`; `src/shell/comment-pointer.tsx` `if (canPoint && !isPointing) numbers.remember('all', '');` taken out → `🐞 \`c\` turns them all on`
- `$K rows` — **a row of the panel's list**, about 40 s: the four marks by name, a settled one whole, a click on a head, a drag over it, the arrow keys, «3 wait for you», the same on the comments, at two widths; a digit and Enter after `→`
  - red: `src/nav/history.ts` `navigate(path, IN_PLACE);` → `navigate(path);` → `🐞 at 1440 px a click on the head`; `src/nav/history.ts` `if (foldedAt !== undefined) leadOn(foldedAt, true);` taken out → `🐞 at 1440 px a double click`; `src/keys/use-row-keys.ts` `onceDrawn(() => row.focus({ preventScroll: true }));` taken out → `🐞 at 1440 px unfolded by →`; `src/decisions/decision-list.tsx` `...notes.map(({ id, text }) => ({ id, text })),` taken out → `🐞 at 1440 px a settled one shows`
- `$K settled` — **settled decisions step aside**, about 35 s: a send, a reload, the walking keys, the switch by its key, the mouse and Space, a second tab, another design, a new round, all settled, and a settled one in full at three widths
  - red: `src/decisions/away.ts` `const isAnew = before.isShown || isNewRound;` → `const isAnew = true;` → `🐞 two sent in one press`; `src/decisions/use-decision-keys.ts` `shownDecisions(decisions, settled.hidden, active?.id)` → `decisions` → `🐞 the walking keys`
- `$K undo` — **what he throws away comes back**, and the list under his hand, about 40 s: a click and a drag on a
  closed row, the panel put away and back, `r`, a comment taken back, a press thrown away, an offer that ends
  - red: `src/nav/history.ts` `getSelection()?.isCollapsed !== false` → `true` → `🐞 a drag over a closed question`;
    `wire/comment-state.ts` `Object.assign(comment, comment.before)` → `dimaSpoke()` turns the test «gives a comment back» red
- `$K agents` — **the agents' side when the server goes away under it**, about 30 s, no browser: the real `wait` on a design and on a drawing,
  through a door that drops the call after a print, or stopped while it prints a long send; a wrong name between two handovers, and a list of 100 kB with a wrong number behind it, through a slow pipe
  - red: `cli/vellum.ts` `process.exitCode =` → `process.exit(…)` → `🐞 a long list with a wrong number`; `cli/blueprint-comments.ts` `fresh.slice(0, 1).map` → `fresh.map` → `🐞 two long sends on a drawing`; the four orders of the core are planted in `cli/wait-core.test.ts`
- `$K long` — **a long handover**, about 10 s, no browser: 40 answers in one send, 30 long comments in another, no part that a
  Monitor cuts, and the last line and the mark line run as printed
- `$K bar` — **who listens**, and where his words are, about 20 s: a `wait` that starts and is killed, one comment from «sent» to
  «clio is on it», an answer that waits for clio, the button that wakes: after two ticks, after comments alone, after a reopen, with nobody there, a call of another day at two widths, and another pick on a read answer; a dead server
  - red: `server/http/designs.ts` `design.waits.add(res)` taken out → `🐞 who listens`; `wire/comment-state.ts` `askerOf` giving `undefined` → `🐞 his answer to clio`; `src/decisions/round-status.tsx` `hasAnswer && 'key-lit'` → `false && 'key-lit'` → `🐞 all ticked`; its `whitespace-nowrap` out and `<LastCall>` back behind that `div` → `🐞 «2 wait for you»`
- `$K blueprint` — **a drawing an agent makes**, part by part side by side, about a minute: the command with a server killed under twenty
  edits, a parts file drawn, tidied, taken back and shot, what agents say on it, dima's comments by real presses on the page, how wide words are, the page at two widths and
  themes, what git does under an open page, the store killed at five points, a hostile design's screen that must reach nothing, the screens' pictures and when a new one is due, a screen that is woken (`awake`) screens that are gone (`gone`), what still says a name from before the rename: the command, a link, Back, an open page (`old-names`), levels opened, closed and dug (`levels`), an open level over the rest, every frame read (`over`), the card that says what a part is about (`about`) and where it stands (`card`), what a closed level shows before it is opened (`peek`), and who has a key where two parts of the page want it, his line, his view and the focus (`keys`). All in throwaway repos, its own servers on ports of its hundred. 2,000 parts in a real
  window is no part of it: headless draws at another speed.
  - red: `server/awake/pictures.ts` `if (isGone(screen)) return false;` taken out → `🐞 its last picture stays`; `src/theme.css` `.awake` `overflow: clip` → `hidden` → `🐞 a screen that scrolls`;
    `server/blueprint/unseen.ts` `if (was && isSameIn(field, was, now)) continue;` → `if (was) continue;` → `🐞 an id with its mark`;
    `src/keys/who-takes.ts` `if (press.isAgain || !comments?.open) return undefined;` → `return undefined;` → `🐞 Enter on a comment of a closed level`;
    `src/nav/keys.ts` `else currentTarget.blur();` taken out → `🐞 after «zoom in» by mouse`;
    `src/nav/history.ts` `window.addEventListener('popstate', renamePath);` taken out → `🐞 Back onto an old address`
- `$K head` — **the one head**, under a minute: all four pages at eight widths with a long name, the panel put away or back, the way back to a drawing, the comment pointer and the list of keys; an element that lies under it, in three narrow windows too; the other mode and Back; `?` on the two lists; `,` on all four pages, and in a line; `d` and `m`; the key on a button against the button (`probes/head.mjs`).
  - red: `src/shell/head.tsx` `? '@5xl:max-w-[calc(100%-34.5rem)]'` → `? ''` → `🐞 the head stands in one corner`; `src/shell/head.tsx` `100%-20.5rem` → `100%-18.5rem` → the same; `src/surface/surface.tsx` `header[data-over]` → `header[data-none]` → `🐞 an element that lies under the head`;
    `src/geometry/view.ts` `[{ x: 0, y: 0 }, ...steps ]` → `[{ x: 0, y: 0 } ]` → `🐞 in a narrow window an element`;
    `src/keys/who-takes.ts` `if (isKey(press, 'comments') && now.tabs) return [ 'tabs', 'openComments' ];` taken out → both `🐞` with `m`;
    `src/shell/fold.tsx` `hide the panel (${ hintOf('panel') })` → `hide the panel (${ hintOf('comment') })` → `🐞 the key that stands on a button`;
    `src/shell/settings.tsx` `finalFocus = { focusAfter }` taken out → `` 🐞 `,` opens the settings ``
- `$K over` — **in and out, and over to the other mode**, about 45 s: all of the head but the name to the pixel on six pages at nine widths, and in every frame between a list and what he opens; `b` from each page and whatever is open on it, on two layouts, held down and with a sign, in a line, just after an edit and on an end he has not kept (`probes/over.mjs`).
  - red: `src/shell/head.tsx` `[@media(42rem<=width<56rem)]:hidden'>` → `'>` → `🐞 the mark, the two modes`;
    `src/shell/lens.tsx` `<Head keys = 'list' mode = 'designs' />` taken out → `🐞 in no frame on his way`;
    `src/keys/who-takes.ts` `return modes && press.on !== 'line' && isKey(press, 'otherMode')` → `return modes && press.on === 'line' && isKey(press, 'otherMode')` → `` 🐞 `b` goes over ``;
    `src/keys/who-takes.ts` `if (modes && isKey(press, 'otherMode'))` → `if (false)` → `🐞 an end of an arrow`; `src/shell/head.tsx` `flushSync(() => otherRef.current?.focus({ preventScroll: true }));` → `otherRef.current?.focus({ preventScroll: true });` → the same
- `$K theme` — **light and dark**, half a minute: the gear in the head of each page, wide and narrow, his choice over two tabs and a screen's picture, the first paint with no script of the page, «system» both ways, in a browser that kept its old word «by the Mac» too, all by keys too (`probes/theme.mjs`).
  - red: `index.html` `? theme === 'dark'` → `? false` → `🐞 the first paint after a reload`
- `$K hand` — **his hand on a drawing**, part by part side by side, about a minute, by chrome's own input (`probes/hand.mjs`: a drag in steps, a double press, a held key): each kind of part by the mouse and by
  keys, under a wheel, a pinch and seven edits of an agent, let go out of the window, every bad end, words by a double press, `⌫`, `⌘Z` in two tabs, three steps put in another order by the mouse alone and by keys alone, and a new build while he holds a part; what an edit leaves as it was (`blueprint-after`), an agent's edit that waits for his hand (`blueprint-held`), every kind made larger and smaller by eight handles (`blueprint-size`), in and out of sections (`blueprint-into`), a section drawn round parts, a part let go of right on another and an arrow key held down (`blueprint-round`), a small sheet he makes and an agent reads (`blueprint-sheet`), and what he says beside a part (`blueprint-beside`), what he sees meanwhile: his arrows in every frame, a mark in the room of a section, an outline, a line that is over (`blueprint-seen`), and the tools: each shape by mouse and by keys on an empty drawing, three in a row with each tool and words by a double press, a shape right under his mouse at three zooms (`spot`), `v` right after a shape (`down`), what makes no part, the toolbar at four widths (`blueprint-tools`); the words he types in a part, by a double press and by keys, under an agent's edits, over a reload and a dead server (`blueprint-typed`); the arrow tool, by a drag, by two presses and by keys, and what makes no arrow (`blueprint-arrow`); its two ends in his hand, round each kind of part, to another one, with `⇧`, every bad end, and all of it by keys alone, the four kinds beside a picked arrow and the line tool (`blueprint-ends`); what he sets on a picked part: its rows by kind at every zoom, colours, letters and looks by mouse and by keys, beside an agent and a dead server (`blueprint-panel`); the hand and a finger, that move the view, the cursor of each, the frame that picks, and what he does to several parts at once (`blueprint-modes`); «new blueprint» on the list (`blueprint-new`); a card's «rename» and «delete», their undo, a page and a `wait` on the old name, the archive of the deleted ones, one of 400 days ago and two of one name too, and a new name for one whose own is taken (`blueprint-rename`); each card's small picture (`blueprint-list`); two waiting agents that hear what he drew (`blueprint-called`); copies of what he picked (`blueprint-copies`); a new build that loads itself and gives his place back (`blueprint-back`). Real frames of 2,000 parts are no part of it.
  - red: `src/blueprint/use-hand.ts` `if (event.buttons !== 1) return putBack();` taken out → `🐞 a second button`;
    `src/blueprint/held-place.tsx` `into && !closed && !resize` → `into && false` → `🐞 into an open section`;
    `src/blueprint/use-ends.ts` `if (grip.isHeld) setHand(handOf(grip));` taken out → `🐞 ⇧ shows five points`;
    `src/blueprint/use-press.ts` `if (!isRewording && !isSecond && (!isTaken || isArrowTool(tool)))` → `if (true)` → `🐞 a double press on it with the box on`;
    `src/blueprint/use-flow.ts` `handles:  HANDLES,` taken out → `🐞 every arrow is drawn`;
    `layout/arrows.ts` `if (!loose || rects.has(end))` → `if (loose || !loose)` → `blueprint-arrow stray`;
    `src/blueprint/drawing.tsx` `[ under, selected ].find(` → `[ under ].find(` → `blueprint-peek`, by keys;
    `layout/levels.ts` `if (isOver && isLevel(part)) return { id, opened, part, size: part.size };` taken out → `blueprint-over`, no other tile moved;
    `src/blueprint/level-moves.ts` `new Set(chainOf(file, [ ...open, ...more ]))` → `new Set([ ...open, ...more ])` → `blueprint-over`, the first closes;
    `src/blueprint/use-card.ts` `: cardSpot(size, around);` → `: undefined;` → `blueprint-card`
- `$K links` — **one link per round**, and a new build under an open page, about 100 s: with words in a line of two tabs, in sight and hidden, with an undo or a picture in that page alone, and a page too old to read its server
  - red: `src/shell/new-build.tsx` `fixed top-32` → `fixed top-3` → `🐞 a newer page on the server`; `(!hasWords || document.hidden) &&` → `!hasWords &&` → `🐞 words in a line of two tabs`; `isOld && !isTold(error)` → `false` → `🐞 a page that can’t read`; `, [data-undo] > *` taken out → `🐞 a hidden tab waits`; `!pictures.some(isInHand) &&` taken out → `🐞 and so it does`
- `$K presses` — **a press is never lost**, about 45 s: a dead server and a closed page, two tabs, a server killed five times
  while thirty presses go out, a lost reply, a browser with no room, a frozen server, a frozen tab, a design that changed meanwhile. It starts and
  stops two servers of its own.
  - red: `src/outbox/outbox.ts` `localStorage.setItem( PREFIX + press.place, inOldNames(JSON.stringify(press)), );` taken out → `🐞 four presses to a dead server`;
    `: leansOn(later, one),` → `: false,` → `🐞 his options turned round`
- `$K server` — **the server nobody starts** on two designs of its own, one with a space in its name: a
  tree with no designs folder, two commands at once, the list of designs, a line left by the logo, a tab in the
  background, a design folder that comes back, older code. It starts and stops its own server, so it needs no `start`.
  - red: `src/http/index.ts` `if (isHidden) return HIDDEN_MS;` taken out → `🐞 a tab in the background`;
    `src/decisions/drafts.ts` `isSent === false` → `false` → `🐞 notes` in `walk`
- `$K broken <port> <design>` — **a broken decisions.json**: plants invalid json; an open page keeps its decisions under a
  banner, a cold one says «vellum cannot read the design»; restores the file byte for byte (`cmp`) and waits for the decisions to come back.
  - red: `src/shell/lens.tsx` `if (!design.data)` → `if (design.isError)` — the open page loses its decisions →
    `🐞 … no banner, 0 decisions`
- `$K parallel <port> <design> [n]` — **parallel POSTs**: n notes (default 8) posted to `ask-1` at once;
  every one must answer 200 and land in the round's file.
  - red: `server/lines/append-lines.ts` `open(end, 'a+')` → `'w+'` — each write empties the file →
    `🐞 … <n> of 8 in the log`, n below 8
- `$K loads <port> [/path…]` — **the iframe load counter**: opens the first path cold, moves in page
  to each next one (default `/speak /speak/decision/1`), and counts each screen revision's iframe loads
  from resource timing (`probes/loads.js`); one loaded twice prints as `<file>?rev=<rev>×<n>`. A new
  revision of a screen is a new load, never a double. A check mid-walk reads the same probe with
  `js loads`. Chrome keeps 250 entries; a full buffer fails the check, since it can hide a second
  load (a view fills 46–65 today).
  - red: `src/surface/surface.tsx` `key={screen.file}` → ``key={`${screen.file}-${props.pin?.id}`}`` — a screen remounts
    when the open decision changes → `🐞 … Main.dc.html?rev=<rev>×2`
- `$K screens <port>` — **the variant path list**: visits every screen path the design holds
  (`/speak/screen/<name>`, 25 in the fixture — every screen, not only the ones `walk` opens) in page,
  one line each, `✅` when that screen is framed whole.
  - red: `wire/links.ts` `screen: textOf(rest)` → `.toLowerCase()` on it →
    `🐞 /speak/screen/Main — framed 0 screens`

## look — after the walk

- **essentials**: `x:drive-browser` → `$K essentials <port> /speak /speak/decision/2 /speak/decision/3 /speak/comments` — the essentials
  at 1280 and 390 on the overview, a decision, a moved target and the comments, with vellum's allows:
  - on `/`: `--allow 'truncation=^span .* cut with no title$'`: a card cuts a long question after two lines, and its whole words are in the card's hover
  - an allow for a row's link, «no visible focus ring»: the whole row has the line round it, and `$K rows` holds it
  - `--allow 'covered=use T1 .* covered by|^… [0-9]+ more$'` — the surface is a canvas: a screen that
    runs past the surface edge sits under the panel, and its cover's centre is the panel (at 390 the
    list overflows into a «… N more» line, the same case)
  - `--allow 'tab=button «use T1 …'` — the screens' covers stand in the canvas file's order, not left to right
  - on a blueprint, by `run.sh` itself with `--wait .react-flow__node`: at 390 «wake it» comes after the bar at the bottom, `--allow 'tab=«wake it»: jumps back'`, and the drawing, as large as the page, comes after the buttons over it, `--allow 'tab=section .* a drawing»: jumps back'`; each tool of the bar is a stop of its own, as the spec asks (8.5-7), for the arrow keys are the drawing's: `--allow 'tab=button.* «select» and [0-9]+ more'`; and from a picked part `tab` walks on to its arrow and that one's two ends inside of the drawing: `--allow 'tab=section .* a drawing»: repeats at stops'`
  - `--allow 'covered=^a «comment …'` — a bubble past the surface edge sits under the panel, as its screen does; under
    another bubble or a screen's cover it stays a fail
  - `--allow 'axe=target-size'` — axe counts those clipped covers as overlapping the decision rows; the
    pointer lands in the row (`$K probe <port> target /speak/decision/2` prints `inLink: true`). A decision row
    under 24 px tall would be a real finding: read the probe's box.
  - on an open level: `--allow 'covered=^a «comment .* covered by div'`, for the marks under its dimmed sheet: a press there is the sheet's and closes the level; and with a card up its cross comes after the tools at the bottom, `--allow 'tab=a «let go of this part»: jumps back'`
- **shots**: `$K probe <port> target /speak/decision/2` prints one probe and shoots the page. Read a 2× crop of the
  ring and the panel at wide 1728×1117, standard 1440×900 and narrow 900×1200. A clipped ring, a
  title over another screen or cut panel text is a finding even when the walk is green.
- **dark**: `agent-browser set media dark`, then the same shots.

## what the kit cannot reach

- **the browser**: chrome only. dima uses chrome; no safari or webkit check runs (dima, 2026-10-02).
- **the crash sections** (dev only): `?crash=surface`, `?crash=panel` and `?crash=root` each show
  their own fallback, and the other section still answers a click.
