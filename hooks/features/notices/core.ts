import type { Notice, NoticeLevel, Switch } from '../../../types'
import { isToasting } from '../../shared/switch.ts'
import type { Scope, Switches } from '../../shared/switch.ts'

// Bubbles a press shows; older notices stay in the log.
export const BUBBLES = 5

export type Summary = { unread: number; worst: NoticeLevel | null }

const RANK: Record<NoticeLevel, number> = { info: 0, warn: 1, error: 2 }

// Unread: told after the person last opened the log. `worst` is the highest
// level among them.
export function summarize(log: readonly Notice[], seenAt: number): Summary {
  let unread = 0
  let worst: NoticeLevel | null = null
  for (const n of log) {
    if (n.at <= seenAt) continue
    unread += 1
    if (worst === null || RANK[n.level] > RANK[worst]) worst = n.level
  }
  return { unread, worst }
}

// The newest notices first: the toast stack draws the first one on top.
export function newest(log: readonly Notice[]): Notice[] {
  return log.slice(-BUBBLES).toReversed()
}

export function clock(at: number): string {
  const d = new Date(at)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// `/notify` with no words shows the switches. `/notify on|off|reset [scope]`
// sets one; the scope is the session when left out. Reset clears a session or
// project switch, and sets the global one back to its default, on.
export type Command = { kind: 'show' } | { kind: 'set'; scope: Scope; value: Switch } | { kind: 'usage' }

const VALUE: Partial<Record<string, Switch>> = { on: true, off: false, reset: null }
const SCOPES: readonly Scope[] = ['session', 'project', 'global']
const isScope = (w: string): w is Scope => (SCOPES as readonly string[]).includes(w)

export function parse(args: string): Command {
  const [word, scope = 'session', ...rest] = args
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(w => w !== '')
  if (word === undefined) return { kind: 'show' }
  const value = VALUE[word]
  if (value === undefined || !isScope(scope) || rest.length > 0) return { kind: 'usage' }
  return { kind: 'set', scope, value }
}

export const USAGE = 'Usage: /notify [on|off|reset] [session|project|global]'

const word = (value: Switch) => (value === null ? 'unset' : value ? 'on' : 'off')

export function describe(switches: Switches): string {
  const state = isToasting(switches) ? 'on' : 'off'
  return `Toasts are ${state}. session: ${word(switches.session)}, project: ${word(switches.project)}, global: ${word(switches.global)}`
}
