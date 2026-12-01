// The one line that stands in for a tool result in the ctrl+o transcript.

function countLines(text: string): number {
  const trimmed = text.replace(/\n+$/, '')
  return trimmed === '' ? 0 : trimmed.split('\n').length
}

function lines(n: number): string {
  return n === 1 ? '1 line' : `${n} lines`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

// The output can come from an earlier version of a tool or from a plugin's
// tool, so its shape is checked, not assumed. Only text and shell output get
// a line: for any other shape, such as Read's, the engine already draws a
// short summary, so the result is null and the engine's row stays.
export function summarize(output: unknown): string | null {
  if (typeof output === 'string') return countLines(output) === 0 ? 'no output' : lines(countLines(output))
  if (isRecord(output) && typeof output.stdout === 'string') {
    const out = countLines(output.stdout)
    const err = typeof output.stderr === 'string' ? countLines(output.stderr) : 0
    if (out === 0 && err === 0) return 'no output'
    return err === 0 ? lines(out) : `${lines(out)}, stderr ${lines(err)}`
  }
  return null
}

// Keeps the newest ids only: a long session must not grow the stored list
// without bound.
const MAX_EXPANDED = 200

// Opens a closed result, or closes an open one.
export function toggle(expanded: readonly string[], id: string): string[] {
  if (expanded.includes(id)) return expanded.filter(one => one !== id)
  return [...expanded, id].slice(-MAX_EXPANDED)
}
