---
name: vellum
description: the designer's decisions, pinned to live screens; one matte ceramic tool on a desk, one lamp for what waits
colors:
  lens: "oklch(0.49 0.22 314)"
  lens-dark: "oklch(0.76 0.16 314)"
  lens-ink: "#ffffff"
  lens-ink-dark: "#1f0a28"
  ring-line: "oklch(0.56 0.26 314)"
  done: "oklch(0.88 0.2 124)"
  done-dark: "oklch(0.88 0.19 124)"
  done-ink: "#20260a"
  desk: "#cfcbc2"
  desk-dark: "#0f0e0d"
  desk-ink: "#4b473f"
  desk-ink-dark: "#97918a"
  desk-dot: "#bcb7ac"
  desk-dot-dark: "#242220"
  tray: "#c3beb3"
  tray-dark: "#1b1917"
  slab: "#f6f3ee"
  slab-dark: "#211f1d"
  tile: "#fffefc"
  tile-dark: "#2e2b28"
  well: "#e3dfd6"
  well-dark: "#171514"
  key: "#fffefc"
  key-dark: "#393531"
  pressed: "#dad5ca"
  pressed-dark: "#131110"
  ink: "#24211d"
  ink-dark: "#f0ede8"
  ink-muted: "#5f5a51"
  ink-muted-dark: "#b3aca4"
  primary: "#2c2925"
  primary-dark: "#ebe6de"
  primary-ink: "#f8f6f2"
  primary-ink-dark: "#211e1b"
  hairline: "#dcd8cf"
  hairline-dark: "#35312e"
  focus: "#736d63"
  focus-dark: "#a39c92"
  destructive: "#b3251e"
  destructive-dark: "#ff8a7d"
typography:
  headline:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: "28px"
  title:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: "24px"
    letterSpacing: "-0.01em"
  title-small:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: "24px"
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  body-strong:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: "20px"
  label:
    fontFamily: "Hanken Grotesk Variable, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "14px"
  2xl: "18px"
  3xl: "22px"
spacing:
  option-gap: "8px"
  edge: "12px"
  inset: "14px"
  gutter: "22px"
  panel-width: "384px"
components:
  slab:
    backgroundColor: "{colors.slab}"
    textColor: "{colors.ink}"
    rounded: "{rounded.3xl}"
    width: "384px"
  tile:
    backgroundColor: "{colors.tile}"
    textColor: "{colors.ink}"
    rounded: "{rounded.2xl}"
    padding: "14px"
  well:
    backgroundColor: "{colors.well}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "12px"
  key:
    backgroundColor: "{colors.key}"
    textColor: "{colors.ink}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.xl}"
    padding: "10px 14px 10px 12px"
  key-picked:
    backgroundColor: "{colors.pressed}"
    textColor: "{colors.ink}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.xl}"
    padding: "10px 14px 10px 12px"
  key-lit:
    backgroundColor: "{colors.lens}"
    textColor: "{colors.lens-ink}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.xl}"
    height: "44px"
  lamp:
    backgroundColor: "{colors.lens}"
    size: "8px"
  done-mark:
    backgroundColor: "{colors.done}"
    textColor: "{colors.done-ink}"
    size: "14px"
  count:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-ink}"
    typography: "{typography.label}"
    padding: "0 6px"
  answered-line:
    textColor: "{colors.ink-muted}"
    typography: "{typography.body}"
    padding: "8px 14px"
  part:
    backgroundColor: "{colors.tile}"
    textColor: "{colors.ink}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.xl}"
    padding: "10px 16px"
  section:
    backgroundColor: "{colors.tray}"
    textColor: "{colors.desk-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.3xl}"
    padding: "10px 16px"
  level-closed:
    backgroundColor: "{colors.tile}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "10px 16px"
  screen-title:
    textColor: "{colors.desk-ink}"
    typography: "{typography.body}"
---

# Design System: vellum

## Overview

**Creative North Star: "One Matte Ceramic Tool on a Desk"**

