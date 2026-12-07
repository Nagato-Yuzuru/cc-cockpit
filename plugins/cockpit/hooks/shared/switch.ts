import type { Switch } from '../../types'

// Where toasts are switched on or off. The narrowest scope that is set wins.
// Global is the `toasts` option, because the engine reads plugin options from
// the user settings only. The project switch is in `$.store`, so that it stays
// across sessions.
export type Scope = 'session' | 'project' | 'global'
export type Switches = { session: Switch; project: Switch; global: boolean }

export function isToasting(switches: Switches): boolean {
  return switches.session ?? switches.project ?? switches.global
}
