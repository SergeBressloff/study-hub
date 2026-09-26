import type { DatabaseSync } from 'node:sqlite'
import { chatTitle, type ChatMessage, type SendInput, type SendResult } from '@shared/chat'
import type { ModelsStatus, Provider } from '@shared/models'
import { routeModel } from '@shared/router'
import * as repo from '../db/repo'
import { chatSystemPrompt } from './prompts'
import type { ChatProvider, Turn } from './providers'

// Agent chat: saves the question, streams the answer from the routed model and saves it.
// Answers stream to the UI as `agent:thinking`, `agent:delta` and `agent:done` events.

/** Everything outside the database, passed in so tests can fake it. */
export interface ChatDeps {
  status(): Promise<ModelsStatus>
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

const toTurn = (m: repo.StoredMessage): Turn => ({
  role: m.role,
  text: m.text,
  model: m.model,
  raw: m.raw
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

  const question = repo.addMessage(db, {
    chatId: chat.id,
    role: 'user',
    text,
    provider: null,
    model: null,
    usage: null,
    raw: null,
    status: 'done',
    error: null
  })
  const controller = new AbortController()
  running.set(input.runId, controller)
  void answer(db, deps, {
    runId: input.runId,
    chatId: chat.id,
    provider: route.provider,
    model: route.model,
    system: chatSystemPrompt({ title: reading.title, moduleName: module.name }),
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

/** Stops an answer that's still streaming. The text so far is kept. */
export function stopAnswer(runId: string): void {
  running.get(runId)?.abort()
}

interface AnswerJob {
  runId: string
  chatId: string
  provider: Provider
  model: string
  system: string
  turns: Turn[]
  controller: AbortController
}

async function answer(db: DatabaseSync, deps: ChatDeps, job: AnswerJob): Promise<void> {
  const { runId, provider, model, controller } = job
  let soFar = ''
  let saved: repo.StoredMessage
  const base = { id: runId, chatId: job.chatId, role: 'assistant' as const, provider, model }
  try {
    const result = await deps.provider(provider).stream({
      model,
      system: job.system,
      turns: job.turns,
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
