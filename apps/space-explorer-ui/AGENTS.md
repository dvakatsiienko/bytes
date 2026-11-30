# AGENTS.md — space-explorer-ui

vite react client for `space-explorer-api` — an apollo client demo (pagination, cache type
policies, optimistic ui). demo status.

- **`FTR.md` + `GLOSSARY.md`** — every feature with its check, and the words they use (shared words
  live in the api's `GLOSSARY.md`). Read your section before changing what the app does.

🐾 **pet project** — basic on purpose (dima, 2026-09-27): it talks to space-explorer-api's tracked sqlite, and `.env.development` pins the api to `:4000` on purpose; a worktree overrides `VITE_GQL_URL` — `space-explorer-ui-run` shows how.

## shape

- **codegen needs the api running on `localhost:4000`** — `bun run graphql:codegen` combines the
  remote schema with `src/graphql/schema/client-schema.graphql`; generated types land in
  `src/graphql/index.tsx` — never hand-edit that file
- apollo link chain: `logger → error → auth → http` (`src/lib/apollo/links/`); the auth link
  reads the token from localStorage; cache field policies in `src/lib/apollo/typePolicies.ts`
- react 19 + react-router-dom 7, tailwind v4 (`src/theme.css` `@theme` tokens) + cva,
  react-hook-form + zod
- `@/` → `src/`

scripts live in `package.json` — read them there.
