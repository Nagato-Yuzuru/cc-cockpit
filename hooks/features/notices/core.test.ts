import { expect, test } from 'claude-code/testing'

import type { Notice } from '../../../types'
import { isToasting } from '../../shared/switch.ts'
import { BUBBLES, describe, newest, parse, summarize } from './core.ts'

const at = (n: number, level: Notice['level'] = 'info'): Notice => ({ level, text: `n${n}`, at: n })

test('unread counts the notices after the last look, colored by the worst of them', () => {
  const log = [at(1, 'error'), at(2, 'info'), at(3, 'warn')]
  expect(summarize(log, 0)).toEqual({ unread: 3, worst: 'error' })
  expect(summarize(log, 1)).toEqual({ unread: 2, worst: 'warn' })
  expect(summarize(log, 3)).toEqual({ unread: 0, worst: null })
})

test('the bubbles show the newest notices first', () => {
  const log = Array.from({ length: BUBBLES + 2 }, (_, i) => at(i))
  const shown = newest(log)
  expect(shown.length).toBe(BUBBLES)
  expect(shown[0]?.text).toBe(`n${BUBBLES + 1}`)
})

test('/notify words parse to a switch, the session when no scope is given', () => {
  expect(parse('')).toEqual({ kind: 'show' })
  expect(parse(' off ')).toEqual({ kind: 'set', scope: 'session', value: false })
  expect(parse('ON project')).toEqual({ kind: 'set', scope: 'project', value: true })
  expect(parse('reset global')).toEqual({ kind: 'set', scope: 'global', value: null })
  expect(parse('mute')).toEqual({ kind: 'usage' })
  expect(parse('off forever')).toEqual({ kind: 'usage' })
  expect(parse('off session now')).toEqual({ kind: 'usage' })
})

test('the narrowest switch that is set decides', () => {
  expect(isToasting({ session: null, project: null, global: false })).toBe(false)
  expect(isToasting({ session: null, project: true, global: false })).toBe(true)
  expect(isToasting({ session: false, project: true, global: true })).toBe(false)
  expect(describe({ session: null, project: false, global: true })).toBe('Toasts are off. session: unset, project: off, global: on')
})
