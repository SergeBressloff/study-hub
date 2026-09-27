import { createHash } from 'node:crypto'
import type { Highlight } from '@shared/types'
import type { ReadingAccess } from './prompts'

// What the agent knows beyond the chat itself: the page the student is on, their highlights and
// their note on the reading.
//
// - Claude gets it as a snapshot with each question, saved with the question and replayed
//   unchanged, so its cache stays valid. A snapshot holds only the parts that changed since the
//   last one.
// - A local model gets it fresh each time, after as much of the reading's text as fits its
//   context. The prompt runs from what rarely changes to what often does, so Ollama can reuse
//   its work on the start of it.

export interface StudyContext {
  /** The page the Reading pane is on. */
  page: number
  highlights: Pick<Highlight, 'page' | 'kind' | 'text' | 'comment' | 'color'>[]
  note: { relPath: string; content: string } | null
}

/** Fingerprints of the study context last sent in a chat. Saved with each question. */
export interface ContextState {
  page: number
  highlights: string
  note: string
}

/** Rough tokens in some text: 3.5 characters a token, on the high side so the context isn't overrun. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 3.5)

/** Characters in about `tokens` tokens: the inverse of `estimateTokens`. */
const charsFor = (tokens: number): number => Math.floor(tokens * 3.5)

// ---- The parts of the study context ----

export const pageSection = (page: number): string =>
  `The student is on page ${page} in the Reading pane.`

/**
 * The student's highlights, in page order. Beyond `maxChars`, the rest are left out and
 * counted.
 */
export function highlightsSection(
  highlights: StudyContext['highlights'],
  maxChars = Infinity
): string {
  if (highlights.length === 0) return 'The student has no highlights in this reading yet.'
  const head = 'The student’s highlights, in page order (the colours are their own system):'
  const lines: string[] = []
  let used = head.length
  for (const [i, h] of highlights.entries()) {
    const what =
      h.kind === 'area'
        ? 'an area of the page (such as a figure or table)'
        : `"${h.text.replace(/\s+/g, ' ').trim()}"`
    const comment = h.comment.trim()
      ? `\n  Their comment: ${h.comment.trim().replace(/\n+/g, '\n  ')}`
      : ''
    const line = `- p. ${h.page}, ${h.color}: ${what}${comment}`
    if (used + line.length > maxChars) {
      lines.push(`- …and ${highlights.length - i} more, left out to fit.`)
      break
    }
    lines.push(line)
    used += line.length + 1
  }
  return `${head}\n${lines.join('\n')}`
}

/** The note's text, or '' if it's only the "# Title" line a new reading note starts with. */
export function noteBody(content: string): string {
  const text = content.trim()
  return /^#[^\n]*$/.test(text) ? '' : text
}

/** The student's note on the reading, cut at `maxChars` if it's longer. */
export function noteSection(note: StudyContext['note'], maxChars = Infinity): string {
  const body = note ? noteBody(note.content) : ''
  if (!note || !body) return 'The student hasn’t written a note on this reading yet.'
  const text =
    body.length > maxChars ? `${body.slice(0, maxChars)}\n…(the rest is left out to fit)` : body
  return `The student’s note on this reading ("${note.relPath}"):\n<note>\n${text}\n</note>`
}

const wrap = (parts: string[]): string => `<study_context>\n${parts.join('\n\n')}\n</study_context>`

const fingerprint = (text: string): string =>
  createHash('sha256').update(text).digest('hex').slice(0, 16)

// ---- Claude: a snapshot with each question ----

/**
 * The study context to send with a question: all of it on a chat's first question, then only
 * the parts that changed since `previous`. `text` is null when nothing changed.
 */
export function contextSnapshot(
  ctx: StudyContext,
  previous: ContextState | null
): { text: string | null; state: ContextState } {
  const highlights = highlightsSection(ctx.highlights)
  const note = noteSection(ctx.note)
  const state = { page: ctx.page, highlights: fingerprint(highlights), note: fingerprint(note) }
  const parts = [
    previous?.page === state.page ? null : pageSection(ctx.page),
    previous?.highlights === state.highlights ? null : highlights,
    previous?.note === state.note ? null : note
  ].filter((p): p is string => p !== null)
  return { text: parts.length ? wrap(parts) : null, state }
}

