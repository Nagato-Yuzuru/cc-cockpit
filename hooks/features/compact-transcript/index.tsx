import { atom, read, update } from 'claude-code'
import type { On } from 'claude-code'

import type { Expanded } from '../../../types'
import { summarize, toggle } from './core.ts'

const expanded = atom({ plugin: 'cockpit', key: 'compact-transcript.expanded' } as const, [] as Expanded, { shape: 'v1' })

export function install(on: On): void {
  // In the ctrl+o transcript (`isExpanded`), a text or shell result draws as
  // one dim line, so the transcript reads like the main view while it keeps its
  // keyboard navigation. A click on the line shows the engine's full result,
  // and a click on the line after it folds it again. An error result keeps the
  // engine's full text.
  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    if (e.props.isExpanded !== true || e.props.isErrored) return next(e)
    const summary = summarize(e.props.output)
    if (summary === null) return next(e)
    try {
      const { Box, Button, Text } = $.ui.resolve(e)
      const id = e.props.tool_use_id
      const flip = () => update($, expanded, list => toggle(list, id))
      if ((await read($, expanded)).includes(id)) {
        return (
          <Box flexDirection="column">
            {await next(e)}
            <Button key={`compact-transcript.${id}`} onPress={flip}>
              <Text dimColor>{'     ▴ fold'}</Text>
            </Button>
          </Box>
        )
      }
      return (
        <Button key={`compact-transcript.${id}`} onPress={flip}>
          <Text dimColor>{`  ⎿  ${summary} ▸`}</Text>
        </Button>
      )
    } catch {
      return next(e)
    }
  })
}