screens lie on a stone-coloured desk, and one ceramic tool lies beside them. the slab is its body. a tile is the part raised for him, a well is pressed in and takes his words, a key sits low and sinks when it is picked. nothing shines.

the tool has one lamp, and it is purple. it is lit where something waits for him, and a thin line runs from it to the spot on the screen. everything else is warm stone and warm ink. a small lime mark says a thing is done: ticked, or built.

the desk belongs to the screens, so vellum draws as little as it can on it: a title above each screen, the ring, the comment bubbles, a small map. the page follows the system theme live. the screens keep their own colours in both themes, and so does the ring.

**Key Characteristics:**
- one material: a fine-grained matte ceramic, in warm stone by day and warm near-black by night
- one lamp: purple means «waits for you»
- small lime for what is settled, and nothing else
- depth from tone and one soft shadow; wells go in, keys stay low
- lines drawn on the screens keep their width in the window at every zoom

## Colors

warm stone and warm ink; the two hues are signals, never decoration.

### Primary
- **Lamp Purple** (`lens` / `lens-dark`): the lamp of the open decision, or of the next one when none is open; the line to its spot; the tick with something to take; «wake the designer» while a ticked answer is unread; a design that waits. a purple on the red side, since the screens may carry a blue one of their own. on a tile it holds 7.1:1 in light and 6.2:1 in dark.
- **Lamp Ink** (`lens-ink` / `lens-ink-dark`): the words on a lit key.
- **Ring Purple** (`ring-line`): the ring on the screen and the bubble of the open comment. one value in both themes.

### Secondary
- **Done Lime** (`done` / `done-dark`): a small round mark with a check: on the key that is ticked, and on a decision that is built.
- **Done Ink** (`done-ink`): the check on it, 11.3:1.

### Neutral
- **Desk, Desk Ink, Desk Dot** (`desk`, `desk-ink`, `desk-dot`): the surface under everything, the screen titles lying on it, and its faint 22px dot grid.
- **Tray** (`tray`): a section of a drawing, a shallow place cut into the desk.
- **Slab, Tile, Well** (`slab`, `tile`, `well`): the three depths of the tool: its body, the raised part, the pressed-in part.
- **Key, Pressed** (`key`, `pressed`): a key at rest and a picked one. pressed is a step deeper than a well.
- **Ink, Muted Ink** (`ink`, `ink-muted`): ink holds 11:1 or more on every surface in light and 10.4:1 or more in dark; muted ink holds 4.7:1 or more.
- **Primary** (`primary`, `primary-ink`): near-black in light, near-white in dark. the counts in the tabs, the check of a picked option, a bubble that waits for him, a live screen's outline.
- **Hairline, Focus** (`hairline`, `focus`): thin borders; the focus outline, a neutral and never the lamp.
- **Destructive** (`destructive`): words about what is not saved or cannot be read. text only, never a fill.

### Named Rules
**The One Lamp Rule.** purple means «waits for you» and is the only lamp: the dot of the open or next decision, the number's mark of the open or next comment, the hairline and the ring or the corners at its spot, the tick with something to take, «wake the designer» while a ticked answer is unread, a design that waits. three named exceptions are just vellum's own colour: the favicon, the caret and the text selection. nothing else is purple.

**The No Orange Rule.** there is no orange anywhere, in no mark, state or icon.

**The Small Lime Rule.** lime is small and rare: the check of a ticked key, and the mark of a decision that is built. it is a fill with dark ink on it, never text on a light ground.

**The Never Mixed Rule.** purple and lime never meet in one mark. a thing waits or it is done.

**The One Ring Rule.** the ring is one purple in both themes, with a pale edge, because the screens keep their own colours.

## Typography

**Body Font:** Hanken Grotesk Variable (with system-ui)
**Label/Mono Font:** kit mono, only for error text

**Character:** one plain grotesk. of the decisions, the open question is the one large thing in the panel; the rest is told apart by weight and muted ink.

