import { beforeEach, describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { openDatabase } from './schema'
import * as repo from './repo'

let db: DatabaseSync
beforeEach(() => {
  db = openDatabase(':memory:')
})

const addModule = (): repo.StoredModule =>
  repo.createModule(db, { name: 'Public Policy', group: 'Term 3' })

describe('settings', () => {
  it('stores and overwrites values', () => {
    expect(repo.getSetting(db, 'notesRoot')).toBeNull()
    repo.setSetting(db, 'notesRoot', '/a')
    repo.setSetting(db, 'notesRoot', '/b')
    expect(repo.getSetting(db, 'notesRoot')).toBe('/b')
  })
})

describe('modules', () => {
  it('creates, renames, regroups and links a module', () => {
    const m = repo.createModule(db, { name: ' Law ', group: '' })
    expect(m).toMatchObject({ name: 'Law', group: null, notesFolder: null })
    const u = repo.updateModule(db, m.id, {
      name: 'Public Law',
      group: 'Term 1',
      notesFolder: '/v/Law'
    })
    expect(u).toMatchObject({ name: 'Public Law', group: 'Term 1', notesFolder: '/v/Law' })
    expect(repo.updateModule(db, m.id, { notesFolder: null }).notesFolder).toBeNull()
  })

  it('migrates old vault-folder modules into groups and linked folders', async () => {
    const { DatabaseSync } = await import('node:sqlite')
    const old = new DatabaseSync(':memory:')
    old.exec(`
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE modules (id TEXT PRIMARY KEY, name TEXT NOT NULL, term TEXT,
        folder_path TEXT NOT NULL UNIQUE, source TEXT NOT NULL);
      CREATE TABLE readings (id TEXT PRIMARY KEY, module_id TEXT NOT NULL REFERENCES modules(id),
        title TEXT NOT NULL, library_path TEXT NOT NULL UNIQUE,
        last_page INTEGER NOT NULL DEFAULT 1, added_at TEXT NOT NULL);
      CREATE TABLE highlights (id TEXT PRIMARY KEY, reading_id TEXT NOT NULL);
      INSERT INTO settings VALUES ('notesRoot', '/vault');
      INSERT INTO modules VALUES ('m1', 'Law', 'Term 1', '/vault/Term 1/Law', 'scanned');
      INSERT INTO readings VALUES ('r1', 'm1', 'Case', 'Law/Case.pdf', 1, 'now');
      PRAGMA user_version = 1;
    `)
    const { migrateForTest } = await import('./schema')
    migrateForTest(old)
    expect(repo.listModules(old)).toEqual([
      { id: 'm1', name: 'Law', group: 'Term 1', notesFolder: '/vault/Term 1/Law', localOnly: false }
    ])
    expect(repo.listReadings(old, 'm1')).toHaveLength(1)
    expect(repo.getSetting(old, 'notesRoot')).toBeNull()
  })
})

describe('readings and highlights', () => {
  it('round-trips a reading, its page and its highlights', () => {
    const m = addModule()
    const r = repo.insertReading(db, {
      moduleId: m.id,
      title: 'Hood 1983',
      libraryPath: 'Public Policy/Hood 1983.pdf'
    })
    expect(repo.libraryPathTaken(db, 'Public Policy/Hood 1983.pdf')).toBe(true)

    repo.setLastPage(db, r.id, 12)
    expect(repo.getReading(db, r.id)?.lastPage).toBe(12)

    expect(repo.getReadingNotePath(db, r.id)).toBeNull()
    repo.setReadingNotePath(db, r.id, 'Reading notes/Hood 1983.md')
    expect(repo.getReadingNotePath(db, r.id)).toBe('Reading notes/Hood 1983.md')

    const h = repo.createHighlight(db, {
      readingId: r.id,
      kind: 'text',
      page: 12,
      rects: [{ x: 0.1, y: 0.2, width: 0.5, height: 0.02 }],
      text: 'nodality, treasure, authority and organisation'
    })
    expect(h.color).toBe('yellow')

    const updated = repo.updateHighlight(db, h.id, { comment: 'NATO', color: 'green' })
    expect(updated).toMatchObject({ comment: 'NATO', color: 'green', rects: h.rects })

    expect(repo.listHighlights(db, r.id)).toHaveLength(1)
    repo.deleteHighlight(db, h.id)
    expect(repo.listHighlights(db, r.id)).toHaveLength(0)
  })
})

describe('local-only modules', () => {
  it('are off by default and can be switched on and off', () => {
    const m = addModule()
    expect(m.localOnly).toBe(false)
    expect(repo.updateModule(db, m.id, { localOnly: true }).localOnly).toBe(true)
    expect(repo.getModule(db, m.id)?.localOnly).toBe(true)
    expect(repo.updateModule(db, m.id, { name: 'Renamed' }).localOnly).toBe(true)
    expect(repo.createModule(db, { name: 'Private', group: null, localOnly: true }).localOnly).toBe(
      true
    )
  })
})

describe('chats', () => {
  const addReading = (): string =>
    repo.insertReading(db, { moduleId: addModule().id, title: 'Hood', libraryPath: 'P/Hood.pdf' })
      .id

  const ask = (chatId: string, text: string): repo.StoredMessage =>
    repo.addMessage(db, {
      chatId,
      role: 'user',
      text,
      provider: null,
      model: null,
      usage: null,
      raw: null,
      context: null,
      contextState: null,
      status: 'done',
      error: null
    })

  it('keeps messages in order, with usage and Claude’s raw blocks', () => {
    const chat = repo.createChat(db, addReading(), 'What is nodality?')
    ask(chat.id, 'What is nodality?')
    const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 }
    repo.addMessage(db, {
      id: 'answer-1',
      chatId: chat.id,
      role: 'assistant',
      text: 'Being at the centre of a network.',
      provider: 'claude',
      model: 'claude-sonnet-5',
      usage,
      raw: '[{"type":"text","text":"Being at the centre of a network."}]',
      context: null,
      contextState: null,
      status: 'done',
      error: null
    })
    const messages = repo.listMessages(db, chat.id)
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant'])
    expect(messages[1]).toMatchObject({ id: 'answer-1', usage, model: 'claude-sonnet-5' })
    expect(messages[1].raw).toContain('centre')
  })

  it('keeps the context sent with a question, out of the UI’s copy', () => {
    const chat = repo.createChat(db, addReading(), 'Q')
    const sent = repo.addMessage(db, {
      chatId: chat.id,
      role: 'user',
      text: 'Q',
      provider: null,
      model: null,
      usage: null,
      raw: null,
      context: '<study_context>…</study_context>',
      contextState: '{"page":3}',
      status: 'done',
      error: null
    })
    expect(repo.listMessages(db, chat.id)[0]).toMatchObject({
      context: '<study_context>…</study_context>',
      contextState: '{"page":3}'
    })
    expect(repo.forUi(sent)).not.toHaveProperty('context')
    expect(repo.forUi(sent)).not.toHaveProperty('contextState')
  })

  it('lists a reading’s chats, most recently used first', async () => {
    const readingId = addReading()
    const first = repo.createChat(db, readingId, 'First')
    const second = repo.createChat(db, readingId, 'Second')
    await new Promise((r) => setTimeout(r, 5))
    ask(first.id, 'Back to the first chat')
    expect(repo.listChats(db, readingId).map((c) => c.id)).toEqual([first.id, second.id])
  })

  it('deletes a chat with its messages, and a module’s chats with the module', () => {
    const readingId = addReading()
    const chat = repo.createChat(db, readingId, 'Q')
    ask(chat.id, 'Q')
    repo.deleteChat(db, chat.id)
    expect(repo.listMessages(db, chat.id)).toEqual([])

    const kept = repo.createChat(db, readingId, 'Kept until the module goes')
    ask(kept.id, 'Q')
    repo.deleteModule(db, repo.getReading(db, readingId)!.moduleId)
    expect(repo.getChat(db, kept.id)).toBeNull()
    expect(repo.listMessages(db, kept.id)).toEqual([])
  })
})
