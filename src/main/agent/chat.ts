import type { DatabaseSync } from 'node:sqlite'
import {
  chatTitle,
  type ChatMessage,
  type ContextQuery,
  type ContextSummary,
  type SendInput,
  type SendResult
} from '@shared/chat'
import type { ModelsStatus, Provider } from '@shared/models'
import type { NoteContent, Reading } from '@shared/types'
import { routeModel } from '@shared/router'
import * as repo from '../db/repo'
import {
  contextSnapshot,
  estimateTokens,
  lastContextState,
  LOCAL_BUDGET,
  localAccess,
  localPageContext,
  localStudyContext,
  noteBody,
  readingBlock,
  recentTurns,
  type PageWindow,
  type StudyContext
} from './context'
import { claudeAccess, readingForClaude } from './document'
import { LOCAL_CONTEXT_TOKENS } from './ollama'
import { chatSystemPrompt } from './prompts'
import type { ChatProvider, ReadingDocument, Turn } from './providers'

// Agent chat: saves the question, streams the answer from the routed model and saves it.
// Answers stream to the UI as `agent:thinking`, `agent:delta` and `agent:done` events.

/** Everything outside the database, passed in so tests can fake it. */
export interface ChatDeps {
  status(): Promise<ModelsStatus>
  /** The reading's note on disk, or null if it has none. */
  readNote(readingId: string): NoteContent | null
  /** The reading's text, one string per page. Throws if the PDF can't be read. */
  pageTexts(readingId: string): Promise<string[]>
  /** The reading's PDF from the library. Throws if it's missing. */
  readingFile(readingId: string): Uint8Array
  /** The size of the reading's PDF in bytes. Throws if it's missing. */
  readingFileSize(readingId: string): number
  provider(provider: Provider): ChatProvider
  describeError(provider: Provider, err: unknown): string
  emit: {
    thinking(runId: string): void
    delta(runId: string, text: string): void
    done(runId: string, message: ChatMessage): void
  }
}

/** Answers still streaming, so Stop can abort them. */
const running = new Map<string, AbortController>()

/** The pages each chat last sent as text, kept while the student reads inside them. */
const pageWindows = new Map<string, PageWindow>()

const toTurn = (m: repo.StoredMessage): Turn => ({
  role: m.role,
  text: m.text,
  model: m.model,
  raw: m.raw,
  context: m.context
})

/**
 * Checks the request can go to the chosen model, saves the question and starts the answer.
 * It returns before the answer arrives: that streams in as events for `input.runId`.
 */
export async function sendMessage(
  db: DatabaseSync,
  deps: ChatDeps,
  input: SendInput
): Promise<SendResult> {
  const text = input.text.trim()
  if (!text) return { ok: false, error: 'Type a question first.' }
  if (running.has(input.runId) || !/^[\w-]{8,64}$/.test(input.runId)) {
    return { ok: false, error: 'Invalid request id.' }
  }
  const reading = repo.getReading(db, input.readingId)
  const module = reading && repo.getModule(db, reading.moduleId)
  if (!reading || !module) return { ok: false, error: 'This reading no longer exists.' }

  const route = routeModel({
    provider: input.provider,
    localOnly: module.localOnly,
    status: await deps.status()
  })
  if (!route.ok) return route

  const chat = input.chatId
    ? repo.getChat(db, input.chatId)
    : repo.createChat(db, reading.id, chatTitle(text))
  if (!chat || chat.readingId !== reading.id)
    return { ok: false, error: 'This chat no longer exists.' }

  const study = gatherStudy(db, deps, reading, input.page)
  const snapshot = contextSnapshot(study, lastContextState(repo.listMessages(db, chat.id)))

  const question = repo.addMessage(db, {
    chatId: chat.id,
    role: 'user',
    text,
    provider: null,
    model: null,
    usage: null,
    raw: null,
    context: snapshot.text,
    contextState: JSON.stringify(snapshot.state),
    status: 'done',
    error: null
  })
  const controller = new AbortController()
  running.set(input.runId, controller)
  void answer(db, deps, {
    runId: input.runId,
    chatId: chat.id,
    readingId: reading.id,
    provider: route.provider,
    model: route.model,
    info: { title: reading.title, moduleName: module.name },
    study,
    turns: repo.listMessages(db, chat.id).map(toTurn),
    controller
  })
  return {
    ok: true,
    chat: repo.getChat(db, chat.id)!,
    userMessage: repo.forUi(question),
    runId: input.runId,
    model: route.model
  }
}

/**
 * What the student has in front of them: the page, their highlights and their note. The note is
 * read from disk, where the renderer saves any edits still waiting for their autosave before it
 * sends a question.
 */
function gatherStudy(
  db: DatabaseSync,
  deps: ChatDeps,
  reading: Reading,
  page: number
): StudyContext {
  let note: NoteContent | null = null
  try {
    note = deps.readNote(reading.id)
  } catch {
    // A missing notes folder shouldn't stop the chat: the agent is just told there's no note.
  }
  return {
    page: Number.isInteger(page) && page >= 1 ? page : reading.lastPage,
    highlights: repo.listHighlights(db, reading.id),
    note: note && { relPath: note.relPath, content: note.content }
  }
}

/**
 * What the agent would get with the next question, for the line above the question box. It
 * makes the same decisions as a question does, without building the request.
 */
