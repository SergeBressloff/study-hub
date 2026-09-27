import type { Provider } from './models'

// Agent chats, shared by the main process and the renderer. Each reading has its own chats,
// saved in SQLite.

export interface ChatSummary {
  id: string
  readingId: string
  /** The start of the first question. */
  title: string
  updatedAt: string
}

/** Tokens used by one answer. Claude reports cache reads and writes separately from input. */
export interface Usage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

/** `stopped`: the user pressed Stop, and the text so far is kept. */
export type MessageStatus = 'done' | 'stopped' | 'error'

export interface ChatMessage {
  id: string
  chatId: string
  role: 'user' | 'assistant'
  text: string
  /** Which model answered (assistant messages only). */
  provider: Provider | null
  model: string | null
  usage: Usage | null
  status: MessageStatus
  error: string | null
  createdAt: string
}

export interface SendInput {
  /**
   * Chosen by the UI (a UUID), so it can listen for the answer's events before sending.
   * The answer is saved with this id.
   */
  runId: string
  readingId: string
  /** Null starts a new chat. */
  chatId: string | null
  text: string
  provider: Provider
  /** The page the Reading pane is on, so the agent knows where the student is. */
  page: number
}

/**
 * The question is saved and the answer streams in as `agent:delta` events, ending with
 * `agent:done`. `runId` is the id the answer will have.
 */
export type SendResult =
  | { ok: true; chat: ChatSummary; userMessage: ChatMessage; runId: string; model: string }
  | { ok: false; error: string }

/** A chat's title: the first line of its first question, cut to about 60 characters. */
export function chatTitle(question: string): string {
  const line = question.trim().split('\n')[0].replace(/\s+/g, ' ')
  if (line.length <= 60) return line || 'New chat'
  const cut = line.slice(0, 60)
  const space = cut.lastIndexOf(' ')
  return `${space > 30 ? cut.slice(0, space) : cut}…`
}

/** Dollars per million tokens (input, output) on the Anthropic API. */
const PRICES: [prefix: string, input: number, output: number][] = [
  ['claude-fable-5', 10, 50],
  ['claude-opus-5-5', 4, 20],
  ['claude-opus-5', 5, 25],
  ['claude-opus-4', 5, 25],
  ['claude-sonnet-5', 2, 10],
  ['claude-sonnet-4', 3, 15],
  ['claude-haiku-4', 1, 5]
]

/**
 * The approximate cost of an answer in dollars, or null for a model without a known price
 * (local models are free). Cache writes cost 1.25× input and cache reads 0.1×.
 */
export function estimateCost(model: string, usage: Usage): number | null {
  // The longest matching prefix wins, so "claude-opus-5-5" isn't priced as "claude-opus-5".
  const match = PRICES.filter(([prefix]) => model.startsWith(prefix)).sort(
    (a, b) => b[0].length - a[0].length
  )[0]
  if (!match) return null
  const [, input, output] = match
  return (
    (usage.inputTokens * input +
      usage.cacheWriteTokens * input * 1.25 +
      usage.cacheReadTokens * input * 0.1 +
      usage.outputTokens * output) /
    1e6
  )
}

/** "850", "12.4k". */
export const formatTokens = (n: number): string =>
  n < 1000 ? String(n) : `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`

/** "<$0.001", "$0.006", "$0.25". */
export function formatCost(dollars: number): string {
  if (dollars < 0.001) return '<$0.001'
  return `$${dollars.toFixed(dollars < 0.1 ? 3 : 2)}`
}

/** The small line under an answer, e.g. "12.4k in · 350 out · ≈ $0.030". */
export function usageLine(model: string, provider: Provider, usage: Usage | null): string {
  if (!usage) return ''
  const input = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens
  const parts = [`${formatTokens(input)} in`, `${formatTokens(usage.outputTokens)} out`]
  const cost = provider === 'claude' ? estimateCost(model, usage) : null
  if (cost !== null) parts.push(`≈ ${formatCost(cost)}`)
  if (usage.cacheReadTokens > 0) parts.push(`${formatTokens(usage.cacheReadTokens)} cached`)
  return parts.join(' · ')
}

/** What the agent would get with the next question, shown above the question box. */
export interface ContextSummary {
  /** How the model gets the reading: the PDF, some or all of its text, or nothing it can read. */
  reading:
    | { kind: 'pdf' }
    | { kind: 'text'; from: number; to: number; pageCount: number }
    | { kind: 'none'; scanned: boolean }
  highlights: number
  /** The reading's note has more than its title. */
  note: boolean
  page: number
}

/** Asks what the agent would get with the next question. */
export interface ContextQuery {
  readingId: string
  chatId: string | null
  provider: Provider
  /** The routed model, which decides how big a PDF can go whole. '' if none is set up. */
  model: string
  page: number
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`

function readingPart(reading: ContextSummary['reading'], long: boolean): string {
  switch (reading.kind) {
    case 'pdf':
      return long ? 'the reading’s PDF' : 'PDF'
    case 'text': {
      const all = reading.from === 1 && reading.to === reading.pageCount
      if (all)
        return long
          ? `the text of all ${reading.pageCount} pages`
          : `text, ${reading.pageCount} pp.`
      const range = `pp. ${reading.from}–${reading.to} of ${reading.pageCount}`
      return long ? `the text of ${range} (the reading is too long to fit)` : range
    }
    case 'none':
      if (!long) return reading.scanned ? 'no text (scan)' : 'no text'
      return reading.scanned
        ? 'no text from the reading (it has no text layer, probably a scan)'
        : 'no text from the reading (it couldn’t be read)'
  }
}

/** The line above the question box, e.g. "PDF · 7 highlights · note · p. 12". */
export function contextLine(s: ContextSummary): string {
  return [
    readingPart(s.reading, false),
    s.highlights ? plural(s.highlights, 'highlight') : 'no highlights',
    s.note ? 'note' : 'no note',
    `p. ${s.page}`
  ].join(' · ')
}

/** The same in a sentence, for its tooltip. */
export function contextSentence(s: ContextSummary): string {
  const highlights = s.highlights
    ? `your ${plural(s.highlights, 'highlight')} with their comments`
    : 'no highlights yet'
  const note = s.note ? 'your note on this reading' : 'no note yet'
  return `With your next question, the agent gets ${readingPart(s.reading, true)}, ${highlights}, ${note}, and that you’re on page ${s.page}.`
}