### Hierarchy
- **Headline** (600, 20px): the headings of the full-page errors.
- **Title** (600, 17px on 24px, -0.01em): the open question, the opening words of a folded comment, the summary with no decision open, a design's name.
- **Title Small** (600, 16px): the name of what is open, in the head; «comments» over a drawing's list, the title of the «about» card, and the heading of a part that stopped drawing.
- **Body** (400, 14px): the other questions, the why, notes, the round's status, screen titles on the desk.
- **Body Strong** (500, 14px): keys, tabs, his answer in an answered line.
- **Label** (400, 12px): states, times, «recommended», the chip that says where a comment is. the name over a run of bubbles is 600. counts and bubble numbers go to 600.
- **Mono** (400, 12px): error text.

numbers that change are tabular. a note line is 16px in a narrow window, so a phone does not zoom into it.

### Named Rules
**The One Large Question Rule.** of the decisions only the open one is 17px semibold in the panel, and a closed one never competes with it. a comment is the other way round: its opening words are large while it is folded, and open all its words are one size.

**The Muted Second Line Rule.** a second fact sits in muted ink at the same size or one smaller. it never gets its own colour.

## Layout

the screens take the window; the head lies at the top left of every page, 12px off the edges. the panel's slab stands over the desk at the right, 384px wide and 12px off the edges. top to bottom it holds the two tabs in a well with the button that puts it away beside them, the scrolling list and the foot. the desk is one: the screens run on under the slab, and the view is framed beside it. the map floats 12px from the bottom-left corner, a design's comment key stands by the slab, and at the lower right when the desk beside the panel is under 1024px wide.

in the slab, text starts at 22px. a tile is 8px in from the slab and 14px inside, so its text starts on the same line. options are 8px apart, the parts of an open decision 14px. what scrolls fades out over 14px at both ends of the list. the note line and its tick stick to the foot of the list, always whole, when the list is 240px or taller. in a shorter one they would cover the choices, so they scroll with the rest.

under 768px the panel's slab becomes the lower 72% of the window, 56% in a drawing, full width, with only its top corners round. the map and the line to the spot go away; the ring stays.

the designs page is a centred column up to 896px, with cards at least 250px wide and 16px apart. designs that wait come first.

### Named Rules
**The One Line When Answered Rule.** an answered decision has its mark and its question on one line, cut short at the end, and under it his answer whole: the pick in ink, then his notes. its id and its version are on hover alone.

**The One Line Foot Rule.** the foot is a dot for who listens, its name on hover, one link, «2 wait for you», and «wake the designer» while there is something to wake for. a call nobody heard has a line of its own under the link, and so have answers that can't go yet, «1 waits for its pin». with nothing pending all of it but the dot is away. a server that is gone is one line, «the local server does not answer».

## Elevation & Depth

depth is tone first: desk, slab, tile, going up; well and pressed key, going in. then one soft shadow, warm in light and black in dark, falling straight down, with a short contact shadow where a part stands. a faint light line on the top edge keeps a part from melting into the one under it.

every ceramic part and the desk carry the same fine grain, a 180px tile drawn at 120px. an unlit key has a very faint tone from top to bottom; a lit one is flat.

### Shadow Vocabulary
- **Slab** (`0 2px 4px rgb(var(--cast) / 0.1), 0 24px 48px -14px rgb(var(--cast) / var(--cast-slab))`): the panel, the map, notices on the desk, the new comment's line, the «about» card.
- **Tile** (`0 1px 2px rgb(var(--cast) / 0.12), 0 10px 22px -10px rgb(var(--cast) / calc(var(--cast-slab) * 0.7))`): the open decision or comment, the current tab, a design card, the keys list.
- **Key** (`0 0 0 1px var(--edge-dark), 0 2px 4px -1px rgb(var(--cast) / var(--cast-key))`): low, about the height of a real key.
- **Well** (`inset 0 1px 2px var(--sink)`, with a thin inner edge): a note line, the tabs' groove, a design's picture, a notice in the panel.
- **Part** (`0 0 0 1px var(--edge-dark), 0 2px 0 1px rgb(var(--cast) / calc(var(--cast-key) * 0.4))`): a part of a drawing. it has no blur and no grain, because thousands may be in sight and a blur is drawn anew at every step of a zoom.
- **Sheet**: a screen on the desk, a thin edge and one soft shadow, zoom-proof.