/** The state saved with the chat's latest question that has one, or null. */
export function lastContextState(messages: { contextState: string | null }[]): ContextState | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const saved = messages[i].contextState
    if (!saved) continue
    try {
      return JSON.parse(saved) as ContextState
    } catch {
      return null
    }
  }
  return null
}

// ---- Local models: a budget ----

/** How a local model's context is shared out, in tokens. The chat gets what's left. */
export const LOCAL_BUDGET = {
  /** Kept free for the answer, thinking included. */
  answer: 6_144,
  pages: 12_000,
  note: 4_000,
  highlights: 3_000
}

/** A run of pages, numbered from 1, inclusive. */
export interface PageWindow {
  from: number
  to: number
}

const pageText = (page: number, text: string): string =>
  `[Page ${page}]\n${text.trim() || '(no text on this page)'}`

/**
 * The pages to give a local model: the whole reading if it fits in `budget` tokens, otherwise
 * the pages around `current`, adding one after and then one before in turn. `previous` is kept
 * while `current` is still inside it, so the start of the prompt stays the same. Null when the
 * reading has no text at all (e.g. a scan).
 */
export function pickPages(
  pages: string[],
  current: number,
  budget: number,
  previous: PageWindow | null = null
): PageWindow | null {
  if (!pages.some((p) => p.trim())) return null
  const cost = (page: number): number => estimateTokens(pageText(page, pages[page - 1])) + 1
  const total = (w: PageWindow): number => {
    let sum = 0
    for (let p = w.from; p <= w.to; p++) sum += cost(p)
    return sum
  }
  const all = { from: 1, to: pages.length }
  if (total(all) <= budget) return all

  const page = Math.min(Math.max(1, Math.round(current)), pages.length)
  if (
    previous &&
    previous.from >= 1 &&
    previous.to <= pages.length &&
    previous.from <= page &&
    page <= previous.to &&
    total(previous) <= budget
  ) {
    return previous
  }

  let from = page
  let to = page
  let used = cost(page)
  for (let grew = true; grew;) {
    grew = false
    if (to < pages.length && used + cost(to + 1) <= budget) {
      used += cost(++to)
      grew = true
    }
    if (from > 1 && used + cost(from - 1) <= budget) {
      used += cost(--from)
      grew = true
    }
  }
  return { from, to }
}

/** What a local model gets of the reading: some or all of its text, or nothing it can read. */
export function localAccess(
  pages: string[] | null,
  page: number,
  previous: PageWindow | null
): { access: ReadingAccess; window: PageWindow | null } {
  const window = pages && pickPages(pages, page, LOCAL_BUDGET.pages, previous)
  if (!pages || !window)
    return { access: { kind: 'unreadable', scanned: pages !== null }, window: null }
  return { access: { kind: 'text', ...window, pageCount: pages.length }, window }
}

/**
 * The reading's text for a local model, each page marked "[Page 12]", inside <reading> tags.
 * It's cut at `budget` tokens, in case a single page is bigger than that.
 */
export function readingBlock(pages: string[], w: PageWindow, budget: number): string {
  const body: string[] = []
  for (let p = w.from; p <= w.to; p++) body.push(pageText(p, pages[p - 1]))
  return `<reading>\n${body.join('\n\n').slice(0, charsFor(budget))}\n</reading>`
}

/** Highlights and note for a local model's system prompt, each within its share of the budget. */
export function localStudyContext(ctx: StudyContext): string {
  return wrap([
    highlightsSection(ctx.highlights, charsFor(LOCAL_BUDGET.highlights)),
    noteSection(ctx.note, charsFor(LOCAL_BUDGET.note))
  ])
}

/** The current page, sent with the latest question to a local model. */
export const localPageContext = (page: number): string => wrap([pageSection(page)])

/**
 * The most recent turns that fit in `budget` tokens, starting with a question. The latest turn
 * is always kept, whatever its size.
 */
export function recentTurns<
  T extends { role: 'user' | 'assistant'; text: string; context: string | null }
>(turns: T[], budget: number): T[] {
  let used = 0
  let start = turns.length
  while (start > 0) {
    const t = turns[start - 1]
    const cost = estimateTokens(t.text) + (t.context ? estimateTokens(t.context) : 0)
    if (start < turns.length && used + cost > budget) break
    used += cost
    start--
  }
  while (start < turns.length - 1 && turns[start].role !== 'user') start++
  return turns.slice(start)
}
