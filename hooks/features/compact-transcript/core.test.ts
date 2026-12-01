import { expect, test } from 'claude-code/testing'

import { summarize, toggle } from './core.ts'

test('a shell result counts its output lines', () => {
  expect(summarize({ stdout: 'a\nb\nc\n', stderr: '' })).toBe('3 lines')
  expect(summarize({ stdout: 'a', stderr: 'x\ny' })).toBe('1 line, stderr 2 lines')
  expect(summarize({ stdout: '', stderr: '' })).toBe('no output')
})

test('a text result counts its lines', () => {
  expect(summarize('one\ntwo')).toBe('2 lines')
  expect(summarize('\n')).toBe('no output')
})

test('any other shape has no line, so the engine draws its own', () => {
  expect(summarize({ file: { content: 'x' } })).toBe(null)
  expect(summarize(undefined)).toBe(null)
})

test('a toggle opens a closed result and closes an open one', () => {
  expect(toggle([], 'a')).toEqual(['a'])
  expect(toggle(['a', 'b'], 'a')).toEqual(['b'])
})

test('the open list keeps the newest 200 ids', () => {
  const full = Array.from({ length: 200 }, (_, i) => String(i))
  const next = toggle(full, 'new')
  expect(next).toHaveLength(200)
  expect(next[0]).toBe('1')
  expect(next.at(-1)).toBe('new')
})
