---
name: speak
description: the voice admin for x-speak — the pill, unfolded
colors:
  pill-indigo: "#4a55c8"
  pill-indigo-night: "#9aa2ff"
  meter-indigo: "#8f94ff"
  paper: "#f6f5f2"
  paper-surface: "#ffffff"
  paper-well: "#f3f1ec"
  paper-ink: "#1c1b19"
  paper-muted: "#5d5a53"
  paper-line: "#d8d4cb"
  paper-wave: "#7d7970"
  night: "#121212"
  night-surface: "#1d1d1f"
  night-well: "#262628"
  night-ink: "#ecebe8"
  night-muted: "#a9a59c"
  night-line: "#3a3a3d"
  night-wave: "#8d8a84"
  pill-glass: "#151517"
  pill-ink: "#ecebe8"
  pill-muted: "#a9a59c"
  pill-line: "#ffffff24"
  pill-hover: "#ffffff14"
  pill-week: "#6164a7"
  float: "#18181a"
  float-night: "#1b1b1e"
  ok: "#2f6b3a"
  ok-night: "#8cc79a"
  bad: "#a33a2a"
  bad-night: "#ec8a78"
  brand-kokoro: "#e0457b"
  brand-fish: "#0e8fd6"
  brand-system: "#8b5cf6"
typography:
  display:
    fontFamily: "Inter Variable, -apple-system, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1
  headline:
    fontFamily: "Inter Variable, -apple-system, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Inter Variable, -apple-system, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.45
  body:
    fontFamily: "Inter Variable, -apple-system, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  label:
    fontFamily: "Inter Variable, -apple-system, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  hint:
    fontFamily: "Inter Variable, -apple-system, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1
rounded:
  badge: "4px"
  hint: "9.6px"
  sample: "10px"
  field: "11px"
  row: "14px"
  well: "16.8px"
  card: "21.6px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  track: "56px"
components:
  header:
    backgroundColor: "{colors.pill-glass}"
    textColor: "{colors.pill-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: "46px"
  save-bar:
    backgroundColor: "{colors.pill-glass}"
    textColor: "{colors.pill-ink}"
    rounded: "{rounded.full}"
    padding: "0 12px"
    height: "56px"
  tab:
    textColor: "{colors.pill-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "0 14px"
    height: "32px"
  tab-current:
    backgroundColor: "#ffffff29"
    textColor: "{colors.pill-ink}"
  button-pill:
    textColor: "{colors.pill-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "0 14px"
    height: "32px"
  button-save:
    backgroundColor: "{colors.pill-indigo-night}"
    textColor: "{colors.pill-glass}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "0 14px"
    height: "32px"
  play-round:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.paper-ink}"
    rounded: "{rounded.full}"
    size: "32px"
  play-lead:
    backgroundColor: "{colors.paper-ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.full}"
    size: "48px"
  engine-card:
    backgroundColor: "{colors.paper-surface}"
    rounded: "{rounded.card}"
  engine-well:
    backgroundColor: "{colors.paper-well}"
    rounded: "{rounded.well}"
    padding: "6px 10px"
  brand-field:
    rounded: "{rounded.field}"
    width: "232px"
  off-chain-row:
    rounded: "{rounded.row}"
    height: "52px"
  state-badge:
    typography: "{typography.label}"
    rounded: "{rounded.badge}"
    padding: "0 8px"
  hint:
    backgroundColor: "{colors.pill-glass}"
    textColor: "{colors.pill-ink}"
    typography: "{typography.hint}"
    rounded: "{rounded.hint}"
    padding: "0 8px"
    height: "24px"
  settings-popover:
    backgroundColor: "{colors.pill-glass}"
    textColor: "{colors.pill-ink}"
    rounded: "16px"
    padding: "12px"
  pill:
    rounded: "{rounded.full}"
    width: "328px"
    height: "37px"
---

# Design System: speak

## Overview

**Creative North Star: "The Pill, Unfolded"**

