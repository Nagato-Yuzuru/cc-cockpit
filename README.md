# cc-cockpit

My own Claude Code mods. They are for my personal use only.

The repository is a plugin marketplace. Each mod is a plugin in `plugins/<name>/`:

- `cockpit`: interface additions, such as a context window meter above the prompt.
- `word-keys`: zsh word keys in the prompt box, with dictionary word splitting for CJK and Thai.

## Install

```
/plugin install cockpit --marketplace Nagato-Yuzuru/cc-cockpit
/plugin install word-keys --marketplace Nagato-Yuzuru/cc-cockpit
```

## Set up

```sh
mise trust && mise install
pnpm install
pnpm dev
```

`pnpm dev` loads every plugin in `plugins/`. Run it once before `pnpm check`: the type check and the type-aware lint rules need the engine types. CI has no interactive session, so it skips them.

`pnpm e2e` starts real Claude Code sessions and checks that word-keys does not flicker. The test kit cannot raise `ui.key` or see a frame, and CI cannot run it, because CI has no logged-in session. Run it after a Claude Code update. It needs `uv`.

`pnpm verify` runs all checks (`check`, `validate`, `test`). The pre-push hook runs it.
