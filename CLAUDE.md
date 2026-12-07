# cc-cockpit

This repository holds Claude Code mods for one user. They use the function hooks API, which is early access. Load the `plugin-authoring` skill before you change a hook.

## Plugins

The repository is a plugin marketplace (`.claude-plugin/marketplace.json`). Each mod is one plugin in `plugins/<name>/`, with its own manifest and hooks module. The engine loads each module separately, so a module that does not load stops only its own plugin. Keep a mod that can fail on its own in its own plugin.

- A plugin does not import from another plugin or from a path outside its directory. The engine copies each plugin into a cache, and it does not copy files outside the plugin directory.
- The toolchain, CI, and dependency updates are shared at the repository root. A new plugin needs a line in `marketplace.json` and a reference in the root `tsconfig.json`. Its tsconfig extends `tsconfig.base.json`.
- The paths below are relative to a plugin directory.

## Architecture

The engine supplies the event chain, the state store, and the drawing surface. Do not build a second layer for these. Keep the mod thin: each abstraction of our own is one more thing to change when the engine API changes.

### Organize by feature

A feature is one interface part, for example the context window meter. Each feature has its own directory. A change to one feature touches one directory. Each feature has a boolean `userConfig` field in `.claude-plugin/plugin.json`, with the feature's name in camelCase. `register.tsx` installs the feature only when the field is on, so the person can turn it on or off in `/config`. To remove a feature, delete its directory, its line in `register.tsx`, and its field.

```
hooks/
  register.tsx          # lists the features and their flags; no other logic
  features/<name>/
    core.ts             # pure calculation: event input -> model
    view.tsx            # model -> tree; no calculation
    index.ts            # wiring; exports install(on)
  shared/               # code that two or more features use
types/index.d.ts        # the $.state contract
```

A small feature can be one file.

### Rules

- A feature does not import another feature. Dependencies go from `features` to `shared` only.
- Move code to `shared/` when a second feature needs it, not before.
- `core.ts` is pure. It does not import a view, and it imports only types from `claude-code`.
- Only `index.ts` and `register.tsx` call the engine through `$`.
- Do not add a layer across surfaces, a configuration system, or a base class for parts. Use `$.ui.resolve(e)` and the manifest `userConfig`.

### State

- A value that must stay after a reload goes in `$.state`, with a declaration in `types/index.d.ts`. A reload clears module variables, so use them only as a cache.
- Each feature uses its own key prefix in the contract.
- Do not store a value that you can calculate from stored values. Calculate it during the draw.
- A value in `$.store` can come from an earlier version of the mod. Check its shape before you use it.

### Failure

- The mod must not break a session. A hook calls `next(e)` unless it answers the event on purpose. On an error, a feature draws nothing.

### Tests

- Test `core.ts` with unit tests.
- Give each feature one test that runs through `claude plugin test` and seeds stored state from an earlier version.
