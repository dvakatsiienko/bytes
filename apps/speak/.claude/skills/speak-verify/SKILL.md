---
name: speak-verify
description: Load BEFORE you verify a change to speak, the voice admin — «verify speak», «check the voice admin», a codie or sixth sense round on `apps/speak/`, an ftr line under speak to flip.
---

# speak-verify

run the app with `speak-run`, copy the settings file (`~/Library/Application Support/speak/config.json`) aside, then run each check below at 1280 wide. every check reads
the page AND the state behind it: a drag or a save is proven by the ranks the page renders and by the file.

## checks

1. **order** — each column's cards follow its chain in the settings file, labelled «1st / 2nd / … in the <lang> chain»,
   then the dashed cards
2. **↓** — ↓ on the first card makes it second; focus stays on its ↓; save enables
3. **mouse drag** — `agent-browser mouse` down on the first card's handle, eight moves to the last chain card's
   bottom, up: the dragged card's label reads the last rank, every other card moved up one
4. **keyboard drag** — focus the first handle, space, ArrowDown, space: that card reads «2nd in the en chain».
   again with esc instead of the last space: the order is back
5. **save** — after one change, save: the status line reads «saved · the daemon loaded it», `diff` of the settings
   file against the copy shows exactly that one change, `git status` stays clean. move it back, save, `cmp`
6. **reject** — `GET /api/config` gives a version; `PUT /api/config` with it and `{"patch":{"chain":{"en":["koko"]}}}`
   answers the daemon's «unknown name «…»» line, an empty body «a save needs the version it edits», a page opened before a hand edit
   «the settings changed since this page read them · reset loads them»; the file `cmp`s equal to a copy taken right before
   each. a worktree:
   the same over a fake daemon's socket (`bun run admin <socket>`); without one a save answers «a worktree never saves …»
7. **preview** — ▶ on the kokoro card: the status line reads «▶ kokoro · en» and the daemon log gets a
   `first audio: kokoro` line
8. **«i»** — every setting has one (budget, glide, flow, speed); focusing it shows its one line; the
   playback panel's open below the «i», clear of the header
9. **favourites** — open elevenlabs's voice list, ♡ Lily: she moves to the top as ♥; tick «only ♥ favourites»:
   only Lily stays; focus her row, Enter: the button reads «♥ Lily» and holds focus; Esc on a reopened list closes
   it with focus back on the button. save: the diff adds `"favourites": [...]` and the daemon logs «config: loaded»
10. **favicons** — `/speak-32.png` answers 200 image/png; `/../package.json` answers 404
11. **no quota** — while elevenlabs holds under 100 credits, the daemon's probe benches it with no preview needed:
    `{"op":"status"}` on the control socket reads `"no quota"` with the note «<n> of <m> credits left, refills
    <date>»; its badges read «no quota» in the muted colour, ▶ is disabled, the badge's title leads with that note.
    credits back → skip and say so
12. **glide / flow** — type 55 in the pill flow box, save: the settings file reads `meterFlowMs` 55 and the slider sits
    at 55; restore the value
13. **infinite waveform** — toggle it on: a window owned by «x-speak» is on screen (`CGWindowListCopyWindowInfo`)
    and a `screencapture -l` of it shows moving bars across two shots; toggle off: the daemon stops feeding it
    (the pill hides unless its pin is on)
14. **the daemon's scripts** — `bun run --filter speak daemon:test`: every family's line, from golden to try, reads whole («n/n»). a rollback or a try run on the live mac only on dima's word, announced
15. **the admin's tests** — `bun run --filter speak test`: green

## the redesign's boards (FRM-291)

the fifteen admin boards of the merge canvas, drafted by the sixth sense before the first board (1 Dec). each board's checks
bind from the slice that builds it; until slice C rebuilds the layout, the numbered checks above stay the page's own.
every board runs on the worktree's admin over the fake daemon, never his: `node fake-daemon.ts '<fixture>' <socket>`
beside `bun run admin <socket>`, the fake stopped by the pid in `<socket>.pid`; the key and the waveform save run against
`bun run speak:try`. a check reads the page and the state behind it (the fake's last request, `GET /api/config`, the
keychain); each board's shot sits beside its source under `~/projects/studio/designs/speak/takes/merge/project/`.

