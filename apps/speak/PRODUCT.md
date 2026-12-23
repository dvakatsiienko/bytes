# Product

<!-- impeccable:product-schema 1 -->

## Platform

web, plus a native daemon

on this mac only: the admin is served on 127.0.0.1:7386 by the launchd job `x-speak-admin`, never deployed; x-speak,
a swift daemon under its own launchd job, does the reading and draws the pill.

grade: **prod** — finished as if shipped: every state drawn, night included, polish at a public app's level.

## Users

mine: my personal app, for my own use.

- the daily use happens outside the admin: F4 on a selection in any app reads it aloud through x-speak, and a new
  F4 overrides the reading; F4 with nothing selected, or ⇧F4 always, pauses and resumes; F5 stops.
- the admin stays open in a tab all day: tune the chain, the voices and speed, hear a change, then save. the
  pill and the admin both get top-tier design (dima, 2026-09-30).

## Product Purpose

dima, 2026-09-30: «I use it to hear 90% of text instead of reading … the read aloud hotkey is the most used hotkey
across my whole system.»

dima, 2026-12-02 (FRM-281:W27): «I read aloud an incredibly large number of times each day, so every bit of speed at
the start of a read-aloud truly matters to me.»

one key reads any selection aloud, at once, in a voice dima picked; one page sets, per language, which engines read
and in what order, and how each sounds, and lets him hear a change before saving it. success: the next F4 starts
fast and sounds the way dima wants, without editing the settings file by hand.

## Positioning

- one key reads a selection in any app, including electron apps and editors.
- an ordered chain per language falls back on its own when an engine fails, is slow, or runs out of quota, with
  local kokoro always there.
- english, ukrainian and russian, per chunk: a mixed line switches language mid-sentence.
- a cleaner makes tech text speakable: a path says its last part, ids are cut, a code block is skipped and the pill
  says so.

## Operating Context

- x-speak owns the hotkeys, the engines and the pill. the admin holds no settings: it reaches the daemon only over
  its control socket, and the daemon keeps the settings in one place outside the repo.
- engines: elevenlabs, fish, kokoro (local, on this mac), speechify and the macOS voice; each engine's key
  sits in the macOS keychain, typed in the admin, never in the settings file.
- the pill: a floating dark-glass capsule with a live wave, ⏸ / ▶, ■ and stick, shown while x-speak speaks; its
  volume and speed open a row in its body, and its sentence line lights the spoken word in step with the audio. it
  drags anywhere, keeps its spot per display, and rests whole inside the outer left and right edges of his screens.
  it is the product's most-seen surface.
- each finished read leaves one record in `~/.local/share/x-speak/reads.jsonl`, with no word of what was read;
  `daemon:first-audio` prints how soon reads began to sound.

## Capabilities and Constraints

- female voices only; no emoji read aloud.
- every voice is equally loud with no setting for it, and the loudest speech stays clean; the one loudness control is the pill's volume.
- a preview plays the page's sample line with the card's unsaved settings, and the heard part of its wave fills in as
  it plays, steadily over the whole read; a ♥ saves at once; save asks the daemon, which writes the settings or says why not.
- the header and the save bar never cover a card: the cards scroll between them. F5 stops any speech, a card's ■ its
  own preview; the header stops nothing.
- an engine out of quota is skipped by the chain and shown as such on its card.
- a fresh read starts fast: on kokoro, a long first sentence with no comma to cut at plays its first five or so words while
  the rest renders.
- every setting and icon-only control explains itself in one line, on hover and on keyboard focus.
- the glossary is `GLOSSARY.md`; the feature map is `FTR.md`; the look is `DESIGN.md`.
- the cut (the 2026-09-30 re-shape). in: the keys, the pill's volume and speed controls, the pill's word highlight,
  the admin redesign with expressive provider cards, an in-app highlight as an experiment. out: highlight in
  terminals and pdfs, chrome by default, new engines, dropping any provider — every engine stays, they are dima's
  playground.
- the save bar shows the week heard: minutes listened, reading saved and what the cleaner cut, the apps and each day in its hovers and the opened week, all summed from the read records (FRM-292).

## Brand Commitments

- part of bytes, an x-com product.
- names: speak (this admin), x-speak (the daemon). one name per thing on every layer.
- ui copy: lowercase, short, plain words.
- the pill is the brand's centre; the page takes its cues from it.

## Evidence on Hand

- the running admin on http://127.0.0.1:7386 and the pill on screen while speaking.
- favicons in `public/` (`speak-light.svg`, `speak-dark.svg`, png sizes).
- no screenshots, marks or copy beyond these; nothing to invent.

## Product Principles

1. hearing beats reading: every setting can be heard before it is saved.
2. the chain never leaves dima in silence: a failing engine falls through, visibly.
3. instant or it is broken: a press, a pause and a preview answer at once; the first sound of a fresh read included.
4. one person's tool: no onboarding, no accounts, no explanations he does not need.