the pill is the product's most-seen surface: a dark-glass capsule that floats over any app while x-speak reads, with
one live indigo wave. this page is that pill opened up — the same restraint, the same single accent, room to tune what
the pill plays. the header and the save bar are the pill's own dark glass; between them, one centred column holds one
language's chain of voices, top to bottom along a number line, every voice drawn as its wave.

the page is a tool dima opens now and then, so it stays quiet and flat. the one voice that reads the next F4 is the big
card, and only it wears its brand colour. a voice that rests is one quiet line. nothing moves at rest; the only motion
in the family is the pill's wave and a previewing card's heard part, and both run only while audio plays.

**Key Characteristics:**
- one centred column, one language per page, the chain read top to bottom
- one accent, pill indigo, on checked controls, slider fills, focus, selection and the heard part of a wave
- the header, the save bar, the settings popover and every hint are the pill's dark glass, in both themes
- one brand colour on the page at a time, on the big card's field
- state in words and borders (`live`, `no quota`, `benched`), colour only as a second signal; a resting voice is never red or amber
- one waveform setting draws every wave, the pill's and the page's
- lowercase, short, plain copy; light (paper) and dark (night) from the same tokens

## Colors

a warm-neutral paper and a near-black night, one indigo voice, two quiet state hues, and the pill's glass on top.

### Primary
- **Pill Indigo** (paper `pill-indigo`, night `pill-indigo-night`): checked switches, slider fills, the focus ring
  (2px, 2px out), text selection, a previewing card's heard part and its ⏸. on the dark glass it is always the night
  value: the save button, an unsaved tab's dot, the picked waveform tile.
- **Meter Indigo** (`meter-indigo`): the pill's live marks and the still meter mark beside the app name.
- **Week Indigo** (`pill-week`): the save bar's past days, on the glass; today takes the night indigo.

### Neutral
- **Paper** / **Night**: the page ground.
- **Surface** (`paper-surface`, `night-surface`): an engine card, the sample line, a voice box.
- **Well** (`paper-well`, `night-well`): the rounded tray inside a card that holds ▶, the wave, the voice and speed.
- **Ink** / **Muted**: text and values / labels, ranks, fact lines, a resting card's name.
- **Line** (`paper-line`, `night-line`): every border and divider, 1px; dashed on a voice outside the chain.
- **Wave at rest** (`paper-wave`, `night-wave`): every still wave on the page.
- **Pill Glass** (`pill-glass`, 95% on the header and save bar) with **pill ink**, **pill muted**, a **pill line** of
  white at 14% and a **hover** of white at 8%: the chrome, the settings popover and every hint bubble, in both themes.
- **Float** (`float`, `float-night`): the voice list, a dark floating list in both themes.

### State
- **Ok** (`ok`, `ok-night`): the `live` badge.
- **Bad** (`bad`, `bad-night`): `no key`, a refused save in the save bar, a number out of its range.
- **Muted** marks the waiting states: `benched` and `no quota` are expected and already skipped, so they read quiet.

### Tertiary (brand)
- kokoro rose, fish ocean, macOS voice violet: each engine's own hue. elevenlabs and speechify are black
  brands; their field takes the pill glass, their small tile the page's ink.

### Named Rules
**The One Voice Rule.** indigo is the only accent. a state hue marks state and nothing else; a brand colour never
leaks into a control.

**The Brand Stays Home Rule.** a brand colour fills only the big card's field, behind its white mark (the macOS one keeps its colours) and white wave;
every other card shows its brand in its 24px mark alone, and a keyless or resting card greys the mark. one brand
colour on the page at a time.

**The Quiet Rest Rule.** a benched or out-of-quota card carries no amber and no red: a muted badge, a muted meter to
«back <when>», a locked ▶. a benched kokoro says «restarting» in the meter's place, or «can't read right now» as its note and no meter.

**The Word First Rule.** every state reads as a word in a bordered badge; the colour only repeats it.

## Typography

**Body Font:** Inter (Inter Variable, shipped with the app through `@fontsource-variable/inter`, never fetched), with
-apple-system and system-ui as the fallback while it loads; `font-size-adjust: from-font` keeps the x-height.
**The pill's face:** the system face, at 13pt in its sentence row and 12pt in its hints: it is a native panel.

