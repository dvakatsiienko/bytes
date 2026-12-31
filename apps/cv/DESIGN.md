---
name: cv
description: one block of matte ceramic lit from above; parts stand on it or are cut into it, one red for what is on
colors:
  ground: "#e4e3df"
  ground-low: "#d9d7d2"
  plate: "#fcfcfa"
  plate-low: "#f3f2ef"
  ink: "#17171a"
  quiet: "#67656a"
  link: "#c9251a"
  mail-key: "#d92c1c"
  light-on: "#e5372b"
  needle: "#ff4433"
  copied: "#3f8a3a"
  glass: "#0c0c0e"
  glass-ink: "#f4f3ee"
  glass-quiet: "#a6a6ad"
  dark-ground: "#1b1b1d"
  dark-ground-low: "#131314"
  dark-plate: "#2e2e32"
  dark-plate-low: "#252528"
  dark-ink: "#f1f0ec"
  dark-quiet: "#a5a3a8"
  dark-link: "#ff6a59"
  dark-copied: "#86c47f"
typography:
  name:
    fontFamily: "Figtree, sans-serif"
    fontSize: "60px"
    fontWeight: 800
    letterSpacing: "-0.034em"
  app:
    fontFamily: "Figtree, sans-serif"
    fontSize: "88px"
    fontWeight: 700
    letterSpacing: "-0.03em"
  role:
    fontFamily: "Figtree, sans-serif"
    fontSize: "24px"
    fontWeight: 600
  body:
    fontFamily: "Figtree, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.5
  key:
    fontFamily: "Figtree, sans-serif"
    fontSize: "15px"
    fontWeight: 600
rounded:
  plate: "28px"
  display: "20px"
  key: "12px"
  badge: "7px"
---

# cv: design as shipped

drawn on dima's sealed boards of 23 december 2026 («the plate») and built from them. every colour with a meaning lives once, by
name, in `src/theme/tokens.css`, light then dark; the shades inside the glass stand in `display.css`. this page says the rules behind the values.

## The material

one plate of matte ceramic lies on a warm grey ground, lit from above. a part **stands on it** (a key, the status, the display)
or is **cut into it** (a slot, the running job's dates, a groove). light draws every edge: a thin bright line on top, a lip
below, a short tight shadow. nothing floats and nothing glows, but for a small light where something is on.

- a key stands 3 px high and goes down 3 px when pressed. the page you are on is a key that stays down
- a corner is a squircle where the browser can draw one, a round one elsewhere; a corner inside a corner shares its centre
- a groove opens a chapter; a hairline parts two jobs. there is no card on the plate

## Colour

- **red is the only accent**: a link, a date's strip, the email key, a light that is on, the needle, the number of the open
  page, selected text, and the cross of a refused copy
- a badge's light tells its tool's kind: eight colours of one lightness and strength, and a grey one. they colour nothing else
- dark is the same block in graphite, never black; the display is the same dark glass in both

## Type

figtree alone, in six weights, served from the app. figures are tabular. labels are plain words, no capitals and no mono. a
quiet line is lighter in colour, not smaller than 14 px, but for the glass on a narrow page, whose names and tools are
13 px; 12 px is for a hotkey's letter.

## The display and its record

black glass in a dark frame, a ruler on top with one step per app, a red needle at the open one. behind the words lies a record:
each app is one track, the open one brighter. the disc never turns, its light goes with the needle.

## Motion

- 200 ms at most, once, and only as an answer: the needle, an app's words, the knob, the copied tick, the record's light
- at the load the status light comes on, once; the years' ticks stand still (dima, 2026-12-31)
- a page fades into another in 200 ms; the bar and the plate stand still through it
- the one longer move is the saucer's on the page of a wrong address: once, within a second
- a press and the bar under a scroll are css, so they answer before a script. less motion asked for: nothing slides at all

## Widths

the page's own width decides, never the window's: 1440 and wider as on the boards, a tighter set down to 940 and on low
windows, one column under 940, phone sizes under 560. nothing is cut and nothing scrolls sideways from 360 up. on one column a
target is 42 px or more; a link inside a text is 29.

## Paper and few colours

- the PDF is flat and light: no shadow, no glass, a number before each chapter
- a browser's print drops the bar and the display
- in a system's high-contrast mode a line draws each part, and the open page and app are underlined

## Never

- a card inside the plate, a wide soft shadow, a gradient you notice
- a second accent, or red for anything not named above
- a serif, a mono, capitals for a label
- less air to fit more in