### the common floor, every board

- `document.documentElement.scrollWidth` equals the window's width
- one brand colour on the page, on the big card only
- every icon-only button: an accessible name, a hint on hover and on keyboard focus, one bubble 24 px tall, 12 / 500
- no text computes under 12 px; the page's font computes to Inter, served from the app (no request leaves `127.0.0.1`)
- at rest, with the clock frozen, `document.getAnimations()` is empty
- console `errors: 0`

### T1 merge · admin · 1440 ideal

fixture «all live», 1440 wide, source `Main.dc.html`
1. the column is 1120 wide and centred; the header is one 46 px capsule: logo linking home, language tabs (text only), settings, stop
2. the chain matches the config's en chain in order; elevenlabs is the big card: colour field 232 wide, name 24 / 700, «reads the next F4», a 48 px ▶
3. every other live engine is a light card: rail with ↑ ↓ and a drag handle, head row, well with ▶, wave, voice, speed a 24 px tall slider with a number box, and no gain row
4. numerals 28 / 700 on a 56 px track; the line ends in a dot and «past the <last voice>, silence. off the line:», then dashed rows that keep ▶
5. kept from the old list: ↓ on the first card makes it second and keeps focus on its ↓; a keyboard drag (space, ArrowDown, space) and esc-cancel; a mouse drag; save lights after each

### T1 merge · admin · 1728

fixture «all live», 1728 wide, source `admin-1728.dc.html`
1. the column is 1320 wide; no horizontal scroll

### T1 merge · admin · 900

fixture «all live», 900 wide, source `admin-900.dc.html`
1. the column is the window minus 48 px; no horizontal scroll
2. the big card's field is a 64 px band across the card's top; a well stacks (wave row, then speed)
3. at 900 × 700 with five voices, the page scrolls and the save bar stays pinned at the bottom, cards keep their size

### T1 merge · admin · night

fixture «all live», `prefers-color-scheme: dark`, 1440, source `admin-night.dc.html`
1. ground `#121212`, surface `#1d1d1f`, chrome `#1b1b1e` as computed colours
2. `pnpm -C ~/frame design:contrast apps/speak/design/tokens.json` passes every text role on paper and night at 4.5:1, output pasted

### T1 merge · admin · unsaved edits (save lit)

fixture «all live», edit fish's speed, source `admin-unsaved.dc.html`
1. the box is ringed and reads «was <old>»
2. the en tab carries a dot; its hint «unsaved edits» shows on hover and on keyboard focus
3. save is lit; the bar says «unsaved», after a second edit «2 unsaved»; reset clears ring, dot and count

### T1 merge · admin · a rejected save

fixture «a rejected save», source `admin-rejected.dc.html`
1. 5.2 typed into fish's 0.5–3 speed box: the box is flagged with its range, save sends nothing (the fake logs no `PUT`)
2. a save the fake refuses: the bar says why, in the daemon's words («fish gain is 5.2, the range is 0 to 4» on the board, drawn before the gain row left; the page says speed, 0.5 to 3)
3. `GET /api/config` returns the config unchanged
4. kept from the old list: `PUT /api/config` with no version and with a stale version each answer their line, the config file `cmp`s equal

### T1 merge · admin · no key

fixture «no key», source `admin-no-key.dc.html`
1. the card recedes: «no api key» and «set key», ▶ locked
2. the card's height equals a live card's

### T1 merge · admin · no key, the field open

`bun run speak:try`, an engine with no key, source `admin-no-key-open.dc.html`
1. «set key» opens a masked field with save and cancel in the wave's place; the card's height does not change
2. save: `security find-generic-password -s x-speak -a <engine>` finds it (the test keychain); the next `status` shows the card live, no restart
3. `config.json`, `daemon.err.log`, the reply and the toast hold no byte of the key
4. a second save replaces it; cancel leaves no item; a malformed `PUT /api/key` gets a 400 with no byte of the input

### T1 merge · admin · a chain of one

fixture «a chain of one», source `admin-chain-of-one.dc.html`
1. the one live engine is the big card; the off-the-line engines are dashed rows that keep ▶

### T1 merge · admin · daemon down

