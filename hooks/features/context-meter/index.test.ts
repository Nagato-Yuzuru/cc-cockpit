import type { SessionUsage } from 'claude-code'
import { expect, test } from 'claude-code/testing'

// Notices are off by default.
const ON = { options: { notices: true } }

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

// The meter reads only the compaction fields of the breakdown.
const usageWith = (tokens: number) => ({
  value: {
    startedAt: 0,
    rateLimits: [],
    context: { tokens, window: 200_000, breakdown: { isAutoCompactEnabled: true, autoCompactThreshold: 160_000 } },
  } as unknown as SessionUsage,
})

test('the meter ignores an earlier reading, then shows the measured fill and tells each rise once', ON, async ($, on) => {
  // An earlier version stored the fill as a bare number, without a shape tag.
  let isSeeded = true
  on('state.get', { key: 'context-meter.reading' }, (_, e, next) => (isSeeded ? { value: { value: 42, version: 1 } } : next(e)))
  let tokens = 50_000
  on('session.usage', () => usageWith(tokens))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  const toasts: string[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  const measure = () => $.session.measure({ context: { tokens, window: 200_000 }, rateLimits: [], changed: ['context'] })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: /ctx/ })).toBeUndefined()
    await ui.unmount()
  }

  isSeeded = false
  await measure()
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /^ctx/ }))?.text).toBe('ctx ███░░░░░│░ 50k of 200k · compacts at 160k')
    await ui.unmount()
  }
  expect(toasts).toEqual([])

  tokens = 130_000
  await measure()
  tokens = 135_000
  await measure()
  expect(toasts).toHaveLength(1)
})

test('with auto-compact off, the meter measures against the window', ON, async ($, on) => {
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      rateLimits: [],
      context: { tokens: 150_000, window: 200_000, breakdown: { isAutoCompactEnabled: false, autoCompactThreshold: 160_000 } },
    } as unknown as SessionUsage,
  }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  const toasts: string[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })

  await $.session.measure({ context: { tokens: 150_000, window: 200_000 }, rateLimits: [], changed: ['context'] })

  // At 160k compaction this fill would be 94% of the limit, with a mark on the bar.
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /^ctx/ }))?.text).toBe('ctx ████████░░ 150k of 200k · auto-compact off')
    await ui.unmount()
  }
  expect(toasts).toEqual(['🟡 Context is 75% of the way to its limit'])
})

test('each response of the main loop moves the fill within a turn, and a subagent response does not', ON, async ($, on) => {
  let breakdowns = 0
  on('session.usage', () => (breakdowns++, usageWith(0)))
  // The engine below answers each request with this fill.
  let cacheRead = 80_000
  // A turn.step hook must be a generator. This stub gives the whole response and no chunks.
  // oxlint-disable-next-line require-yield
  on('turn.step', async function* (_, e) {
    return {
      turnId: e.turnId,
      index: e.index,
      answer: '',
      toolUses: [],
      stopReason: 'tool_use',
      usage: { input_tokens: 1_000, cache_creation_input_tokens: 0, cache_read_input_tokens: cacheRead, output_tokens: 10, model: 'm' },
    }
  })
  const step = async (index: number, agentId?: string) => {
    const stream = $.turn.step({ turnId: 't', index, model: 'm', messageCount: 1, ...(agentId === undefined ? {} : { agentId }) })
    let chunk = await stream.next()
    while (chunk.done !== true) chunk = await stream.next()
    return chunk.value
  }
  const text = async () => {
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    const found = (await ui.find({ type: 'Text', text: /^ctx/ }))?.text
    await ui.unmount()
    return found
  }

  // The hook passes the response on.
  expect((await step(0)).index).toBe(0)
  expect(await text()).toBe('ctx ████░░░░│░ 81k of 200k · compacts at 160k')
  // Only the first response asks for a breakdown, because there is no reading yet.
  expect(breakdowns).toBe(1)

  cacheRead = 120_000
  await step(1)
  expect(await text()).toBe('ctx ██████░░│░ 121k of 200k · compacts at 160k')
  expect(breakdowns).toBe(1)

  cacheRead = 10_000
  await step(0, 'agent-1')
  expect(await text()).toBe('ctx ██████░░│░ 121k of 200k · compacts at 160k')
})
