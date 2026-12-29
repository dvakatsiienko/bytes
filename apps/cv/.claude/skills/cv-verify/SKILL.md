---
name: cv-verify
description: Verify a cv change against the running site — drive `/` and `/cv` in a headless browser, capture evidence. Use after any change under apps/cv, before its report or commit.
---

# verify cv

## the handle

- **nothing serves cv by default.** `cv-run` starts and stops it: the dev server for a look, the built site for speed, static pages and anything a script-less reader sees
- `agent-browser` with a session of its own (`--session verify-cv-<topic>`), closed at the end; a visited page stays in the DOM hidden, so a count reads visible elements only

## checks

1. **widths** — at 360, 390, 559, 560, 768, 939, 940, 1024, 1179, 1180, 1280 × 720, 1439, 1440 × 819, 1440 × 900 and 1920, light and dark: `scrollWidth - innerWidth` is `0`, no word is cut
2. **the head stands still** — from `/` to `/cv` by a click and by the browser's back, the boxes of the bar, `h1`, the role and the status are the same numbers
3. **the display** — each name on the ruler and both arrow keys open an app; an app with no address shows «Private»
4. **copying** — a tick for 1.8 s, a second press starts it anew; with the clipboard refused a cross for 4 s and the address selected
5. **the theme** — the system's first, then the visitor's; a reload with dark saved shows no light frame
6. **no javascript** — every word is in `curl`'s answer; the arrow keys, the switch and the copy buttons are not drawn
7. **print** — `agent-browser pdf <path>` from dark: light paper, no bar, no display
8. **the words** — `bun run content:check`, `bun run paper:check` and `bun run test`
9. **the hotkeys** — each key of `FTR.md` does its one thing; nothing with a modifier, on a repeat, while typing, or once switched off in the `?` list
10. **the record**: an app change moves the light once, with no swing; a mouse over the glass moves it in the next frame (`--record-lean` on `.part-record`), and nothing with less motion; without webgl, or with its context lost, the still record is there; with less motion or save-data no `three` chunk is asked for
11. **the fade**: on the built site alone, a frame at a time, from the top and from 600 px down: no word over the bar or in the gap above it, back and forward at once
12. **high contrast**: `agent-browser --args --force-high-contrast`: every part has its line, the open page and app are underlined
13. **speed and access**: lighthouse at phone speed on the built site, five runs, the middle one 95 or more in all four marks; axe finds nothing on the three pages in both themes

## essentials

the `x:drive-browser` essentials on every touched route at 1280 and 390, the tab walk with `--deny 'nextjs-portal'` in dev. there is no baseline: a fail is a finding.

## evidence

- a screenshot of every touched route at 1280 and 390 in both themes, looked at
- the numbers above, one line each, and the line `essentials: <n> pass · <m> fail`
