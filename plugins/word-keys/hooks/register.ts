import type { EngineInterface, Register } from 'claude-code'

import { applyWidget, makeIsWordChar, widgetOf, WORD_KEYS, ZSH_DEFAULT_WORDCHARS, type IsWordChar } from './core.ts'

// The process environment is fixed for the session, so WORDCHARS is read once
// per load. Once read it is a plain value, and the hook answers synchronously
// well within its 50ms budget.
let loadedIsWordChar: IsWordChar | undefined
let loadingIsWordChar: Promise<IsWordChar> | undefined

function loadIsWordChar($: EngineInterface): Promise<IsWordChar> {
  loadingIsWordChar ??= $.env.get('WORDCHARS').then(wordchars => {
    loadedIsWordChar = makeIsWordChar(wordchars ?? ZSH_DEFAULT_WORDCHARS)
    return loadedIsWordChar
  })
  return loadingIsWordChar
}

// The keys are taken in `ui.key`, before the editor sees them, and the result
// is written with `$.prompt.fill`. A `prompt.edit` hook cannot do this: the
// engine paints the editor's own result before the hook answers, so the draft
// flickers. The costs of `$.prompt.fill`: it saves no undo point, so undo
// cannot get back the killed text, and it ends the `!` shell mode. The API
// cannot read the mode, so the hook cannot step aside in it.
export const register: Register = on => {
  on('session.start', ($, e, next) => {
    void loadIsWordChar($)
    return next(e)
  })

  // `ui.key` hands the key flat, so each word key is its own matcher, and
  // other keys never wait for this plugin.
  for (const wordKey of WORD_KEYS)
    on('ui.key', { component: 'Prompt', ...wordKey }, async ($, e, next) => {
      const widget = widgetOf(e)
      if (!widget) return next(e)
      const isWordChar = loadedIsWordChar ?? (await loadIsWordChar($))
      const box = await $.prompt.read()
      const after = applyWidget(widget, box.text, box.cursor, isWordChar)
      if (after.text === box.text && after.cursor === box.cursor) return {}
      // `$.prompt.fill` is not `Array.prototype.fill`; the rule reads it as one.
      // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type
      const { isFilled } = await $.prompt.fill({ text: after.text, cursor: after.cursor })
      // Without the fill, the editor does its own word edit.
      return isFilled ? {} : next(e)
    })
}