### Named Rules
**The Matte Rule.** a fine grain, low keys, wells that are pressed in. no shine, and no gradient on the lit key. depth comes from tone and one soft shadow.

**The Half Grain Rule.** on a 1x display the grain is half as strong, since each grain is a whole pixel there.

**The Zoom-Proof Line Rule.** any line vellum draws on the screens divides its width by the current zoom (`--zoom`), so it is as wide in the window at every zoom.

## Shapes

soft and generous, and tighter the smaller the part: slab and design card 22px, tile 18px, keys and wells 14px, key caps 6px. lamps, marks and counts are round. screens are square: they are his work, not part of the tool.

the ring takes the corner of the element it marks plus its 5px gap. a comment's bubble is a round drop with one sharp corner, bottom left, and that tip stands on the element's corner. the comment cursor is the same drop with a longer tip, Ring Purple with a white and a dark edge.

a decision's state is a shape before it is a colour: a lamp or an empty ring for one that waits, half-filled once something is picked, a check in a thin ring for sent, two checks on ink for read, a check on lime for built, a dashed ring for out of reach. the mark says its name on hover, and no word stands beside it.

## Components

motion is short and one-shot: a press 120ms, what opens rises 4px in 160ms, the ring fades in over 160ms, the view glides in 200ms, and so does what is left of a drag.

### Named Rules
**The Short Motion Rule.** motion takes at most 200ms. under reduced motion there is none but the tick's hold fill, because that fill shows time.

**The Always Tied Rule.** the line from the panel always ends on its ring, in every frame of a drag, a glide or a zoom. it goes round a screen that lies between, through the free gap; with no gap in the window it goes over it. over any screen, its own too, it takes the shortest side: a decision's line is thin and quiet there, a comment's keeps its width and its edges. a ring out of sight has a small arrow at the edge it lies behind. a comment's line and corners rest once the view stood still for 5 seconds, and a move brings them back.

### The Lamp (signature)
- an 8px purple dot with a 3px glow at 20%; for a comment, its number's mark instead. one in the panel at a time: on what is open, or on what is next. on the designs page, one on each design that waits.

### The Line
- a 1.25px hairline out of the lamp, through the gaps between the screens, to a 3px dot on the ring; over a screen it is 1px at 55 %. its turns are cut at 6px. with the lamp's row scrolled away it leaves the slab at that end of the list.
- a comment's is 1.5px in Ring Purple between a pale and a dark edge, so it is seen on white, on black and on violet art.

### The Ring (signature)
- a 2.5px purple line 5px off the element, a 1.5px pale edge outside it (white at 90%), and one soft dark shadow. zoom-proof. an element that is gone draws no ring.
- **Corners:** a comment has no ring but four thin corners, 16px, in the same three tones as its line, with nothing over the element. a press on its number or `esc` turns line and corners off.

### Keys
- **Option:** full width, at least 44px high, left-aligned, its number first in a small pressed-in cap. «recommended» stands at the end in muted ink.
- **Hover / press:** the tone darkens by 6%; a press moves it 1px down.
- **Picked:** pressed in, a step deeper than a well; the number becomes a check on a primary cap. never purple.
- **Lit:** the one key that is next, a flat purple with its own ink. it is lit only when it can be pressed.
- **Quiet:** kit's ghost button, for reopen, reword and throw away.
- **Focus:** a 2px neutral outline, 2px off.

### The Tick
- 44px high, beside the note line. it reads «tick» in every state. a tap sends the answer and wakes nobody; a hold fills it over a second, ticks and wakes the designer. ticked, it goes pressed and its check sits on lime. its hover has a row of glyphs a way to press it, and nothing stands under the line.

### Wells
- note lines, 44px and growing with the words; the tabs' groove; a notice in the panel such as «target moved» or what is not saved yet.

### Tabs
- two links in one well; the current one is a tile. a count of what waits is on primary; beside it, on «comments», the number of new answers in an outlined pill. with nothing waiting, the total stands in plain muted ink.