**Character:** one neutral sans in four weights (400, 500, 600, 700); numbers tabular everywhere.

### Hierarchy
- **Display** (700, 28px, 1): the chain's numerals on the number track; a skipped voice's numeral is hollow, a 1.5px muted outline.
- **Headline** (700, 24px, -0.01em): the big card's engine name. the app name in the header is 18 / 700.
- **Sheet headline** (400, 22px, 1.35, -0.02em): the opened week's sentence, its two figures in 700.
- **Title** (600, 16px): every other engine name.
- **Body** (400, 15px, 1.45): the default.
- **Label** (400, 14px): controls, tabs, badges, fact lines, the status line; 600 on the current tab and on save.
- **Hint** (500, 12px): the hint bubble, the F5 key chip, the waveform tile names, a range warning.

### Named Rules
**The 12px Floor Rule.** nothing on the page renders below 12px, and 12px is kept for the bubble, the chip and the tile
names; reading text starts at 14.

## Layout

one centred column: 1120px wide at a 1440 window, 1320 at 1728, growing linearly between, and the window minus 48px
below 1168 (852 at 900). the header is a 46px capsule sticky 12px from the top: the app name with its still meter mark,
one text tab per language (english, українська, русский; one language per page, the path names it), a flexible gap, the
problem line when something is wrong, settings, and stop with its F5 chip. under 600px the tabs wrap to their own row.

under it (16px down) the sample line, then the chain: a 56px number track (40 under 600) beside each card, the line
solid between live voices and dashed past a skipped one, cards 8px apart. the chain ends in a hollow dot and «past the
<last voice>, silence. off the line:», then the engines outside the chain as 52px dashed rows. a 56px save bar is pinned
12px from the bottom; focus scrolls clear of both bars (88px scroll padding) and a toast rises 88px up.

inside a card: a 36px rail (the drag handle at its top, ↑ and ↓ at its foot; a resting card's holds the handle alone,
centred), then the head row and the well. the big card puts a 232px brand
field 6px into the card, then the name row, the fact line and a 48px ▶, the voice box (208) and speed. under
1000px the field lies down as a 64px band across the card's top and a well stacks its two halves. the scale is 4px-based:
4, 8, 12, 16, with 6 and 10 inside controls.

## Elevation & Depth

flat at rest. depth is tonal: ground, then surface, then the well, each edged by a 1px line. the dark glass sits above
the page by colour, not by shadow. the only shadows belong to what floats: a hint bubble and the ⓘ explanation carry a
soft drop (`0 4px 6px -1px`, `0 2px 4px -2px`, black at 10%), the voice list the kit popover's. at night the big card's
field takes a 1px inner ring of white at 12% so a dark brand keeps its edge. the pill alone uses real glass: the
system's HUD material under a 55% black tint, the solid chrome colour under Reduce Transparency.
the save bar's hovers cast upward (`0 -10px 28px`, black at 20%); the opened week's day block floats on its own
drop (`0 12px 32px`, black at 40%).

### Named Rules
**The Flat Page Rule.** a card is a surface and a line, never a shadow; a shadow means «floating above the page».

## Shapes

