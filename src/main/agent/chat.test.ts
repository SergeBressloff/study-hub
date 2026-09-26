import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ChatMessage, SendInput } from '@shared/chat'
import type { ModelsStatus } from '@shared/models'
import { openDatabase } from '../db/schema'
import * as repo from '../db/repo'
import { sendMessage, stopAnswer, type ChatDeps } from './chat'
import type { ChatProvider, StreamRequest } from './providers'

const status: ModelsStatus = {
  claude: { hasKey: true, models: [], defaultModel: 'claude-sonnet-5' },
  local: {
    state: 'running',
    models: [{ id: 'gemma4:26b', label: 'gemma4:26b' }],
    defaultModel: 'gemma4:26b'
  }
}

/** Answers "Hello there", in two pieces, and records what it was asked. */
function fakeProvider(asked: StreamRequest[]): ChatProvider {
  return {
    async stream(req) {
      asked.push(req)
      req.onThinking()
      req.onText('Hello ')
      req.onText('there')
      return {
        text: 'Hello there',
        usage: { inputTokens: 12, outputTokens: 2, cacheReadTokens: 0, cacheWriteTokens: 0 },
        raw: '[{"type":"text","text":"Hello there"}]',
        warning: null
      }
    }
  }
}

let db: DatabaseSync
let readingId: string
let asked: StreamRequest[]
let events: string[]
let done: Map<string, (m: ChatMessage) => void>

const deps = (provider?: ChatProvider): ChatDeps => ({
  status: async () => status,
  provider: () => provider ?? fakeProvider(asked),
  describeError: (_p, err) => `failed: ${(err as Error).message}`,
  emit: {
    thinking: () => events.push('thinking'),
    delta: (_id, text) => events.push(text),
    done: (id, m) => done.get(id)?.(m)
  }
})

/** Sends a question and waits for its answer's `agent:done`. */
async function ask(
  over: Partial<SendInput> = {},
  d: ChatDeps = deps()
): Promise<{ chatId: string; answer: ChatMessage }> {
  const runId = randomUUID()
  const finished = new Promise<ChatMessage>((resolve) => done.set(runId, resolve))
  const result = await sendMessage(db, d, {
    runId,
    readingId,
    chatId: null,
    text: 'Hi',
    provider: 'claude',
    ...over
  })
  if (!result.ok) throw new Error(result.error)
  return { chatId: result.chat.id, answer: await finished }
}

beforeEach(() => {
  db = openDatabase(':memory:')
  const mod = repo.createModule(db, { name: 'Public Policy', group: null })
  readingId = repo.insertReading(db, { moduleId: mod.id, title: 'Hood', libraryPath: 'P/H.pdf' }).id
  asked = []
  events = []
  done = new Map()
})

describe('sendMessage', () => {
  it('saves the question, streams the answer and saves it', async () => {
    const { chatId, answer } = await ask({ text: '  What is nodality?  ' })
    expect(events).toEqual(['thinking', 'Hello ', 'there'])
    expect(answer).toMatchObject({
      role: 'assistant',
      text: 'Hello there',
      model: 'claude-sonnet-5',
      status: 'done'
    })
    expect(answer).not.toHaveProperty('raw')

    const saved = repo.listMessages(db, chatId)
    expect(saved.map((m) => m.text)).toEqual(['What is nodality?', 'Hello there'])
    expect(saved[1].raw).toContain('Hello there')
    expect(repo.getChat(db, chatId)?.title).toBe('What is nodality?')
  })

  it('names the reading and module in the system prompt', async () => {
    await ask()
    expect(asked[0].system).toContain('"Hood"')
    expect(asked[0].system).toContain('"Public Policy"')
  })

  it('sends the whole chat on a follow-up, with Claude’s own blocks', async () => {
    const { chatId } = await ask({ text: 'Q1' })
    await ask({ chatId, text: 'Q2' })
    expect(asked[1].turns.map((t) => [t.role, t.text])).toEqual([
      ['user', 'Q1'],
      ['assistant', 'Hello there'],
      ['user', 'Q2']
    ])
    expect(asked[1].turns[1].raw).toContain('Hello there')
  })

  it('refuses to send a local-only module to Claude, and saves nothing', async () => {
    const reading = repo.getReading(db, readingId)!
    repo.updateModule(db, reading.moduleId, { localOnly: true })
    const result = await sendMessage(db, deps(), {
      runId: randomUUID(),
      readingId,
      chatId: null,
      text: 'Hi',
      provider: 'claude'
    })
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/local-only/) })
    expect(repo.listChats(db, readingId)).toEqual([])
    expect(asked).toEqual([])

    const { answer } = await ask({ provider: 'local' })
    expect(answer.model).toBe('gemma4:26b')
  })

  it('refuses an empty question', async () => {
    const result = await sendMessage(db, deps(), {
      runId: randomUUID(),
      readingId,
      chatId: null,
      text: '  ',
      provider: 'claude'
    })
    expect(result.ok).toBe(false)
  })

  it('keeps the text so far when stopped', async () => {
    const slow: ChatProvider = {
      stream: (req) =>
        new Promise((_resolve, reject) => {
          req.onText('Partial answer')
          req.signal.addEventListener('abort', () => reject(new Error('aborted')))
        })
    }
    const runId = randomUUID()
    const finished = new Promise<ChatMessage>((resolve) => done.set(runId, resolve))
    await sendMessage(db, deps(slow), {
      runId,
      readingId,
      chatId: null,
      text: 'Hi',
      provider: 'claude'
    })
    stopAnswer(runId)
    expect(await finished).toMatchObject({ text: 'Partial answer', status: 'stopped', error: null })
  })

  it('saves a failed answer with a reason', async () => {
    const failing: ChatProvider = {
      stream: async () => {
        throw new Error('overloaded')
      }
    }
    const { answer } = await ask({}, deps(failing))
    expect(answer).toMatchObject({ status: 'error', error: 'failed: overloaded', text: '' })
  })
})