### Decision
- **Open:** a tile, its question large, then options, why, notes, and the note line with its tick.
- **Not answered:** flat on the slab, its question whole. hover lifts the tone, not the row.
- **Answered:** the question on one line, his answer whole under it. a press on the head, open or closed, folds and unfolds it, and the head darkens under the mouse to say so.

### Comment
- the same tile and the same flat row. **folded**, its opening words are large, three lines at most, and a chip in the last line says the screen, or the part of a drawing; the element is on the chip's hover. **open**, its head is one line, the number, the chip and where his last word is, and under it a chat.
- **Chat:** every entry is 14px in a bubble with 18px corners, at most 88% wide. his stand at the right, filled with pressed, sharp at the lower right; an agent's at the left, a hairline and no fill, sharp at the lower left. the name stands once over a run, 4px between bubbles, 10px more where the speaker changes, the time on a bubble's hover. pictures and what an agent would take are in the bubble they belong to.
- its mark is the small drop with its number, drawn as on the screen, at the start of its first line: the ring's purple when it is open or next, dark when it is his turn, a pale outline otherwise. on the screen, a waiting one is filled with primary, the others are pale with a dark edge, the open one takes the ring's purple. far out they stand side by side, over the next screen too. one that asks has tick and replay as one pair side by side under its note line, 36px high, in the same look.

### Head
- one small slab, the same on every page: 48px high with 18px corners. it holds the mode's sign, which leads to its list, «designs» and «blueprints» in a well with the current one a tile and their key `b` at its end, the `?` key, the gear, and last the name of what is open, cut at 320px, with a design's round, but for a desk under 384px wide. so all but the name stands on one spot, with something open or not. the two modes are words wherever the name still fits beside them with the panel open; in a window under 480px, and from 672 to 895px, they show as their signs alone, on the lists too.
- **Keys list:** a tile 8px under the head, 336px wide; a drawing's takes two columns in 688px from 768px of desk, and three in 992px from 1024px. its rows are 28px high, 25px in a window up to 760px high, and what still does not fit scrolls.

### Design Card
- a tile with 22px corners and 16px inside, a well for its picture: the screen that waits, in front of the next one. under it the name, its round and its time; one that waits has a lamp and the first question's own words, two lines at most, or else the first comment's, and the bare numbers of both, named on hover, the comments' with the sharp corner of a comment's drop. one with nothing for him says nothing more. cards stand 24px apart.

### Blueprint Card
- the same tile and well; the picture is the drawing itself with its levels closed: its shapes in their colours, its arrows as thin lines, a bar where a shape has words, and no word. an empty drawing has an empty well, a broken one its name alone. under the name stands only a title.
- **What he does to it:** a pencil and a bin at the top right, round keys of 32px, 44px for a finger. they show under the pointer and with the focus, always on a screen without hover. the pencil turns the name into a line of its own size, and nothing on the card moves; why it can't be stands under it in the red of a fault.
- **Undo here:** a slab at the bottom of the window, in the middle, 24px from the edge, over a list that is longer; it is there for ten seconds.
- **Deleted ones:** their number, a plain line on the desk under the cards, 14px in the desk's ink with a chevron. it opens to cards of the same size as the others, with the day and the repo in quiet words and two small round keys that always show, «recover» and «rename deleted»; they do not lift, for they open nowhere. a name he types there has its red words on the line below.

### Map
- a small slab; screens as muted blocks, the framed one darker, the view bordered in ink. never purple.

