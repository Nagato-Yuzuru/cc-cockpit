import type { Register } from 'claude-code'

import { install as agentRow } from './features/agent-row/index.ts'
import { install as cacheHit } from './features/cache-hit/index.ts'
import { install as compactTranscript } from './features/compact-transcript/index.tsx'
import { install as contextMeter } from './features/context-meter/index.ts'
import { install as notices } from './features/notices/index.ts'
import { install as o11yLink } from './features/o11y-link/index.ts'
import { install as outsideWrites } from './features/outside-writes/index.ts'
import { configureNotices } from './shared/notice.ts'

// Each feature installs when its boolean `userConfig` field in plugin.json is
// on. The engine fills in the defaults. The engine reads each call from this
// source, so the calls are written out, not made in a loop. The band draws the
// segments left to right in this order.
export const register: Register = (on, options) => {
  configureNotices({ isOn: options.notices === true, globalSwitch: options.toasts !== false })
  if (options.contextMeter === true) contextMeter(on)
  if (options.cacheHit === true) cacheHit(on)
  if (options.o11yLink === true) o11yLink(on)
  if (options.agentRow === true) agentRow(on)
  if (options.outsideWrites === true) outsideWrites(on)
  if (options.notices === true) notices(on)
  if (options.compactTranscript === true) compactTranscript(on)
}
