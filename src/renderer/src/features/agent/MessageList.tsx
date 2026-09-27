import { useEffect, useRef } from 'react'
import { usageLine, type ChatMessage } from '@shared/chat'
import { Markdown } from './Markdown'
import type { PendingAnswer } from './useChat'

export interface MessageListProps {
  readingTitle: string
  messages: ChatMessage[]
  pending: PendingAnswer | null
  /** A model id's display name, e.g. "Claude Sonnet 5". */
  modelLabel: (provider: ChatMessage['provider'], model: string) => string
  /** A page citation in an answer was clicked. */
  onPage: (page: number) => void
}

/** The chat so far, with the answer that's streaming in. Follows new text unless scrolled up. */
export function MessageList({
  readingTitle,
  messages,
  pending,
  modelLabel,
  onPage
}: MessageListProps): React.JSX.Element {
  const scroller = useRef<HTMLDivElement>(null)
  const atBottom = useRef(true)

  useEffect(() => {
    const el = scroller.current
    if (el && atBottom.current) el.scrollTop = el.scrollHeight
  }, [messages, pending])

  // The question shows from the moment it's sent, until it's saved and loaded as a message.
  const last = messages[messages.length - 1]
  const showQuestion =
    pending !== null && !(last?.role === 'user' && last.text === pending.question.trim())

  if (messages.length === 0 && !pending) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
        <p>
          Ask anything about{' '}
          <span className="text-neutral-800 dark:text-neutral-200">{readingTitle}</span>.
        </p>
        <p className="text-xs">
          Claude answers cost a little per question. Local answers are free and stay on this Mac.
        </p>
      </div>
    )
  }

  return (
    <div
      ref={scroller}
      onScroll={(e) => {
        const el = e.currentTarget
        atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
      }}
      className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3 text-sm leading-relaxed"
    >
      {messages.map((m) =>
        m.role === 'user' ? (
          <Question key={m.id} text={m.text} />
        ) : (
          <div key={m.id}>
            {m.text && <Markdown text={m.text} onPage={onPage} />}
            {m.status === 'stopped' && <Note>Stopped.</Note>}
            {m.error && <Note tone={m.status === 'error' ? 'error' : 'warn'}>{m.error}</Note>}
            {m.model && (
              <p className="mt-1.5 text-[11px] text-neutral-400 dark:text-neutral-500">
                {[
                  modelLabel(m.provider, m.model),
                  usageLine(m.model, m.provider ?? 'claude', m.usage)
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
        )
      )}
      {pending && (
        <>
          {showQuestion && <Question text={pending.question} />}
          <div aria-live="polite">
            {pending.text ? (
              <Markdown text={pending.text} onPage={onPage} />
            ) : (
              <p className="animate-pulse text-neutral-500 dark:text-neutral-400">
                {pending.thinking ? 'Thinking…' : '…'}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function Question({ text }: { text: string }): React.JSX.Element {
  return (
    <p className="rounded-lg bg-neutral-100 px-3 py-2 whitespace-pre-wrap text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100">
      {text}
    </p>
  )
}

function Note({
  tone = 'plain',
  children
}: {
  tone?: 'plain' | 'warn' | 'error'
  children: React.ReactNode
}): React.JSX.Element {
  const colour = {
    plain: 'text-neutral-500 dark:text-neutral-400',
    warn: 'text-amber-700 dark:text-amber-400',
    error: 'text-red-600 dark:text-red-400'
  }[tone]
  return <p className={`mt-1 text-xs ${colour}`}>{children}</p>
}
