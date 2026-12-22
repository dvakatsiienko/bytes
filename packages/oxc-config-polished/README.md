# oxc-config-polished

An `oxlint` and `oxfmt` config in three parts:

- `lint` — the rules that catch mistakes and keep code consistent
- `format` — the formatter's options and the import order
- `look` — spacing, alignment and prop order, which no formatter offers

## Use it

```bash
bun add -d oxc-config-polished oxlint oxfmt
```

```ts
// oxlint.config.ts
import { lint } from 'oxc-config-polished/lint';
import { look } from 'oxc-config-polished/look';

export default { ...lint, extends: [ look ] };
```

`extends` hands over rules and plugins only: a spread `lint` keeps its environments and globals.

```ts
// oxfmt.config.ts
import { format } from 'oxc-config-polished/format';

export default {
  ...format,
  sortTailwindcss: { stylesheet: './src/theme.css' },
};
```

`oxc-polish src` formats a folder, then applies the look; css and json get the formatter alone. `oxc-polish --check src` changes nothing and names each file that would move. Each file runs with the `oxfmt.config.ts` of its own package. The command runs on Bun.

A file that came back unchanged is remembered in `node_modules/.cache/oxc-polish` and skipped until its text, a config, the stylesheet or a tool's version changes.

## Publish

The source manifest is private on purpose: `bun run build` writes `dist/`, and that folder is what npm gets.

To release, raise `version` in `package.json`. Once that reaches `main`, the workflow `publish-oxc-config.yml` tests, builds and publishes it; npm trusts that file on `main` alone, so no key and no approval is needed. A version npm already has is skipped. A commit that skips CI releases nothing: start the workflow by hand on `main`.
