# cv — ftr

- 🧭 asked, not built yet (a new ask, an experiment) · ⬜ built, not checked yet · 🐞 built, its check fails · ✅ passes in the app's verify recipe · 🔎 dima used it and it holds
- given/when/then lines are sixth sense's exit lines
- makes: lines name what a feature leaves behind — a file, a take, a clipboard item
- decision: lines record a choice and its reason

📌 basic shape on purpose: the redesign rewrites this map.

## every page — the browser frame

- ⬜ the browser frame holds every page
  - when anyone opens any route
  - then the page sits inside a window with three dots, a «cv · cover» tab bar and a theme toggle, and scrolls inside that window
- ⬜ the «cv · cover» tabs mark the open page
  - when the visitor clicks «cover»
  - then `/cover` opens and «cover» is the highlighted tab
- ⬜ theme: light, dark, system
  - when the visitor clicks the moon in the header
  - then the site turns dark and stays dark on the next visit

## / — cv

- ⬜ the «brief» block
  - then it lists name, email, location, links (full cv, github, linkedin, telegram), role and languages, with the photo on the right from the `sm` width up
- ⬜ «tools I use»
  - then eleven groups show their tools as icon chips: core, style, state, network, components, UX · motion, auth, db, AI, bundlers, LLM
- ⬜ «portfolio»
  - then each job shows its dates, employer link, role and a short story, newest first

## /cover — cover

- ⬜ the cover letter counts its years
  - when anyone opens `/cover`
  - then the years of experience (total, react, next.js, typescript, tailwind) count the full years since each start date in dima's career note, refreshed daily
- ⬜ «see more tools I use» jumps to the tools
  - when the visitor clicks the link
  - then `/` opens scrolled to «tools I use»
- ⬜ the contact line links email, linkedin, telegram and the full cv

## every route — not found

- ⬜ an unknown path shows «Not Found» inside the frame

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
