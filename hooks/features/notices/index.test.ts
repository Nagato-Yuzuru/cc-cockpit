import { expect, mock, test } from 'claude-code/testing'

// Notices and outside writes are off by default.
const ON = { options: { notices: true, outsideWrites: true } }

const BAND = {
  plugin: 'cockpit',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 120,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

test('the bell ignores an earlier log, counts unread notices, and a press replays them as read', ON, async ($, on) => {
  // An earlier version stored the log as plain strings, without a shape tag.
  let isSeeded = true
  on('state.get', { key: 'notices.log' }, (_, e, next) => {
    if (!isSeeded) return next(e)
    isSeeded = false
    return { value: { value: ['old'], version: 1 } }
  })
  const clock = mock.clock(on, { now: 1000 })
  mock.env(on, { HOME: '/Users/me' })
  on('session.root', () => ({ value: '/Users/me/proj' }))
  on('session.cwd', () => ({ value: '/Users/me/proj' }))
  const toasts: string[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('tool.check', () => ({ decision: 'deny' }))
  on('tool.run', () => ({ result: 'ok' }))

  const bell = async () => {
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    const text = (await ui.find({ type: 'Text', text: /🔔/ }))?.text
    await ui.unmount()
    return text
  }
  expect(await bell()).toBe(undefined)

  // Two notices from outside-writes, through the shared notify.
  await $.tool.check({ tool: 'Edit', input: { file_path: '/Users/me/.zshrc' }, tool_use_id: 'w1' })
  await clock.advance(60_000)
  await $.tool.run({ tool: 'Write', file_path: '/Users/me/x.ts', content: '', tool_use_id: 'w2' })
  expect(await bell()).toBe('🔔 2')

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  toasts.length = 0
  await ui.press({ key: 'notices.open' })
  await ui.unmount()
  // Newest first; the time is local, so only its shape is checked.
  expect(toasts.map(t => t.replace(/\d\d:\d\d$/, 'hh:mm'))).toEqual(['🔴 Write wrote ~/x.ts hh:mm', '🔵 Edit blocked: ~/.zshrc hh:mm'])
  expect(await bell()).toBe('🔔')
})

test(
  'with the toasts option off, a notice shows no toast but the bell counts it',
  { options: { notices: true, outsideWrites: true, toasts: false } },
  async ($, on) => {
    mock.clock(on, { now: 1000 })
    mock.env(on, { HOME: '/Users/me' })
    on('session.root', () => ({ value: '/Users/me/proj' }))
    on('session.cwd', () => ({ value: '/Users/me/proj' }))
    const toasts: string[] = []
    on('ui.toast', (_, e) => {
      toasts.push(e.text)
      return { value: undefined }
    })
    on('tool.check', () => ({ decision: 'deny' }))

    await $.tool.check({ tool: 'Edit', input: { file_path: '/Users/me/.zshrc' }, tool_use_id: 'w1' })
    expect(toasts).toEqual([])

    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    expect((await ui.find({ type: 'Text', text: /🔔/ }))?.text).toBe('🔔 1')
    // A press still shows the log: the person asked for it.
    await ui.press({ key: 'notices.open' })
    await ui.unmount()
    expect(toasts.length).toBe(1)
  },
)

test('/notify turns toasts off for the session over a project switch, and reset gives the project its say', ON, async ($, on) => {
  // An earlier version could have stored another shape under the project key.
  const store = new Map<string, unknown>([['notices.toasts:/Users/me/proj', 'yes']])
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => (store.set(e.key, e.value), { value: undefined }))
  on('store.delete', (_, e) => (store.delete(e.key), { value: undefined }))
  mock.clock(on, { now: 1000 })
  mock.env(on, { HOME: '/Users/me' })
  on('session.root', () => ({ value: '/Users/me/proj' }))
  on('session.cwd', () => ({ value: '/Users/me/proj' }))
  const toasts: string[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('tool.check', () => ({ decision: 'deny' }))
  const notifyOnce = async (id: string) => {
    toasts.length = 0
    await $.tool.check({ tool: 'Edit', input: { file_path: '/Users/me/.zshrc' }, tool_use_id: id })
    return toasts.length
  }
  const run = async (args: string) =>
    (
      await $.command.run({
        command: 'notify',
        args,
        origin: { kind: 'composer' },
        presentation: { isFullscreen: false, columns: 80 },
      })
    ).text

  expect(await run('')).toBe('Toasts are on. session: unset, project: unset, global: on')
  expect(await notifyOnce('w1')).toBe(1)

  expect(await run('off project')).toBe('Toasts are off. session: unset, project: off, global: on')
  expect(await notifyOnce('w2')).toBe(0)

  expect(await run('on')).toBe('Toasts are on. session: on, project: off, global: on')
  expect(await notifyOnce('w3')).toBe(1)

  expect(await run('reset')).toBe('Toasts are off. session: unset, project: off, global: on')
  expect(await run('mute')).toBe('Usage: /notify [on|off|reset] [session|project|global]')
})

test('/notify off global sets the toasts option through the /config row', ON, async ($, on) => {
  on('session.root', () => ({ value: '/Users/me/proj' }))
  on('store.get', () => ({ value: undefined }))
  const row = {
    key: 'cockpit@inline.toasts',
    label: 'Show notices as toasts',
    kind: 'boolean',
    value: true,
    provider: { plugin: 'cockpit', tier: 'user' },
    isLocked: false,
  } as const
  on('config.list', () => ({ value: [row] }))
  const sets: unknown[] = []
  on('config.set', (_, e) => (sets.push([e.key, e.value]), { value: e.value }))

  const { text } = await $.command.run({
    command: 'notify',
    args: 'off global',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  expect(sets).toEqual([['cockpit@inline.toasts', false]])
  expect(text).toBe('Toasts are off. session: unset, project: unset, global: off')
})