export async function describeContext(
  db: DatabaseSync,
  deps: ChatDeps,
  q: ContextQuery
): Promise<ContextSummary | null> {
  const reading = repo.getReading(db, q.readingId)
  const module = reading && repo.getModule(db, reading.moduleId)
  if (!reading || !module) return null
  const study = gatherStudy(db, deps, reading, q.page)
  const pages = await pagesOrNull(deps, reading.id)
  const previous = (q.chatId && pageWindows.get(q.chatId)) || null
  let access
  if (q.provider === 'claude' && !module.localOnly) {
    let pdfSize: number | null = null
    try {
      pdfSize = deps.readingFileSize(reading.id)
    } catch {
      // Missing from the library: described as Claude would get it, from the saved text.
    }
    access = claudeAccess({ model: q.model, pdfSize, pages, page: study.page, previous }).access
  } else {
    access = localAccess(pages, study.page, previous).access
  }
  return {
    reading:
      access.kind === 'pdf'
        ? { kind: 'pdf' }
        : access.kind === 'unreadable'
          ? { kind: 'none', scanned: access.scanned }
          : { kind: 'text', from: access.from, to: access.to, pageCount: access.pageCount },
    highlights: study.highlights.length,
    note: study.note !== null && noteBody(study.note.content) !== '',
    page: study.page
  }
}

/** Stops an answer that's still streaming. The text so far is kept. */
export function stopAnswer(runId: string): void {
  running.get(runId)?.abort()
}

interface AnswerJob {
  runId: string
  chatId: string
  readingId: string
  provider: Provider
  model: string
  info: { title: string; moduleName: string }
  study: StudyContext
  /** The whole chat, ending with the new question, with the context saved with each question. */
  turns: Turn[]
  controller: AbortController
}

/** The reading's text, or null if it can't be extracted (the model is told it can't see it). */
async function pagesOrNull(deps: ChatDeps, readingId: string): Promise<string[] | null> {
  try {
    return await deps.pageTexts(readingId)
  } catch {
    return null
  }
}

/**
 * The system prompt, turns and document for the job's model. Claude gets the reading as a
 * document and the chat as saved, with each question's snapshot. A local model gets the
 * reading's text and the study context in the system prompt, then as much of the recent chat as
 * fits, with the current page on the latest question.
 */
async function buildRequest(
  deps: ChatDeps,
  job: AnswerJob
): Promise<{ system: string; turns: Turn[]; document: ReadingDocument | null }> {
  const pages = await pagesOrNull(deps, job.readingId)

  if (job.provider === 'claude') {
    let pdf: Uint8Array | null = null
    try {
      pdf = deps.readingFile(job.readingId)
    } catch {
      // The PDF is missing from the library: Claude gets its saved text, if there is any.
    }
    const reading = readingForClaude({
      title: job.info.title,
      model: job.model,
      pdf,
      pages,
      page: job.study.page,
      previous: pageWindows.get(job.chatId) ?? null
    })
    if (reading.window) pageWindows.set(job.chatId, reading.window)
    return {
      system: chatSystemPrompt({ ...job.info, access: reading.access }),
      turns: job.turns,
      document: reading.document
    }
  }

  const { access, window } = localAccess(pages, job.study.page, pageWindows.get(job.chatId) ?? null)
  if (window) pageWindows.set(job.chatId, window)
  const system = [
    chatSystemPrompt({ ...job.info, access }),
    pages && window ? readingBlock(pages, window, LOCAL_BUDGET.pages) : null,
    localStudyContext(job.study)
  ]
    .filter(Boolean)
    .join('\n\n')

  const last = job.turns.length - 1
  const turns = job.turns.map((t, i) => ({
    ...t,
    context: i === last ? localPageContext(job.study.page) : null
  }))
  const budget = LOCAL_CONTEXT_TOKENS - LOCAL_BUDGET.answer - estimateTokens(system)
  return { system, turns: recentTurns(turns, budget), document: null }
}

async function answer(db: DatabaseSync, deps: ChatDeps, job: AnswerJob): Promise<void> {
  const { runId, provider, model, controller } = job
  let soFar = ''
  let saved: repo.StoredMessage
  const base = {
    id: runId,
    chatId: job.chatId,
    role: 'assistant' as const,
    provider,
    model,
    context: null,
    contextState: null
  }
  try {
    const { system, turns, document } = await buildRequest(deps, job)
    if (controller.signal.aborted) throw new Error('Stopped')
    const result = await deps.provider(provider).stream({
      model,
      system,
      turns,
      document,
      signal: controller.signal,
      onThinking: () => deps.emit.thinking(runId),
      onText: (delta) => {
        soFar += delta
        deps.emit.delta(runId, delta)
      }
    })
    saved = repo.addMessage(db, {
      ...base,
      text: result.text || soFar,
      usage: result.usage,
      raw: result.raw,
      status: 'done',
      error: result.warning
    })
  } catch (err) {
    const stopped = controller.signal.aborted
    saved = repo.addMessage(db, {
      ...base,
      text: soFar,
      usage: null,
      raw: null,
      status: stopped ? 'stopped' : 'error',
      error: stopped ? null : deps.describeError(provider, err)
    })
  } finally {
    running.delete(runId)
  }
  deps.emit.done(runId, repo.forUi(saved))
}
