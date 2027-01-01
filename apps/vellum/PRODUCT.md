# Product

<!-- impeccable:product-schema 1 -->

## The want

dima, 2026-10-02, in his words:

> «when you respond to me, you print a link and I click it. It directly opens your comment so I could see where it is located on a canvas and reply to you there. It could even be a live queue … you leave them all at once and they become auto-visible in some of my stashes that I can keep always on so I see if you want something from me. It should be very close to me in the UI, like a Speak pill.»
>
> «I want easy access and good UX for design comps because the current approach is ugly.»

## Platform

web

## Operating Context

local only, on dima's mac: no deploy, no login. dima opens a round's link in his browser; the designer sees the page in its Code-tab Browser pane and works through the command `bun run vellum`. one server holds every design in `~/projects/studio/designs`, and any older one still beside it, and every drawing in his two repos, frame and bytes (`<repo>/vellum/<name>.blueprint.json`), and a command starts it when it is down.

## Stack

react + typescript inside the bytes monorepo, every control from `packages/kit`, motion.dev for motion. vite builds the page; a small node server of the app's own hands it out with the designs and the screens (ADR-0003). the surface is `react-zoom-pan-pinch` (zoom to an element, minimap, unmount out of sight); screen frames follow tldraw's iframe recipe as a pattern, never its sdk. a drawing is shown by React Flow, laid out by a layout of the app's own (ADR-0005). screens and decisions are read from the studio files on disk, served from the app's own address.

## Users

- **dima** — the operator. he answers the designer's decisions, one round at a time, without hunting a canvas, comments on any element, and reads and draws drawings.
- **the designer** (a `~/projects/studio` session dima drives) — writes the decisions, reads the answers and the comments, applies them.
- **any other agent** — takes on dima's comments on its own, answers them, or leaves one, a question to him too; draws him how something works, and is told what he drew.

## Product Purpose

vellum exists because of one problem: an agent that wants to ask about a spot on a picture can only describe it in words, or draw an arrow on a screenshot. dima, 2026-11-22: «without your ability to put your own comments and precise spot at the whiteboard - you can only describe in words (bad) or in worst case, draw a screenshot with an arrow (meh, clunky). the whole problem and back-and-forths with designer.»

its first mode is the lens, for design work, and the first one built (dima, 2026-11-26: a «view» or «mode» for designing work). the Claude Design canvas lets only a person open a comment, so a designer's questions get lost on a big canvas. vellum carries them the other way: the designer ends a round with its decisions pinned to elements on its screens; dima clicks a link, lands on the exact spot with the question beside it, and answers in place. his own words on an element go the same road back (dima, 2026-12-22: «the most important part of vellum is comments. They should work both ways»).

success: a design round costs dima minutes of deciding, not an hour of canvas juggling, and no decision is ever lost.

its second mode is for blueprints: an agent explains how something works by drawing it, writes only what is in it, and dima looks, comments on the drawing itself, and draws in it with his own hand.

## Positioning

Claude Design's canvas stays where dima explores; vellum is where he decides and where he comments. one link, one spot, one keystroke.

## The cut — today

- in, the lens: every design in studio's designs folder, listed at `/` · live screens on pan/zoom, one made interactive by a press, «new» or «changed» on them since the last round · a deep link `/<design>/decision/N` that zooms and rings · a decision whose spot is gone says so · the decision panel (question, outcome buttons, the recommendation and why, `1`–`9` for an option, `0` for «you decide», Enter, `j`/`k`, a text line) · a tick sends an answer and wakes nobody · notes on a decision he edits and deletes, and reopen · with the server down nothing typed or pressed is lost («N of yours not saved»), and what he throws away has an undo · settled decisions out of the list, back with one switch · comments, both ways: dima or an agent leaves one on any element, the other answers under it, and dima's go to the designer by the same button · a comment that asks him, by any agent, answered with a tick or a replay · his own pictures with his words · the reply log: every reply a line, a file per round · waits for you → sent → read → built, and one button that wakes the designer · the open count in the tab title and favicon · one link per round, in the designer's chat
- in, blueprints: every drawing of his two repos, frame and bytes, listed at `/blueprint`, and a new one from there; one is renamed, deleted and recovered there · an agent draws from a short text file and changes one part a command; vellum lays it out · levels that open and close, a card about a part · dima draws too: boxes, circles, sections, texts, arrows and lines, by mouse and by keys; he moves, sizes, colours, words and deletes a part, puts an arrow's end where he wants it, leaves an arrow that goes nowhere yet, and takes any of it back · he picks several parts, copies, cuts, pastes and duplicates them, drags the view with the hand, and sets an arrow's kind and a box's look · nobody goes over what they did not see, and what his hand placed stays · a design's screen in the drawing, awake at a press · comments on a part or an empty spot, and «wake an agent», which tells what he drew
- on every page: light, dark or system, behind the gear
- out: tabs or filters over designs · any cloud store, any login, other people · changing a design's screen here: that is the designer's, in its files · an app for his phone: it runs on his mac alone, in a window as narrow as he likes · a pill or menubar presence · free colours, fonts and line widths in a drawing