fixture «the daemon absent» (no socket), source `admin-daemon-down.dc.html`
1. the header says «x-speak isn't running» with start; every ▶ is locked
2. with the socket back: no status line shows, and no now-playing chip sits in the header

### T1 merge · admin · settings open

fixture «all live», then `bun run speak:try` for the save, source `admin-settings.dc.html`
1. the chain's top has the same y with the popover open as closed
2. the popover is flush on the header, the header's colour, inward corners, no line between
3. it holds exactly: first audio budget, pill glide, pill flow, infinite waveform, six waveform previews (bars, thin, wide, dots, curve, blocks), restart x-speak
4. «dots» saved on the try daemon: its config holds `waveform: "dots"`, every card's wave draws dots
5. restart x-speak calls `POST /api/restart` (the fake logs it); kept: pill flow 55 saved reads `meterFlowMs` 55

### T1 merge · admin · the big card plays

fixture «all live», ▶ on the big card, source `admin-big-card-plays.dc.html`
1. ▶ becomes ⏸ and ■; the field's wave is the live meter, the heard part indigo, bars `#8f94ff`
2. ■ returns the card to rest; at rest nothing animates

### T1 merge · admin · sample line edited

fixture «all live», source `admin-sample-edited.dc.html`
1. on the default line the reset chip is dim and disabled
2. after an edit it is live, its hint «back to the default line»; a click puts the default line back

### T1 merge · admin · the speechify card, its voice list open

fixture «the speechify card», source `admin-speechify.dc.html`
1. speechify is a card like the others, its real mark (from `src/marks/`), fact line «500k characters a month», its voices the ones the daemon's `voices` lists (the fake's copy: harper, beatrice, imogen, geffen, carly)
2. the voice list floats over the card unclipped (its box extends past the card's), dark, «only ♥ favourites» at its head
3. favourites on top, a heart per voice, the picked voice ticked; «Spoken Content voice (Siri)»'s heart is greyed, its hint «not supported yet» (dima, 2 Dec)
4. the big card's voice box opens the same list
5. kept: Enter on a row picks it and focus returns to the button; Esc closes with focus back on the button; save adds the favourite to the config

### T1 merge · admin · benched: the card rests

fixture «a benched lead», source `admin-benched-a.dc.html`
1. the benched card is one quiet line: a hollow number, what is left, a meter to «back <when> · in <how long>», ▶ locked
2. its computed colours are the muted ink and the line colour, no red or amber token
3. the next live engine holds the big card

### after the boards

- essentials: `run.sh <dev-port url> --wait '[data-engine]'` with § essentials' allow, at 390 and 1280, the voice list open read alone
- `bun run --filter speak test`, `typecheck`, `lint`, `daemon:test` green, each line «n/n»
- kept: `/speak-32.png` 200 image/png, `/../package.json` 404

## essentials

```bash
~/.claude/plugins/cache/x/x/<version>/skills/drive-browser/essentials/run.sh http://127.0.0.1:7386/ --wait '[data-engine]' --allow 'covered=covered by (footer|button «(save|reset)»|button\[tooltip-trigger\] «[^»]*listened»|span «no changes»)' --allow 'tab=button\[tooltip-trigger\] «(this week, day by day|[^»]*listened)[^»]*»: jumps back up and left from span\[switch\]'
```

one line, both widths. two allows:
- covered: the page scrolls under its pinned save bar by design (FRM-291 exit 2), and essentials reads a control under
  the page's own sticky footer as covered (FRM-291, 1 Dec), the bar's «listened» figure included (FRM-292)
- tab: the walk from the last card's switch to the save bar's first figure reads «jumps back up and left»; the walk
  adds the cards' box scroll to stops inside it but not to the bar below it, so the jump is its own (4 Dec). it names
  the bar's first figure, the strip at 1280 and «listened» at 390, so a jump back to a card's own control still flags

with a voice list open, «covered» names what the popover sits on — run `essentials.js` alone for that state and read it
as expected.

## evidence

- the check lines above, one each, and `errors: 0` from the console
- `essentials: <n> pass · <m> fail`, the baseline fail named as baseline
- `bun run --filter speak typecheck` and `bun run --filter speak admin:build`, read by exit code
- the settings file back byte-for-byte
