import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

const result = (isExpanded: boolean, isErrored = false, output: unknown = { stdout: 'a\nb\n', stderr: '' }) =>
  ({
    plugin: 'cockpit',
    component: 'ToolResult',
    surface: 'terminal',
    props: { tool_use_id: 't1', tool: 'Bash', output, isErrored, isExpanded },
  }) as const

const ON = { options: { compactTranscript: true } }
const KEY = { key: 'compact-transcript.t1' }
const LINE = /⎿ {2}\d+ lines?|▴ fold/

const lineOf = async ($: Engine) => {
  const ui = await $.ui.mount(result(true))
  const text = (await ui.find({ type: 'Text', text: LINE }))?.text
  await ui.unmount()
  return text
}

test(
  'the ctrl+o transcript ignores an earlier open list, folds a result to one line, and a click opens and folds it',
  ON,
  async ($, on) => {
    // An earlier version stored the open list as one string, without a shape tag.
    let isSeeded = true
    on('state.get', { key: 'compact-transcript.expanded' }, (_, e, next) => {
      if (!isSeeded) return next(e)
      isSeeded = false
      return { value: { value: 't1', version: 1 } }
    })

    expect(await lineOf($)).toBe('  ⎿  2 lines ▸')

    const ui = await $.ui.mount(result(true))
    await ui.press(KEY)
    await ui.unmount()
    expect(await lineOf($)).toBe('     ▴ fold')

    const again = await $.ui.mount(result(true))
    await again.press(KEY)
    await again.unmount()
    expect(await lineOf($)).toBe('  ⎿  2 lines ▸')
  },
)

test('the main view, an error result and a result of another shape are untouched', ON, async $ => {
  for (const props of [result(false), result(true, true), result(true, false, { file: { content: 'x' } })]) {
    const ui = await $.ui.mount(props)
    expect(await ui.find({ type: 'Text', text: LINE })).toBeUndefined()
    await ui.unmount()
  }
})

test('with the default options, the ctrl+o transcript keeps the full result', async $ => {
  const ui = await $.ui.mount(result(true))
  expect(await ui.find({ type: 'Text', text: LINE })).toBeUndefined()
  await ui.unmount()
})