### Drawing
- it lies on the bare desk over the whole window, with the head at the top left and the zoom keys at the bottom left. notices stand under the head, in the middle.
- **Zoom keys:** out, the zoom in percent, in, the whole drawing. a drawing with levels has one more, «close all that is open», disabled while nothing is open.
- **Part:** a tile with its words in the middle. a box has 14px corners; a card starts at the top left with a semibold first line and muted ink under it; a pill and a circle are round. a text lies on the desk with no tile.
- **A design's screen:** a tile with 8px corners, its title on top and the picture of its whole page under it, edge to edge, in the page's own shape and colours. with no picture yet it shows its name, and «screen of a design» under it in muted ink unless the name says screen; one that is gone keeps its picture and says «gone since 23 Dec» there. picked, it has a small slab under it with «wake it» and «open in the lens». awake, the page itself fills the window in place of its picture, with a 2px line in primary round it, and the slab says that nothing is kept, and «let it go».
- **Section:** a tray with 22px corners, its name semibold at the top left. a section in a section lies over it in the same tone, told apart by its edge.
- **Level:** a section that opens and closes in its place. closed, it is a tile with 14px corners: its name semibold, under it in 12px muted ink how much it holds, «9 parts, 1 comment» or «empty», and a chevron to the right at its end. under the mouse, or picked by keys, it stands 2px higher on a hard shadow with no blur, and a small slab beside it, 232 by 148px, shows what it holds by shapes and colours, with no words. open, it is the tray of a section, with a chevron down at the top right that closes it, 44px to press; it lies over the drawing and grows out of its tile in 180ms, and what it lies over is dimmed under 62% of the desk and stands still. one that holds the comment he reads or writes does not close, and a small slab at the bottom says why for 5 seconds.
- **Top view:** in a drawing with levels, the words of the parts that stand in no section grow as he zooms out, so they stay at least 11px in the window, as far as their part holds them whole.
- **Arrow:** a 1.5px line in desk ink with 10px corners and a small notched head, as wide in the window at every zoom; dashed, plain or with two heads. it goes round every part it does not join. its words stand beside its longest free piece, 10px clear of other arrows, never on a line. an arrow into a closed level ends on its tile, and those that then run alike are drawn as one that says how many, «3 arrows». an end that goes nowhere yet stands in the open with the same line and head: nothing marks it as a fault.
- **Selected:** a 2px line in primary, 4px off, the same in the window at every zoom; the arrows of a selected part turn to ink. never purple: a drawing waits for nobody, so it has no lamp.
- **About:** what the picked part is about, when an agent gave it words: its name at 16px semibold, the words under it at 14px on 24px, and a cross that lets go of the part. it is a slab over the drawing, 320px wide, beside its part and along with it; with no room there it stands at the right, 12px off the edge and under the comment key, and the part is framed beside it. under 768px it stands at the bottom over the keys, as wide as the window less 12px at each side and at most 32% of its height. with the list open it is no slab of its own: it stands over the list in the same slab, at most 45% of it, with a hairline under it. it is away while he points at a spot and writes a comment there.
- **Comments on or off:** the button of the numbers, in the tools and beside «comment»: on it has a ground of 20 % ink and a 2px rim, off it has neither and its sign is struck through. never the solid ink of the tool in his hand; at rest, with no comments, it is dim and bare.
- **Comment:** the same bubble as on a screen, at the corner of a part, beside an arrow or on the empty spot, the same size at every zoom. where it would hide the words of an arrow it takes the nearest spot that hides none; with none near it stays. one in a closed level has no bubble, its tile counts it. many on one part stand in rows over it, no wider than the part, or of three. the list is the same slab on the right, away until a comment is opened.
- a part never gets smaller than 24px, so it can be seen and pressed.

## Do's and Don'ts

### Do:
- **Do** build a new part from what is here: a slab, a tile, a well or a key.
- **Do** light the lamp only on what waits for him.
- **Do** say a state in shape and words too, never in colour alone.
- **Do** take behaviour from `packages/kit`, and lay the material over it in the app.
- **Do** divide any line drawn on the screens by `--zoom`.
- **Do** give each new pair of colours a contrast check in both themes; muted text holds 4.7:1 or more.

### Don't:
- **Don't** use orange, or a third signal hue.
- **Don't** use purple for hover, focus or a picked option.
- **Don't** write in lime, or put lime and purple in one mark.
- **Don't** add shine, glass or a gradient on a lit key.
- **Don't** draw over a screen more than the ring, the corners, the line and the bubbles.
- **Don't** let any motion run past 200ms, or loop.
- **Don't** put brand values into kit.
