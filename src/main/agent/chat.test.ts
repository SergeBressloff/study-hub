import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ChatMessage, SendInput } from '@shared/chat'
import type { ModelsStatus } from '@shared/models'
import type { NoteContent } from '@shared/types'
import { openDatabase } from '../db/schema'
import * as repo from '../db/repo'
import { describeContext, sendMessage, stopAnswer, type ChatDeps } from './chat'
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
/** The reading's note and page texts, as the fakes below return them. */
let note: NoteContent | null
let pages: string[] | Error

const deps = (provider?: ChatProvider): ChatDeps => ({
  status: async () => status,
  readNote: () => note,
  pageTexts: async () => {
    if (pages instanceof Error) throw pages
    return pages
  },
  readingFile: () => new TextEncoder().encode('%PDF-1.4 test'),
  readingFileSize: () => 13,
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
    page: 1,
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
  note = null
  pages = ['Page one text', 'Page two text']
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
      provider: 'claude',
      page: 1
    })
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/local-only/) })
    expect(repo.listChats(db, readingId)).toEqual([])
    expect(asked).toEqual([])

    const { answer } = await ask({ provider: 'local' })
    expect(answer.model).toBe('gemma4:26b')
  })

  it('sends Claude the study context with the first question, then only what changed', async () => {
    repo.createHighlight(db, {
      readingId,
      kind: 'text',
      page: 2,
      rects: [],
      text: 'Nodality is a detector'
    })
    note = { relPath: 'Reading notes/Hood.md', content: '# Hood\n\nNodality first', mtimeMs: 0 }

    const { chatId } = await ask({ text: 'Q1', page: 3 })
    const first = asked[0].turns[0].context!
    expect(first).toContain('page 3')
    expect(first).toContain('"Nodality is a detector"')
    expect(first).toContain('Nodality first')

    // Nothing changed: no new context, and the first question's goes again unchanged.
    await ask({ chatId, text: 'Q2', page: 3 })
    expect(asked[1].turns[0].context).toBe(first)
    expect(asked[1].turns[2].context).toBeNull()

    // A new page, then an edited note: only that part is sent.
    await ask({ chatId, text: 'Q3', page: 5 })
    expect(asked[2].turns[4].context).toBe(
      '<study_context>\nThe student is on page 5 in the Reading pane.\n</study_context>'
    )
    note = { ...note, content: '# Hood\n\nNodality first, then authority' }
    await ask({ chatId, text: 'Q4', page: 5 })
    const fourth = asked[3].turns[6].context!
    expect(fourth).toContain('then authority')
    expect(fourth).not.toContain('page 5')
    expect(fourth).not.toContain('detector')

    // The system prompt never changes, so Claude's cache stays valid.
    expect(new Set(asked.map((a) => a.system)).size).toBe(1)
    expect(repo.listMessages(db, chatId)[0].context).toBe(first)
  })

  it('attaches the PDF for Claude, and tells it so', async () => {
    const { chatId } = await ask({ text: 'Q1' })
    await ask({ chatId, text: 'Q2' })
    expect(asked[1].document).toEqual({
      kind: 'pdf',
      title: 'Hood',
      base64: Buffer.from('%PDF-1.4 test').toString('base64')
    })
    expect(asked[1].system).toContain('attached as a PDF')
    expect(asked[1].system).not.toContain('<reading>')
  })

  it('never gives a local model the document', async () => {
    await ask({ provider: 'local' })
    expect(asked[0].document).toBeNull()
  })

  it('gives a local model the reading’s text, highlights and note, and the page last', async () => {
    note = { relPath: 'Reading notes/Hood.md', content: '# Hood\n\nNodality first', mtimeMs: 0 }
    const { chatId } = await ask({ provider: 'local', text: 'Q1', page: 2 })
    await ask({ provider: 'local', chatId, text: 'Q2', page: 2 })

    const { system, turns } = asked[1]
    expect(system).toContain('[Page 1]\nPage one text\n\n[Page 2]\nPage two text')
    expect(system).toContain('Nodality first')
    expect(system).toContain('cite the page')
    expect(system.indexOf('<reading>')).toBeLessThan(system.indexOf('<study_context>'))
    expect(turns.map((t) => t.context)).toEqual([
      null,
      null,
      '<study_context>\nThe student is on page 2 in the Reading pane.\n</study_context>'
    ])
  })

  it('tells a local model when it can’t read the reading, and still answers', async () => {
    pages = ['', '']
    const scanned = await ask({ provider: 'local' })
    expect(asked[0].system).toContain('no text layer')
    expect(asked[0].system).not.toContain('<reading>')
    expect(scanned.answer.status).toBe('done')

    pages = new Error('Invalid PDF structure')
    const broken = await ask({ provider: 'local' })
    expect(asked[1].system).toContain('couldn’t be read')
    expect(broken.answer.status).toBe('done')
  })

  it('uses the saved page when the UI doesn’t send one', async () => {
    repo.setLastPage(db, readingId, 7)
    await ask({ page: 0 })
    expect(asked[0].turns[0].context).toContain('page 7')
  })

  it('refuses an empty question', async () => {
    const result = await sendMessage(db, deps(), {
      runId: randomUUID(),
      readingId,
      chatId: null,
      text: '  ',
      provider: 'claude',
      page: 1
    })
    expect(result.ok).toBe(false)
  })

  it('keeps the text so far when stopped', async () => {
    let started: () => void = () => {}
    const streaming = new Promise<void>((resolve) => (started = resolve))
    const slow: ChatProvider = {
      stream: (req) =>
        new Promise((_resolve, reject) => {
          req.onText('Partial answer')
          req.signal.addEventListener('abort', () => reject(new Error('aborted')))
          started()
        })
    }
    const runId = randomUUID()
    const finished = new Promise<ChatMessage>((resolve) => done.set(runId, resolve))
    await sendMessage(db, deps(slow), {
      runId,
      readingId,
      chatId: null,
      text: 'Hi',
      provider: 'claude',
      page: 1
    })
    await streaming
    stopAnswer(runId)
    expect(await finished).toMatchObject({ text: 'Partial answer', status: 'stopped', error: null })
  })

  it('doesn’t start the answer if stopped while the reading is still being read', async () => {
    const runId = randomUUID()
    const finished = new Promise<ChatMessage>((resolve) => done.set(runId, resolve))
    await sendMessage(db, deps(), {
      runId,
      readingId,
      chatId: null,
      text: 'Hi',
      provider: 'claude',
      page: 1
    })
    stopAnswer(runId)
    expect(await finished).toMatchObject({ text: '', status: 'stopped' })
    expect(asked).toEqual([])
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

describe('describeContext', () => {
  const query = {
    readingId: '',
    chatId: null,
    provider: 'claude' as const,
    model: 'claude-sonnet-5',
    page: 3
  }

  it('says what Claude would get with the next question', async () => {
    repo.createHighlight(db, { readingId, kind: 'text', page: 2, rects: [], text: 'Nodality' })
    note = { relPath: 'Reading notes/Hood.md', content: '# Hood\n\nNodality first', mtimeMs: 0 }
    expect(await describeContext(db, deps(), { ...query, readingId })).toEqual({
      reading: { kind: 'pdf' },
      highlights: 1,
      note: true,
      page: 3
    })
  })

  it('says how much text a local model would get, and counts a title-only note as none', async () => {
    note = { relPath: 'Reading notes/Hood.md', content: '# Hood\n', mtimeMs: 0 }
    expect(
      await describeContext(db, deps(), {
        ...query,
        readingId,
        provider: 'local',
        model: 'gemma4:26b'
      })
    ).toEqual({
      reading: { kind: 'text', from: 1, to: 2, pageCount: 2 },
      highlights: 0,
      note: false,
      page: 3
    })
  })

  it('describes a local-only module as the local model would get it', async () => {
    repo.updateModule(db, repo.getReading(db, readingId)!.moduleId, { localOnly: true })
    const summary = await describeContext(db, deps(), { ...query, readingId })
    expect(summary?.reading).toEqual({ kind: 'text', from: 1, to: 2, pageCount: 2 })
  })

  it('says a scan has no text', async () => {
    pages = ['', '']
    const summary = await describeContext(db, deps(), { ...query, readingId, provider: 'local' })
    expect(summary?.reading).toEqual({ kind: 'none', scanned: true })
  })

  it('gives nothing for a reading that no longer exists', async () => {
    expect(await describeContext(db, deps(), { ...query, readingId: 'gone' })).toBeNull()
  })
})
