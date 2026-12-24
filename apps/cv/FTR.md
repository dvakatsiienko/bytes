# cv — ftr

- 🧭 asked, not built yet (a new ask, an experiment) · ⬜ built, not checked yet · 🐞 built, its check fails · ✅ passes in the app's verify recipe · 🔎 dima used it and it holds
- given/when/then lines are sixth sense's exit lines
- makes: lines name what a feature leaves behind — a file, a take, a clipboard item
- decision: lines record a choice and its reason

📌 the site is being built anew from the sealed boards (BYT-36); a 🧭 line is a coming slice.

## every page — the plate and its bar

- ✅ one plate holds every page, and one bar over them
  - given any width from 360 px up, light or dark, then nothing is cut and nothing scrolls sideways
  - given a page longer than the window, when the visitor scrolls, then the bar stays, lower and with round corners, and no line of the page moves by itself
- ✅ the page keys: «Cover» and «CV»
  - then the key of the open page is down and its number is red; on one column it is a light
- ✅ theme: the system's on a first visit, then the visitor's own
  - when the visitor presses the switch, then the site changes at once and opens so the next time, with no flash of the other theme
- 🧭 «Get the PDF» gives the CV as two A4 pages
- 🧭 the hotkeys, and the list that switches them off

## / — the cover

- ✅ who he is in one screen
  - given a window of 1280 × 720 or larger, then the name, the role, the status, Me, Mission, the display, the years and the addresses all show without a scroll
- ✅ the display shows four apps, one at a time
  - when the visitor presses a name on the ruler or an arrow key under the glass
  - then the needle stands at that app, its track is brighter, and its name, line and tools show
  - given an app with no public page, then «Private» stands cut into the plate in the place of «Open»
  - given no javascript, then the arrow keys are not drawn
  - decision: speak is first (dima, 23 Dec)
- ✅ the years count themselves
  - then a year with a tool counts only once it has fully passed, by Kyiv's day, and the place says UTC+2 in winter and UTC+3 in summer
  - decision: full years only (dima, 23 Dec)
- ✅ an address opens on a press and copies by its small button
  - makes: the address on the clipboard
  - given the browser copied, then a tick shows for 1.8 s; given it refused, then a cross for 4 s and the address is selected
- ✅ the printed cover is light and flat, with no bar and no display

## /cv — the CV

- ✅ the whole CV on one plate, every word from the content file
  - given a wide window, then the jobs stand left and the facts, skills, strengths, first jobs and schools right; under 940 px they are one column, the jobs first
  - given a screen reader, then Experience is one piece and the right column comes after it
  - decision: one client's name stays off the site until dima says so, so that line differs from the board
- ✅ a job says who, what and when in its first line
  - then the running job's dates are cut into the plate with a light on, and past ones are not
- ✅ a tool's badge carries the light of its kind, eight kinds and a grey one
- ✅ a link in the CV opens beside it, so the CV stays open
- ✅ a print from the browser is light, with no bar, and no job is torn between two sheets

## any other address

- 🧭 the page that says nothing is here

## scripts

- ✅ `bun run content:write` makes the site's words anew
  - makes: `src/content.ts`, from dima's private cv source and the start dates in his career note
  - given a field in either file that the script's list does not hold, then nothing is written and the field is named
  - given a job marked as a draft, then it passes only in the very words dima picked on a board; one changed word stops the script by name
  - given a name the source keeps off the site, then the site's own words stand in its place
  - decision: bytes is public and the source is private, so the script holds a list of what may pass, never of what may not
- ✅ `bun run content:check` turns red when a word was forgotten
  - given a word changed in the source and not here, an unlisted field in `src/content.ts`, or a hidden name anywhere in the repo, then it exits 1 and says which
  - given a machine without the source, then it says so and passes
- ⬜ `bun run dev:analyze` opens next's bundle analyzer
- ⬜ `bun run dev:vc` runs the site under `vercel dev`
