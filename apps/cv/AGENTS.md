# cv: dima's public CV

`/` is the cover, `/cv` the CV, both on one plate under one bar. a merge to main deploys his public site.

- **`FTR.md` + `GLOSSARY.md`**: every feature with its check, and the words they use. read your section before changing
  what the app does

## how it is made

- `src/content.ts` is written by `bun run content:write` from dima's private cv source on this mac, never by hand;
  `bun run content:check` (also a pre-push job) is red when it is behind. a new field starts in `script/content-schema.ts`
- that source is his private repo lookout, `~/projects/lookout/cv`: read its `AGENTS.md` before a word changes, and its `places.md` after a change went live, since other places hold the CV too
- the cover's voice is his own, casual and quiet, never the CV's words again: lookout's `style.md` § cover-voice, read before a cover word changes
- styles: `src/theme/tokens.css` names every colour with a meaning once, light then dark (the glass's own shades are in `display.css`); `frame.css`, `parts.css`, `cv.css` and
  `display.css` draw the parts as `part-*` classes; layout is tailwind in the components
- widths go by the page, never the window: `body` is the container `fit`, and `site.css` names its steps (`tight`,
  `narrow`, `column`, `tablet`, `phone`). a later one wins over an earlier one
- the drawn parts are the app's own by dima's word: kit serves the tokens' base and the dev badge alone
- css says where a part is, `move` in `src/lib/move.ts` (motion.dev's small `animate`) brings it there from where it was, and
  leaves no inline style behind. never a css transition on what slides, and never a move on what follows the pointer: it reads as a delay
- one `<ViewTransition>` in the root layout starts the fade between pages, and `src/theme/fade.css` says the rest: the new page is there at once,
  its content alone fades in, under the bar and the strip, which have layers of their own for it (a `view-transition-name`, so no pseudo element).
  never two animations there that must meet: opacity runs on another thread than size, and a busy one falls behind
- `src/record`: css owns the record's light (`--record-open`, `--record-lean`, `--record-light`), so the still record and the 3d
  one follow the same numbers; the still one lies under the other until that has drawn
- a `@property` name holds for the whole site, and a token of the same name goes blank: it starts with its part's name
- what moves by itself (the years, the UTC offset) comes from `getNow` in `src/lib/now.ts`, the one cached part
- `*.dev.ts` and `*.dev.tsx` routes exist in `next dev` only (`pageExtensions`): the dev badge's, and the pages under
  `(paper)` that `bun run paper:write` prints: the PDF and a sent link's picture. a build's list shows static pages alone
- the PDF is the CV's own parts at one real point (`--pt`), with what paper does otherwise in `paper.css`. after a changed
  word or look, and when a year or the clock moved: `bun run paper:write`; `paper:check` runs before a push, and a build warns when the PDF is behind
- `next build` type-checks; `bun run typecheck` runs the same check on demand

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
