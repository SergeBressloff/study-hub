import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChatMessage, ChatSummary } from '@shared/chat'
import type { Provider } from '@shared/models'
import { saveAllNotes } from '../notes/useNote'

/** An answer that is still streaming in. */
export interface PendingAnswer {
  runId: string
  question: string
  text: string
  /** The model is thinking before it writes. */
  thinking: boolean
  provider: Provider
  /** Empty until the main process has routed the question. */
  model: string
}

export interface ChatApi {
  chats: ChatSummary[]
  /** Null: a new chat, not saved until its first question. */
  chatId: string | null
  messages: ChatMessage[]
  pending: PendingAnswer | null
  /** Why the last question couldn't be sent. */
  error: string | null
  selectChat: (id: string | null) => void
  /** `page` is the page the Reading pane is on. */
  send: (text: string, provider: Provider, page: number) => Promise<boolean>
  stop: () => void
  deleteChat: (id: string) => Promise<void>
}

/**
 * A reading's chats. Opens the most recent one, sends questions and follows each answer as it
 * streams in. Mount it once per reading (the chat panel is keyed by reading).
 */
export function useChat(readingId: string): ChatApi {
  const [chats, setChats] = useState<ChatSummary[]>([])
  const [chatId, setChatId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [pending, setPending] = useState<PendingAnswer | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Event listeners and async replies need the chat that's open now, not the one from when
  // they were set up.
  const chatIdRef = useRef<string | null>(null)
  // Only the latest load may set the messages, so a slow reply can't show the wrong chat.
  const loadRef = useRef(0)

  const loadMessages = useCallback((id: string | null) => {
    const load = ++loadRef.current
    if (!id) return
    window.api.invoke('chats:messages', id).then((list) => {
      if (load === loadRef.current) setMessages(list)
    })
  }, [])

  const open = useCallback(
    (id: string | null) => {
      chatIdRef.current = id
      setChatId(id)
      setMessages([])
      setError(null)
      loadMessages(id)
    },
    [loadMessages]
  )

  // Load the reading's chats and open the most recent.
  useEffect(() => {
    let cancelled = false
    window.api.invoke('chats:list', readingId).then((list) => {
      if (cancelled) return
      setChats(list)
      if (list.length > 0) open(list[0].id)
    })
    return () => {
      cancelled = true
    }
  }, [readingId, open])

  // Follow streaming answers.
  useEffect(() => {
    const offs = [
      window.api.on('agent:thinking', (runId) =>
        setPending((p) => (p?.runId === runId ? { ...p, thinking: true } : p))
      ),
      window.api.on('agent:delta', (runId, text) =>
        setPending((p) => (p?.runId === runId ? { ...p, text: p.text + text, thinking: false } : p))
      ),
      window.api.on('agent:done', (runId, message) => {
        setPending((p) => (p?.runId === runId ? null : p))
        // Reload rather than append, so the question and answer always come back in order.
        if (message.chatId === chatIdRef.current) loadMessages(message.chatId)
      })
    ]
    return () => offs.forEach((off) => off())
  }, [loadMessages])

  const send = useCallback(
    async (text: string, provider: Provider, page: number) => {
      const runId = crypto.randomUUID()
      setError(null)
      setPending({ runId, question: text, text: '', thinking: false, provider, model: '' })
      // The agent reads the note from disk, so save edits still waiting for their autosave.
      await saveAllNotes()
      const result = await window.api.invoke('agent:send', {
        runId,
        readingId,
        chatId: chatIdRef.current,
        text,
        provider,
        page
      })
      if (!result.ok) {
        setPending((p) => (p?.runId === runId ? null : p))
        setError(result.error)
        return false
      }
      chatIdRef.current = result.chat.id
      setChatId(result.chat.id)
      setChats((list) => [result.chat, ...list.filter((c) => c.id !== result.chat.id)])
      setPending((p) => (p?.runId === runId ? { ...p, model: result.model } : p))
      loadMessages(result.chat.id)
      return true
    },
    [readingId, loadMessages]
  )

  const stop = useCallback(() => {
    if (pending) window.api.invoke('agent:stop', pending.runId)
  }, [pending])

  const deleteChat = useCallback(
    async (id: string) => {
      await window.api.invoke('chats:delete', id)
      const rest = chats.filter((c) => c.id !== id)
      setChats(rest)
      if (id === chatIdRef.current) open(rest[0]?.id ?? null)
    },
    [chats, open]
  )

  return { chats, chatId, messages, pending, error, selectChat: open, send, stop, deleteChat }
}
