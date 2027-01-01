# trophy-sys — ftr

- 🧭 asked, not built yet (a new ask, an experiment) · ⬜ built, not checked yet · 🐞 built, its check fails · ✅ passes in the app's verify recipe · 🔎 dima used it and it holds
- given/when/then lines are sixth sense's exit lines
- makes: lines name what a feature leaves behind — a file, a take, a clipboard item
- decision: lines record a choice and its reason
- the first draft, 2027-01-01, one line a feature, for the redesign; the given/when/then lines come with each build

## every page

- ⬜ four places: library, campaign, journal, console
  - decision: the console becomes settings, for everyone who signs in
- 🧭 hotkeys: `1` library, `2` campaign, `3` journal, `4` settings, `/` search, `↑` `↓` a game, `⏎` opens it, `F` filters, `T` light and dark, `?` every key, with a switch that turns them off
- ⬜ a profile bar: level, tier, the way to the next level, the four trophy counts
- ⬜ light, dark, or as the system
- ⬜ how fresh the numbers are, and what went wrong when Sony cannot be read
- 🧭 a page opens with the last saved numbers, trophies included, when Sony cannot be read
- ⬜ the numbers refresh by themselves

## / — the first visit

- 🧭 a stranger types a PSN name and sees that person's page, with no account; the name is remembered on the device until they leave it
- 🧭 an odd PSN name, full of symbols, still gets in: close matches to pick from, or a pasted profile link
- 🧭 sign in with Google, and stay signed in until you sign out
- 🧭 claim your PSN name by a code put into your profile's «About Me»

## /library — the library

- ⬜ every owned game in one list, the played ones and the ones only bought
  - decision: nothing is hidden as «done»; the full list stays (dima, 2026-12-31)
- ⬜ a row: cover, platform, last played, hours, completion, a mark for a platinum
- ⬜ search by title
- ⬜ sort: last played, playtime, name; platinum games mixed in, first, last or hidden; both remembered on the device
- 🧭 one filter bar above the list: search, sort, platinum games, progress; what is on right now can be read at a glance, one press clears it all
- 🧭 a progress filter: never started, in progress, platinum; a platinum with DLC left counts as platinum
  - decision: 128 of his 237 games were never started, and nothing puts them aside today (dima, 2027-01-01)

## /library/<game> — one game

- ⬜ a link of its own for each game; a wrong link says so
- ⬜ the head: cover, platform, earned of all, completion
- ⬜ a game never started says «no trophies yet»
- 🧭 «what's left», for any started game under 100 %, a platinum with DLC left too: three trophies most players get next, a counter like 24 of 25, and a link to that game's guide
  - decision: no written hints and no list of missable trophies, guides disagree on them (dima, 2027-01-01)
- ⬜ the trophies: the base game and each DLC apart, each with its completion
- ⬜ a trophy: grade, icon, name, description, the day it was earned, how many players have it, a live counter where the game gives one
- ⬜ search in the trophies, five orders, earned ones mixed in, first, last or hidden
  - decision: they stand in the same bar as the library's (dima, 2027-01-01)
- 🧭 a hidden trophy is covered until you press it; a switch in the settings shows them all

## /campaign — the charts

- ⬜ key numbers: trophies, platinums, games played, average completion, psn points, rarity score, the split by grade
- ⬜ activity: a year of days as a grid, the longest streak as one number beside it
- 🧭 your years: a row for each year, each game's cover at the month of its first trophy, a mark for a platinum
  - decision: it takes the place of progression, a curve that only ever rises
- 🧭 hours in each game: each game is its cover, placed by hours, in three rows: platinum, no platinum yet, just tried
  - decision: it takes the place of effort, where 36 of 77 games sat on one 100 % line (dima, 2027-01-01); its list view is time to platinum
- 🧭 when you play: the days of the week against the hours, as a grid
  - decision: it takes the place of the circadian ring and night owl (dima, 2027-01-01: the ring wastes its width, the grid reads well)
- 🧭 your rarest: the eight trophies fewest players have, with their pictures and games
  - decision: it takes the place of the rarity bars; rarity drift goes, it tells nothing useful (dima, 2027-01-01)
- 🐞 unfinished: the games nearest their end, by whole trophies left
  - decision: today it counts half-done counters and prints «14.1 left»
- 🧭 no chart carries a description; a hover says three things at most
- 🧭 the charts form one full block with no gap, at every width
- ⬜ every chart also reads as a table
- ⬜ a press on a game opens it in the library

## /journal — the journal

- decision: the page stays as it is in content; the designer makes its form smarter (dima, 2027-01-01)

- ⬜ the last 200 trophies, newest first, day by day
- ⬜ a day ends at 05:00, so a late evening stays one evening
- ⬜ each day: the weekday and its trophies by grade
- ⬜ each game in a day: completion before and after, its trophies with the hour, a link to the game

## /settings — the settings, redrawn from scratch

- 🧭 your account: your PSN name, signed in as whom, sign out
- 🧭 what others see: hours, times of day and the journal, each a switch
- 🧭 hidden trophies: covered or shown
- ⬜ hide and show a game, one or all that match a search; soundtracks, artbooks and Sony's own apps hide by themselves
- 🧭 delete my data
- 🧭 for the owner alone: the reading accounts, how old each code is, a new code pasted

## scripts

- ⬜ `bun run trophies`: the same data for an agent, and an open read-only api
