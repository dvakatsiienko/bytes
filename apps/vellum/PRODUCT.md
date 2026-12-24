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

local only, on dima's mac: no deploy, no login. dima opens a round's link in his browser; the designer sees the page in its Code-tab Browser pane and works through the command `bun run vellum`. one server holds every design job in `~/projects/studio/jobs`, and a command starts it when it is down.

## Stack

react + typescript inside the bytes monorepo, every control from `packages/kit`, motion.dev for motion. vite builds the page; a small node server of the app's own hands it out with the jobs and the boards (ADR-0003). the surface is `react-zoom-pan-pinch` (zoom to an element, minimap, off-screen unmount); board frames follow tldraw's iframe recipe as a pattern, never its sdk. boards and asks are read from the studio files on disk, served from the app's own address.

## Users

- **dima** — the operator. he answers the designer's asks, one round at a time, without hunting a canvas, and comments on any element.
- **the designer** (a `~/projects/studio` session dima drives) — writes the asks, reads the answers and the comments, applies them.
- **any other agent** — takes on dima's comments on its own, answers them, or leaves one.

## Product Purpose

vellum exists because of one problem: an agent that wants to ask about a spot on a picture can only describe it in words, or draw an arrow on a screenshot. dima, 2026-11-22: «without your ability to put your own comments and precise spot at the whiteboard - you can only describe in words (bad) or in worst case, draw a screenshot with an arrow (meh, clunky). the whole problem and back-and-forths with designer.»

its first mode is the loupe, for design work, and the first one built (dima, 2026-11-26: a «view» or «mode» for designing work). the Claude Design canvas lets only a person open a comment, so a designer's questions get lost on a big canvas. vellum carries them the other way: the designer ends a round with its asks pinned to elements on its boards; dima clicks a link, lands on the exact spot with the question beside it, and answers in place. his own words on an element go the same road back (dima, 2026-12-22: «the most important part of vellum is comments. They should work both ways»).

success: a design round costs dima minutes of deciding, not an hour of canvas juggling, and no ask is ever lost.

its second mode is the canvas: an agent explains how something works by drawing it, writes only what is in it, and dima looks and comments on the drawing itself.

## Positioning

the canvas stays where dima explores; vellum is where he decides and where he comments. one link, one spot, one keystroke.

## The cut — v1

- in: every job in studio's jobs folder, listed at `/` · live boards on pan/zoom · a deep link `/<job>/ask/N` that zooms and rings · a moved target says so · the ask panel (question, outcome buttons, the recommendation and why, `1`–`4`, Enter, `j`/`k`, a text line) · settled asks out of the list, back with one switch · comments, both ways: dima or an agent leaves one on any element, the other answers under it, and dima's go to the designer with the round · the reply log: every reply a line, a file per round · open → answered → read → applied · the open count in the tab title and favicon · one link per round, in the designer's chat
- out: tabs or filters over jobs · asks from clio or codie · any cloud store · mobile · editing boards · a pill or menubar presence
