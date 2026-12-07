import type { ClientKeyEvent } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { applyWidget, makeIsWordChar, widgetOf, ZSH_DEFAULT_WORDCHARS, type IsWordChar, type PromptBox } from './core.ts'

const DEFAULT_MINUS_SLASH = '*?_-.[]~=&;!#$%^(){}<>'

type Press = { key: ClientKeyEvent; text: string; cursor: number }

/** The box after one key press, as the hook writes it. */
function edit(isWordChar: IsWordChar, { key, text, cursor }: Press): PromptBox {
  const widget = widgetOf(key)
  if (!widget) throw new Error(`no widget for ${JSON.stringify(key)}`)
  return applyWidget(widget, text, cursor, isWordChar)
}

function keyEdit(key: ClientKeyEvent, text: string, cursor = text.length): Press {
  return { key, text, cursor }
}

function ctrlW(text: string, cursor = text.length): Press {
  return keyEdit({ key: 'w', ctrl: true }, text, cursor)
}

function alt(key: string, text: string, cursor: number): Press {
  return keyEdit({ key, meta: true }, text, cursor)
}

test('ctrl+w stops at chars outside WORDCHARS', () => {
  const isWordChar = makeIsWordChar(DEFAULT_MINUS_SLASH)
  expect(edit(isWordChar, ctrlW('cd ~/src/foo-bar')).text).toBe('cd ~/src/')
  expect(edit(isWordChar, ctrlW('cd ~/src/')).text).toBe('cd ~/')
})

test('ctrl+w skips trailing separators first, like zsh', () => {
  const isWordChar = makeIsWordChar('')
  expect(edit(isWordChar, ctrlW('git commit  -m  '))).toEqual({
    text: 'git commit  -',
    cursor: 13,
  })
})

test('ctrl+w kills only before the cursor', () => {
  const isWordChar = makeIsWordChar('')
  expect(edit(isWordChar, ctrlW('foo.bar baz', 7))).toEqual({
    text: 'foo. baz',
    cursor: 4,
  })
})

test('unset WORDCHARS falls back to the zsh default', () => {
  const isWordChar = makeIsWordChar(ZSH_DEFAULT_WORDCHARS)
  expect(edit(isWordChar, ctrlW('ls a/b/c.txt')).text).toBe('ls ')
})

test('CJK counts as word characters', () => {
  const isWordChar = makeIsWordChar('')
  expect(edit(isWordChar, ctrlW('修改 键位-分词')).text).toBe('修改 键位-')
})

test('a run of Han is split into dictionary words', () => {
  const isWordChar = makeIsWordChar('')
  expect(edit(isWordChar, ctrlW('修改分词规则'))).toEqual({
    text: '修改分词',
    cursor: 4,
  })
  expect(edit(isWordChar, alt('b', '同步到远程仓库', 7)).cursor).toBe(5)
  expect(edit(isWordChar, alt('f', '同步到远程仓库', 0)).cursor).toBe(2)
  expect(edit(isWordChar, alt('d', '同步到远程仓库', 3))).toEqual({
    text: '同步到仓库',
    cursor: 3,
  })
})

test('a word is found with the context on both sides of the cursor', () => {
  const isWordChar = makeIsWordChar('')
  // Mid-word, backward goes to the word's start and forward to its end.
  expect(edit(isWordChar, alt('b', '同步到远程仓库', 4)).cursor).toBe(3)
  expect(edit(isWordChar, alt('f', '同步到远程仓库', 4)).cursor).toBe(5)
})

test('kana and Thai are split too', () => {
  const isWordChar = makeIsWordChar('')
  expect(edit(isWordChar, ctrlW('単語境界')).text).toBe('単語')
  expect(edit(isWordChar, ctrlW('สวัสดีครับ')).text).toBe('สวัสดี')
})

test('unspaced and spaced scripts break where they meet', () => {
  const isWordChar = makeIsWordChar('')
  expect(edit(isWordChar, ctrlW('API同步')).text).toBe('API')
  expect(edit(isWordChar, ctrlW('同步API')).text).toBe('同步')
  expect(edit(isWordChar, ctrlW('zle-words分词')).text).toBe('zle-words')
})

test('the dictionary never splits within WORDCHARS words', () => {
  const isWordChar = makeIsWordChar('-')
  // Unicode's word rules break `foo-bar` at the hyphen; WORDCHARS keeps it whole.
  expect(edit(isWordChar, ctrlW('分词 foo-bar')).text).toBe('分词 ')
  expect(edit(isWordChar, ctrlW('分词foo-bar')).text).toBe('分词')
})

test('astral characters are stepped over whole', () => {
  const isWordChar = makeIsWordChar('')
  expect(edit(isWordChar, ctrlW('a 𝒳𝒴'))).toEqual({ text: 'a ', cursor: 2 })
})

test('alt+backspace kills backward like ctrl+w', () => {
  const isWordChar = makeIsWordChar('')
  expect(edit(isWordChar, alt('backspace', 'foo-bar', 7))).toEqual({
    text: 'foo-',
    cursor: 4,
  })
})

test('alt+b and alt+f move by word, zsh-style', () => {
  const isWordChar = makeIsWordChar('')
  expect(edit(isWordChar, alt('b', 'foo-bar baz', 8))).toEqual({
    text: 'foo-bar baz',
    cursor: 4,
  })
  // forward-word lands on the start of the next word, not the end of this one.
  expect(edit(isWordChar, alt('f', 'foo-bar baz', 0))).toEqual({
    text: 'foo-bar baz',
    cursor: 4,
  })
})

test('alt+d kills forward to the end of the word', () => {
  const isWordChar = makeIsWordChar('')
  expect(edit(isWordChar, alt('d', 'foo  bar-baz', 3))).toEqual({
    text: 'foo-baz',
    cursor: 3,
  })
})

test('other keys are not word keys', () => {
  expect(widgetOf({ key: 'w', ctrl: true, meta: true })).toBeUndefined()
  expect(widgetOf({ key: 'w' })).toBeUndefined()
  expect(widgetOf({ key: 'b', meta: true, shift: true })).toBeUndefined()
})
