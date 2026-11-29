import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'

import { joinSegment } from '../../shared/band.tsx'
import { EMOJI, TOAST_MS, readLog, readSwitches, writeSwitch } from '../../shared/notice.ts'
import { USAGE, clock, describe, newest, parse, summarize } from './core.ts'
import { segment } from './view.tsx'

const seenAt = atom({ plugin: 'cockpit', key: 'notices.seenAt' } as const, 0, { shape: 'v1' })

// The `/config` row of the `toasts` option. Its key starts with the name the
// plugin loaded under: `cockpit`, or `cockpit@<source>`.
const GLOBAL_ROW = /^cockpit(@[^.]*)?\.toasts$/

// Shows the newest notices again as bubbles, and marks the log read.
async function replay($: EngineInterface): Promise<void> {
  const list = await readLog($)
  for (const n of newest(list)) $.ui.toast(`${EMOJI[n.level]} ${n.text} ${clock(n.at)}`, { timeoutMs: TOAST_MS })
  const now = await $.clock.now()
  await update($, seenAt, () => now)
}

async function runNotify($: EngineInterface, args: string): Promise<string> {
  const command = parse(args)
  if (command.kind === 'usage') return USAGE
  if (command.kind === 'set') {
    if (command.scope !== 'global') {
      await writeSwitch($, command.scope, command.value)
    } else {
      const row = (await $.config.list()).find(r => GLOBAL_ROW.test(r.key))
      if (row === undefined) return 'The toasts option has no /config row.'
      // Set through the engine, the change reloads the module with the new option.
      const { deny } = await $.config.set({ key: row.key, value: command.value ?? true })
      if (deny !== undefined) return deny
      return describe({ ...(await readSwitches($)), global: command.value ?? true })
    }
  }
  return describe(await readSwitches($))
}

export function install(on: On): void {
  on('session.start', async ($, e, next) => {
    await $.command
      .register({
        name: 'notify',
        description: 'Show or set whether notices show as toasts',
        argumentHint: '[on|off|reset] [session|project|global]',
      })
      .catch(() => undefined)
    return next(e)
  })

  on('command.run', { command: 'notify' }, async ($, e) => ({
    text: await runNotify($, e.args).catch(() => 'The switch could not be read or written.'),
  }))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const rest = await next(e)
    if (e.props.hasSurvey) return rest
    try {
      const list = await readLog($)
      if (list.length === 0) return rest
      const ui = $.ui.resolve(e)
      return joinSegment(
        ui,
        segment(ui, summarize(list, await read($, seenAt)), () => void replay($).catch(() => undefined)),
        rest,
      )
    } catch {
      return rest
    }
  })
}
