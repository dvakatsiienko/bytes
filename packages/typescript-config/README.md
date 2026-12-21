# `@workspace/typescript-config`

One place for the TypeScript settings of every app and package here.

- `base.json` — the strict checks and the module setup; no browser, no global types
- `vite.json` — the base for a Vite app: the browser, `vite/client` and `node`
- `next.json` — the base for a Next app: the browser, `node`, Next's plugin

```json
{
  "extends": "@workspace/typescript-config/vite.json",
  "compilerOptions": { "paths": { "@/*": ["./src/*"] } },
  "include": ["src", "*.ts"]
}
```

An app sets only `paths`, `include` and extra `types`. `types` and `lib` replace the shared list, so an app that adds one
repeats the rest. A check too strict for one app is a question for this package, never an override in the app.
