import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Notice, NoticeLevel, Switch } from '../../types'
import { isToasting } from './switch.ts'
import type { Switches } from './switch.ts'

export type { Notice, NoticeLevel, Switch }

// The log keeps the newest notices; older ones go.
export const LOG_MAX = 50

// A click takes a toast off, and the pointer over it holds it. Without a click
// it stays as long as the engine allows: the engine refuses more than 60000 ms.
export const TOAST_MS = 60_000

// The engine lists the state a module touches by reading each read and write
// next to its atom, so the atom stays in this file: features use the functions.
const log = atom({ plugin: 'cockpit', key: 'notices.log' } as const, [] as Notice[], { shape: 'v1' })
const sessionSwitch = atom({ plugin: 'cockpit', key: 'notices.toasts' } as const, null as Switch, { shape: 'v1' })

// A toast takes no color, and an emoji keeps its own.
export const EMOJI: Record<NoticeLevel, string> = { info: '🔵', warn: '🟡', error: '🔴' }

// The `notices` and `toasts` options; `toasts` is the global switch. A change
// to an option reloads the module and runs `register` again, so these
// variables cannot be older than the options.
let isOn = false
let globalSwitch = true

export function configureNotices(options: { isOn: boolean; globalSwitch: boolean }): void {
  isOn = options.isOn
  globalSwitch = options.globalSwitch
}

const projectKey = (root: string) => `notices.toasts:${root}`

export async function readSwitches($: EngineInterface): Promise<Switches> {
  const project = await $.store.get(projectKey(await $.session.root()))
  return {
    session: await read($, sessionSwitch),
    // An earlier version can have stored another shape here.
    project: typeof project === 'boolean' ? project : null,
    global: globalSwitch,
  }
}

// Sets the session or project switch; null clears it.
export async function writeSwitch($: EngineInterface, scope: 'session' | 'project', value: Switch): Promise<void> {
  if (scope === 'session') {
    await update($, sessionSwitch, () => value)
    return
  }
  const key = projectKey(await $.session.root())
  if (value === null) await $.store.delete(key)
  else await $.store.set(key, value)
}

// Tells the person something, as a logger does: a level and a line. The notice
// shows as a toast, unless the switches turn toasts off, and goes into the log
// the notices segment reads. The toast goes first: a notice that cannot be
// logged is still shown.
//
// One function, the level a value: the engine loads a call that passes `$` to
// a plain function, and refuses one through a member (`notify.warn($)`).
//
// With the `notices` option off, it tells nothing and logs nothing.
export async function notify($: EngineInterface, level: NoticeLevel, text: string): Promise<void> {
  if (!isOn) return
  const switches = await readSwitches($).catch(() => ({ session: null, project: null, global: globalSwitch }))
  if (isToasting(switches)) $.ui.toast(`${EMOJI[level]} ${text}`, { timeoutMs: TOAST_MS })
  try {
    const at = await $.clock.now()
    await update($, log, list => [...list, { level, text, at }].slice(-LOG_MAX))
  } catch {
    // Shown, not logged.
  }
}

// The log, oldest first.
export async function readLog($: EngineInterface): Promise<Notice[]> {
  return read($, log)
}
