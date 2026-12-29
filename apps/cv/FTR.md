# cv — ftr

- 🧭 asked, not built yet (a new ask, an experiment) · ⬜ built, not checked yet · 🐞 built, its check fails · ✅ passes in the app's verify recipe · 🔎 dima used it and it holds
- given/when/then lines are sixth sense's exit lines
- makes: lines name what a feature leaves behind — a file, a take, a clipboard item
- decision: lines record a choice and its reason

## every page — the plate and its bar

- ✅ one plate holds every page, and one bar over them
  - given any width from 360 px up, light or dark, then nothing is cut and nothing scrolls sideways
  - given a page longer than the window, when the visitor scrolls, then the bar stays, lower and with round corners, and no line of the page moves by itself
  - then nothing of the page shows in the gap above the bar: no text, and neither the plate's edge nor its shadow at its sides
- ✅ the page keys: «Cover» and «CV»
  - then the key of the open page is down and its number is red; on one column it is a light
  - given a window from 940 px, when the visitor goes between `1` and `2`, then the name, the role, the status and «Me» stand on the same pixels, «Me» with the same line breaks
- ✅ theme: the system's on a first visit, then the visitor's own
  - when the visitor presses the switch, then the site changes at once and opens so the next time, with no flash of the other theme
- ✅ «Get the PDF» gives the CV as two A4 pages
  - makes: `dima-vakatsiienko-cv.pdf` in the visitor's downloads
  - given a hiring program reads the file, then every word of the CV comes out in order with its spaces, and each job keeps its title and dates
  - then the file is light and flat, tagged, and titled with his name and role
  - decision: the section numbers and the second «Experience» title are drawn as shapes, and all jobs are read in one piece after the skills; a program that saw «02 Experience» found no job at all (three free parsers on this mac, 24 Dec)
- ✅ hotkeys: `1` the cover, `2` the CV, `←` `→` the apps, `T` light and dark, `G` the PDF, `E` copies the email
  - when a key is pressed, then its control goes down and does what a click on it does, and nothing more
  - given the visitor types, holds ⌘, ctrl, alt or shift, or the key repeats, then nothing happens; a Ukrainian layout works, since a key goes by its place
  - given the CV is open, then `E` turns the envelope beside the email into a tick for 1.8 s
- ✅ `?` lists the hotkeys, with a switch that turns them all off
  - given they are off, then no key does anything, also on the next visit, and «Hotkeys» in the bar, seen when Tab reaches it, opens the list again
  - decision: the bar is drawn without that button, so it shows on keyboard focus alone (codie, dima sees it at the look)
- ✅ what slides does it once, in 200 ms at most: the needle, an app's words, a knob, the copied tick
  - given a page load, then the status light comes on, and on the cover the ticks of the years count up, once; a walk between the pages repeats nothing
  - given the system asks for less motion, then nothing slides, counts or draws itself
  - decision: motion.dev does all of it; a key's press and the bar under a scroll are css, since they must answer before a script and without one
- ⬜ a move between two of the site's pages, by a link or a hotkey, fades the page's content, about 200 ms in all
  - then the bar, the plate and the strip above it never fade: each frame shows them as on the old page or as on the new one, and no word shows over them
  - when something is pressed during the fade, in the bar or on the new page, then the press counts once, and the site ends on the page asked for last
  - given the key of the open page, then the page goes to its top and nothing fades
  - given the browser's back or forward, less motion asked for, or a browser without page transitions, then the page changes at once
  - decision: React's own `<ViewTransition>` (dima, 28 Dec); the browser's back never animates with it, and no second tool comes in for that
- ✅ a screen reader hears each page in the order it reads: the name, who he is, the work, then the rest
  - then every picture that says something has its words, and what only decorates is silent
- ✅ in a system's high-contrast mode a line draws each part, and the open page and app are underlined
- ✅ the browser tab carries its own icon: the glass, its lines and the red needle
  - given the light theme, then the glass is dark; given the dark one, then it is light; a press on the switch changes it at once
- ✅ a link sent in a chat shows its own picture: his name, his role, the glass

## / — the cover

- ✅ who he is in one screen
  - given a window of 1280 × 720 or larger, then the name, the role, the status, Me, Mission, the display, the years and the addresses all show without a scroll
- ✅ the display shows four apps, one at a time
  - when the visitor presses a name on the ruler or an arrow key under the glass
  - then the needle stands at that app, its track is brighter, and its name, line and tools show
  - given an app with no public page, then «Private» stands cut into the plate in the place of «Open»
  - given no javascript, then the arrow keys are not drawn
  - decision: speak is first (dima, 23 Dec)
