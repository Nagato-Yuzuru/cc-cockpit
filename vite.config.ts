import { existsSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vite-plus'

// The engine writes its types into each plugin's .claude-plugin/types/ when an
// interactive session loads the plugin. Without them (CI, a fresh clone),
// type-aware rules and the type check would fail on every import of
// 'claude-code', so they run only where every plugin has its types.
const plugins = readdirSync('plugins')
const hasEngineTypes = plugins.every(p => existsSync(`plugins/${p}/.claude-plugin/types/claude-code/index.d.ts`))
if (!hasEngineTypes) {
  console.warn(
    'No engine types in plugins/*/.claude-plugin/types/: type-aware lint and the type check are off. Run pnpm dev once to get them.',
  )
}

const generated = ['plugins/*/.claude-plugin/types/']

export default defineConfig({
  lint: {
    plugins: ['typescript', 'unicorn', 'oxc', 'import', 'promise'],
    categories: {
      correctness: 'error',
      suspicious: 'error',
      perf: 'error',
    },
    env: { es2024: true },
    rules: {
      // A leading `_` marks a hook argument the hook does not use.
      'no-underscore-dangle': 'off',
      // `on(...).catch(handler)` registers a hook's fallback; it is not Promise#catch.
      'promise/no-callback-in-promise': 'off',
      // A switch over a union returns in each case; the type checker proves
      // that, and switch-exhaustiveness-check keeps it true.
      'typescript/consistent-return': 'off',
      'typescript/switch-exhaustiveness-check': 'error',

      // Promises: an error must reach a handler, with its stack.
      'typescript/no-misused-promises': 'error',
      'typescript/return-await': 'error',
      'typescript/only-throw-error': 'error',
      'typescript/prefer-promise-reject-errors': 'error',
      'typescript/use-unknown-in-catch-callback-variable': 'error',

      // `any` must not travel: each use of an untyped value is a decision.
      'typescript/no-explicit-any': 'error',
      'typescript/no-unsafe-argument': 'error',
      'typescript/no-unsafe-assignment': 'error',
      'typescript/no-unsafe-call': 'error',
      'typescript/no-unsafe-member-access': 'error',
      'typescript/no-unsafe-return': 'error',

      // The function hooks API is early access; a deprecation in the engine
      // types is a change to make before the API goes away.
      'typescript/no-deprecated': 'error',

      'typescript/no-unnecessary-condition': 'error',
      'typescript/strict-boolean-expressions': 'error',
      'typescript/restrict-plus-operands': 'error',
      eqeqeq: 'error',
      'import/no-cycle': 'error',
    },
    overrides: [
      {
        // A feature reads shared code, never another feature, so a feature
        // can be deleted with its directory.
        files: ['plugins/*/hooks/features/**'],
        rules: {
          'typescript/no-restricted-imports': [
            'error',
            {
              patterns: [
                { group: ['../*/**', '!../../**'], message: 'A feature does not import another feature; move the code to shared/.' },
              ],
            },
          ],
        },
      },
      {
        // Shared code does not depend on a feature.
        files: ['plugins/*/hooks/shared/**'],
        rules: {
          'typescript/no-restricted-imports': [
            'error',
            { patterns: [{ group: ['**/features/**'], message: 'Shared code does not import a feature.' }] },
          ],
        },
      },
      {
        // The core is pure: it reads no view code,
        // and it reaches the engine only through types.
        files: ['plugins/*/hooks/features/*/core.ts', 'plugins/*/hooks/core.ts'],
        rules: {
          'typescript/no-restricted-imports': [
            'error',
            {
              patterns: [
                { group: ['../*/**', '!../../**'], message: 'A feature does not import another feature; move the code to shared/.' },
                { group: ['**/view', '**/view.tsx'], message: 'The core does not read the view.' },
              ],
              paths: [
                { name: 'claude-code', message: 'The core does not call the engine; import its types only.', allowTypeImports: true },
              ],
            },
          ],
        },
      },
      {
        // The engine's console is not a standard one; the mod logs with $.ui.log.
        files: ['plugins/*/hooks/**'],
        rules: { 'no-console': 'error' },
      },
      {
        // A test builds engine answers and fixtures by hand; the assertion or
        // the untyped edit is the fixture's claim, and the test checks it.
        files: ['**/*.test.ts', '**/*.test.tsx'],
        rules: {
          'typescript/no-unsafe-type-assertion': 'off',
          'typescript/no-explicit-any': 'off',
          'typescript/no-unsafe-assignment': 'off',
          'typescript/no-unsafe-member-access': 'off',
          // A test acts on one mounted drawing at a time, surface after surface.
          'no-await-in-loop': 'off',
        },
      },
    ],
    ignorePatterns: generated,
    options: {
      typeAware: hasEngineTypes,
      typeCheck: hasEngineTypes,
    },
  },
  fmt: {
    printWidth: 140,
    semi: false,
    singleQuote: true,
    arrowParens: 'avoid',
    trailingComma: 'all',
    sortImports: {
      groups: [
        ['builtin', 'external'],
        ['parent', 'sibling', 'index'],
      ],
    },
    sortPackageJson: false,
    ignorePatterns: [...generated, 'pnpm-lock.yaml'],
  },
})
