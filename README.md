# cc-cockpit

My own Claude Code mods. They are for my personal use only.

The repository is a plugin marketplace. Each mod is a plugin in `plugins/<name>/`:

- `cockpit`: interface additions, such as a context window meter above the prompt.

## Install

```
/plugin install cockpit --marketplace Nagato-Yuzuru/cc-cockpit
```

## Set up

```sh
mise trust && mise install
pnpm install
pnpm dev
```

`pnpm dev` loads every plugin in `plugins/`. Run it once before `pnpm check`: the type check and the type-aware lint rules need the engine types. CI has no interactive session, so it skips them.

`pnpm verify` runs all checks (`check`, `validate`, `test`). The pre-push hook runs it.