- ✅ the record under the glass is lit by a lamp that goes with the needle
  - when another app opens, then the light goes to that app's place in one short move, with no swing past it
  - when the pointer moves over the glass, then the light leans to it in the next frame, with no delay, and stays where he left it; a finger moves nothing
  - given the visitor asks for less motion or less data, then the still record stays, its light still, and nothing more is loaded
  - given the browser has no graphics for it, or takes them away, then the still record is there, never an empty glass
  - decision: true 3D, and its light follows the pointer at once; the sweep was «too bouncy and too springy» (dima, 24 Dec, W122). something more extraordinary there is his to shape later
- ✅ the years count themselves
  - then a year with a tool counts only once it has fully passed, by Kyiv's day, and the place says UTC+2 in winter and UTC+3 in summer
  - decision: full years only (dima, 23 Dec)
- ✅ an address opens on a press and copies by its small button
  - makes: on the clipboard, a link's address whole, with its `https://`; the email as it is
  - then the links read «GitHub», «LinkedIn», «Telegram», for a screen reader and a program that reads the page too, and the email is the email
  - given the browser copied, then a tick shows for 1.8 s; given it refused, then a cross for 4 s, the name lit, and the whole address is selected, not the name; a screen reader hears either
  - decision: the name shows and the full link lies under it; the PDF keeps `github.com/…` as its text, since a hiring program may read only what is visible (dima, 28 Dec)
- ✅ the printed cover is light and flat, with no bar and no display, and each link is its short address, for nobody presses a name on paper

## /cv — the CV

- ✅ the whole CV on one plate, every word from the content file
  - given a wide window, then the jobs stand left and the facts, skills, strengths, first jobs and schools right; under 940 px they are one column, the jobs first
  - given a screen reader, then Experience is one piece and the right column comes after it
  - decision: one client's name stays off the site until dima says so, so that line differs from the board
- ✅ a job says who, what and when in its first line
  - then the running job's dates are cut into the plate with a light on, and past ones are not
- ✅ a tool's badge carries the light of its kind, eight kinds and a grey one
- ✅ the links at the top read «GitHub», «LinkedIn», «Telegram», each with its full address under it
- ✅ a link to another site opens in a new tab, on the cover too, so the CV stays open
  - decision: on one column a link inside a text is 29 px high, not 42: taller ones would take each other's press
- ✅ a print from the browser is light, with no bar; no job and no school is torn between two sheets; the links at the top are their short addresses

## any other address

- ⬜ «You may have reached aliens here.», and «Return» leads to the cover
  - then the answer's code is 404, and «Return» stands at the window's bottom from the first moment, with no scroll at 390 × 660 or larger; a lower window scrolls
  - then the cover's record hovers over it as a saucer: it drifts in once, within a second its light falls on «Return», and nothing moves after that
  - given less motion asked for, then it stands there from the start; a screen reader hears nothing of it
- ✅ the old `/cover` leads to `/` for good

## scripts

- ✅ `bun run content:write` makes the site's words anew
  - makes: `src/content.ts`, from dima's private cv source and the start dates in his career note
  - given a comment in the source calls a job a draft, then that job carries the draft mark or nothing is written
  - given a field in either file that the script's list does not hold, then nothing is written and the field is named
  - given a job marked as a draft, then it passes only in the very words dima picked on a board; one changed word stops the script by name
  - given a name the source keeps off the site, then the site's own words stand in its place
  - decision: bytes is public and the source is private, so the script holds a list of what may pass, never of what may not
- ✅ `bun run content:check` turns red when a word was forgotten
  - given a word changed in the source and not here, an unlisted field in `src/content.ts`, or a hidden name anywhere in the repo, then it exits 1 and says which
  - given a machine without the source, then it says so and passes
- ✅ `bun run paper:write` prints the PDF and draws the link's picture anew
  - makes: `public/dima-vakatsiienko-cv.pdf` and `src/app/opengraph-image.png`, 1200 × 630, by Chrome from pages only `next dev` has
  - given a page fails, or a word stands past its sheet, then the last good file stays
- ✅ a build warns once the PDF has fallen behind the page by itself
  - given a year that passed or a clock change since the PDF was printed, when the site is built, then the build's log names each line that differs, what the PDF says and what the page says, and the build passes
- ✅ `bun run paper:check` reads the PDF back, before a push too
  - given a changed word, a year that passed, summer time, a lost link, or a colour, a logo or a line that moved, then it exits 1 and says which
  - then it names the next day the PDF will differ from the site by itself: a year that passes or the clock change
  - given ci, then a test is red when the words or the file are not those of the last print
- ⬜ `bun run dev:analyze` opens next's bundle analyzer
- ⬜ `bun run dev:vc` runs the site under `vercel dev`
