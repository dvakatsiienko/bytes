# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

next.js 16 with cache components, react 19 and its compiler, tailwind v4, typescript, motion.dev for what slides, three.js for
the record. every page is built ahead and served as it is. one app of the bytes monorepo, deployed on vercel.

## Users

- **recruiters and hiring managers**: they open the link from a message or a profile, on a laptop or a phone, and give it a
  minute. they want who, what role, which tools, where to write, and a PDF to pass on
- **hiring programs**: they read the PDF and the page's text with no eyes and no script
- **dima**: he sends the link and the PDF, and keeps the words true

## Product Purpose

one public place for who dima is as an engineer, in three depths: a cover read in one screen, the whole CV one key away, the
same words as two sheets of A4. it succeeds when a reader knows in under a minute who he is and how to write to him, and when a
hiring program loses no job on the way.

## Positioning

most CV sites say «I care about interfaces» in words. this one is the proof: a page that feels like a well-made instrument,
answers at once, and still reads as plain text to a machine.

## Operating Context

- public, no login, no data store, no analytics, no cookies; the visitor's theme and hotkey choice stay in their browser
- the words come from dima's private source by a script, and the site and the PDF print the same file; nothing is typed twice
- the cover's voice is set beside those words in that source, never here
- bytes is public and the source is private: the script lets a fixed list of fields through and stops at any other
- a merge to main changes his public address, so it waits for his word

## Capabilities and Constraints

- two pages (`/`, `/cv`), one for an unknown address, one PDF, one picture for a link sent in a chat
- light and dark: the system's at first, then the visitor's
- works from 360 px up, with a keyboard, with a screen reader, on paper, and without javascript
- fast on a slow phone: 95 or more in every lighthouse mark
- nothing moves by itself but one short greeting at the load, and nothing slides for people who ask for less motion

## Principles

- **the words first**: they stand in the page as served; a script only adds to them
- **one accent**: red says «a link, a light that is on, write to me»; its whole list stands in `DESIGN.md`
- **a control shows its own key**: a hotkey is written on what it presses
- **quiet**: a part that asks to be looked at is wrong; the one showpiece is the display
