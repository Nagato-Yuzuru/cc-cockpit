import { atom, read, update } from 'claude-code'
import type { EngineInterface as Engine, On } from 'claude-code'

import { joinSegment } from '../../shared/band.tsx'
import { notify } from '../../shared/notice.ts'
import { nextTold, responseTokens, toMeter, toReading, type Reading, type Severity } from './core.ts'
import { view } from './view.tsx'

const reading = atom({ plugin: 'cockpit', key: 'context-meter.reading' } as const, null as Reading | null, { shape: 'v1' })
const told = atom({ plugin: 'cockpit', key: 'context-meter.told' } as const, 'ok' as Severity, { shape: 'v1' })

// Reads the window and the compaction threshold from the engine, and stores
// them with the fill.
async function record($: Engine, tokens: number | undefined): Promise<void> {
  // Only the breakdown has the compaction threshold. The summary form makes no
  // API call, but it calculates all rows of the breakdown.
  const { context } = await $.session.usage({ breakdown: 'summary' })
  const compactAt = context.breakdown?.isAutoCompactEnabled === true ? context.breakdown.autoCompactThreshold : undefined
  await store($, toReading(tokens, context.window, compactAt))
}

// Changes only the fill. The window and the threshold stay as the last turn
// measured them, so a response does not calculate a breakdown. Thus a change
// of the threshold shows when the turn ends.
async function recordFill($: Engine, tokens: number): Promise<void> {
  const last = await read($, reading)
  // If there is no reading yet, read all values one time.
  if (last === null) return record($, tokens)
  await store($, { ...last, tokens })
}

// Stores the reading, and tells each rise in severity one time.
async function store($: Engine, now: Reading | null): Promise<void> {
  await update($, reading, () => now)
  if (now === null) return

  const step = nextTold(await read($, told), toMeter(now).severity)
  await update($, told, () => step.told)
  if (step.toast !== undefined) await notify($, step.told === 'high' ? 'error' : 'warn', step.toast)
}

export function install(on: On): void {
  // The engine measures only after a turn, and a turn can make many requests.
  // Thus each response of the main loop also changes the fill.
  on('turn.step', async function* ($, e, next) {
    const response = yield* next(e)
    if (e.agentId !== undefined || response.usage === null) return response
    try {
      await recordFill($, responseTokens(response.usage))
    } catch {
      // The meter keeps its last reading; the turn goes on.
    }
    return response
  })

  // The engine measures after each turn.
  on('session.measure', async ($, e, next) => {
    const result = await next(e)
    if (!e.changed.includes('context')) return result
    try {
      await record($, e.context.tokens)
    } catch {
      // The meter keeps its last reading; the measurement goes on.
    }
    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const rest = await next(e)
    if (e.props.hasSurvey) return rest
    try {
      const now = await read($, reading)
      if (now === null) return rest
      const ui = $.ui.resolve(e)
      return joinSegment(ui, view(ui, toMeter(now)), rest)
    } catch {
      return rest
    }
  })
}