generous, soft corners that nest: a card at 21.6px (the kit's 2xl on a 0.75rem radius), its well at 16.8px, the big
card's field at 11px, an off-chain row at 14px, the sample line at 10px, a hint at 9.6px, a badge at 4px. every button
on the page and in the chrome is a full capsule or a circle. a voice in the chain has a solid line; a voice outside it
a dashed one: the dash says «not playing». a locked ▶ is a dashed circle. the settings popover is square on top and 16px
below, joined to the header by two inward 16px corners. the pill is one capsule.

## Components

### Header and save bar (the pill, grown)
- the pill glass at 95% with a pill line, 46px tall and 23px-rounded (header), 56px and 28px-rounded (save bar); pill ink.
- tabs: 32px capsules of 14px text in pill muted; the current one fills white at 16%, 600, pill ink; a tab with unsaved
  edits carries a 6px indigo dot and an «unsaved edits» bubble.
- capsule buttons (settings, stop): 32px, a 1px white line at 22%, hover white at 8%; an open popover's trigger fills white at 16%.
- save: a night-indigo capsule with glass-coloured 600 text, brightening on hover; reset a hairline capsule; then the
  count («no changes», «unsaved», «3 unsaved») or, in bad and 600, why the save was refused. disabled controls take half opacity.

### Save bar's week
- the bar's right half, after the status: the week strip, «listened», «saved», a 1px pill-line divider, «not read aloud». each
  figure is a 36px capsule, its label 14px pill muted, its value 600 pill ink; hover and an open hover fill white at 10%.
- the strip: «this week» in pill muted, then seven days of twelve two-hour bars in 263 × 28 (150 wide under 1200px),
  2px bars on a 3px pitch, past days in week indigo, today in the night indigo; an empty day is a flat 2px line.
- under 1100px the «this week» label goes, under 1000px «not read aloud», under 800px «saved», under 600px all but
  «listened»; a refused save takes the strip's room. the week open, the bar's own hovers stay shut.
- three hovers grow out of the bar, on hover and on keyboard focus: the days (the strip), where the text came from
  («listened»), the kinds cut («not read aloud»). each sits flush on the bar's top edge over its 1px line, in the bar's own glass,
  no arrow, at least 340px wide: 16px top corners, a square foot and two inward 16px corners where it meets the bar.
  the end-aligned cut hover steps 32px in, off the bar's rounded end.
- the opened week: a click on the strip grows the bar upward over the page, and nothing under it moves. the sheet
  takes 28px top corners and the bar's own go square; «fold» and escape close it. inside: the headline sentence, seven
  day columns of 84px plots, one 2px bar a read (the day under the pointer or the keyboard on the night indigo at 12%), then the apps rows in meter indigo and the
  cut table, two columns under a white 10% line.
- a day's block, while its day is under the pointer or the keyboard: 268px, 12px corners, a white 16% line, the glass
  mixed 14% toward white and a soft drop; it floats beside its column and lets the pointer through.

### Settings popover
- hangs flush off the header's lower edge, under the settings button: the same glass, no line between them, square top,
  16px lower corners, and two inward 16px corners where it meets the header. nothing on the page moves when it opens.
- holds, top to bottom: first audio budget, pill glide, pill flow, infinite waveform, the waveform switcher, restart x-speak.
- the waveform switcher: six tiles in a 3 × 2 grid, 360px wide, each a 24-bar preview over its name in 12 / 500; the
  picked tile takes a night-indigo line and ring, an indigo wave and a ✓.

### Engine card
- **big card** (the first live voice, «reads the next F4»): rail, brand field with the white mark (macOS: its own colours) top-left and the wave
  in white, the 24 / 700 name, a badge, a 48px ▶ in the page's ink.
- **light card** (every other live voice): rail, head row (24px mark, 16 / 600 name, badge, the muted fact line, the «in
  the chain» switch), then the well: a 32px ▶, the wave, the voice, a 1px divider, speed (a slider and a number box).
- **resting card** (benched, no quota): a transparent card with no fill, one 52px quiet line — the greyed mark, the
  muted name and badge, the note, a 96 × 4 muted meter to «back <when> · in <how long>» (kokoro's says «restarting» there, 14 / 600, no meter), a «controls» fold, the switch
  and a locked ▶. no amber, no red.
- **no key**: the mark greys, ▶ locks, and the wave's place says «no api key» with «set key»; the field that opens
  keeps the card's height.
- **previewing**: ▶ becomes an indigo ⏸ and a ■; the heard part of its wave fills in indigo (white on the brand field),
  the rest dims to 40%.
- **drop target**: a 2px indigo outline while a dragged card hovers it.

### Buttons
- a card's ▶ is a 32px circle with a muted 40% line on the surface, its line darkening on hover; the big card's is
  48px, ink-filled. a locked ▶ is a dashed muted circle with a lock.
- the drag handle tops the rail: a square press area the rail's full width and 44px tall, so its corners take a press;
  inside it a 20px grip on a span in the kit's lg corner that takes a 60% line fill on hover; cursor grab, grabbing
  while held. a grab area is generous: a tiny handle is bad ux.
- ↑ and ↓ sit at the rail's foot, the empty rail between them and the handle: 24px circles, hover a 60% line fill; disabled 35%.

### Hint (every icon-only control)
- one dark bubble: pill glass, pill ink, 24px tall, 12 / 500, 8px side padding, 9.6px corners, 6px under its control
  (beside it inside a scrolling list). it shows on hover and on keyboard focus alike, and the control's accessible name
  carries the same words. the dotted-word ⓘ explanations are a different thing: a 256px surface card with a line.

### State badge
- a word in a 4px-rounded 1px border of its own colour, 14px: `live` in ok, `no key` in bad, `benched` and `no quota` in muted.

### Voice picker
- a 32px button showing the voice (♥ first when a favourite); in the big card a boxed field. it opens a float list:
  «only ♥ favourites» at its head, favourites first, a heart per voice, the picked one ticked.

### Wave (every card, one setting)
- the settings' waveform draws every wave on the page and in the pill: six styles, `thin` the default.
- on the page each voice keeps its own pattern (seeded by its engine), never its own style: thin hairlines 1px wide
  2px apart, bars 2px rounded 3px apart, wide 6px 4px apart, dots columns of 2px dots on a 4px pitch, blocks 4px in
  fifths of the height, curve a 1.5px line.

### The pill (signature, a native panel in the daemon)
- one body, 328pt wide: a 37pt control row (a capsule, 18.5pt corners) idle; 64pt with the 27pt sentence row while
  reading, plus a 64pt row when volume or speed opens, 18pt corners once it has rows. system HUD glass under a 55% black
  tint, a 1px white line at 14%, dark in both themes.
- the control row, left to right: the wave filling the slot, volume, speed (as «1.15×», 12 / medium), a divider, pause,
  stop, a divider, the pin. there is no ✕: the pill goes with its read, on F5, or when unpinned. each control is at least
  24 × 24, a 10pt semibold glyph in white at 72%; an open control's glyph is meter indigo on an indigo capsule at 28%,
  the pin's on state is its glyph alone; hover fills white at 12%; dividers are 16pt, white at 14%.
- the wave: 20pt tall. the meter keeps 25 levels, centre-heavy (the edges reach 40% of the centre), newest in the
  centre and moving outward; each style blends those 25 levels across the marks it draws: thin, 64 hairlines 1pt wide
  spread across the slot (the default); bars, 25 bars 3pt wide; wide, 13 bars 6pt wide; blocks, 25 bars 4pt wide in
  fifths of the height; dots, 25 columns of 2pt dots 4pt apart; curve, one 1.5pt line through 64 points. live marks are
  meter indigo, a mark at rest white at 22%, a paused wave white at 45%.
- the sentence row: 13pt system text, the heard part white at 88%, the part ahead at 50%, the spoken word semibold on an
  indigo pad at 42% (4pt corners); a line that fits shows whole, a long one fades at its ends.
- the pill's own hint: 12pt over a near-black bubble (white at 11%), 6pt corners, a white 14% line, a key chip in a 30%
  outline; it stands a few points above the control, inside the pill's width.
- the wave animates only while audio with a signal plays (at most 60 fps); paused, stopped or idle it draws once and holds.

## Do's and Don'ts

### Do:
- **Do** take every colour from the `theme.css` tokens; both themes come free.
- **Do** say state in a word first, colour second.
- **Do** keep indigo for selection, focus, checked controls and the heard part of a wave.
- **Do** give every icon-only control the one dark hint bubble and a spoken name.
- **Do** draw every wave through the one waveform setting.
- **Do** keep the page still; motion belongs to a wave while audio plays.

### Don't:
- **Don't** add a shadow to a card, or a second accent colour.
- **Don't** put a brand colour anywhere but the big card's field and the 24px marks.
- **Don't** colour a resting card amber or red.
- **Don't** render text under 12px.
- **Don't** open settings in a modal or a fold that pushes the chain down.
- **Don't** animate anything at rest — no pulse, shimmer or spinner (dima's rule).
