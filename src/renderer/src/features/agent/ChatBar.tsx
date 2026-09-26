import { useState } from 'react'
import type { ChatSummary } from '@shared/chat'

export interface ChatBarProps {
  chats: ChatSummary[]
  /** Null: a new, unsaved chat. */
  chatId: string | null
  onSelect: (id: string | null) => void
  onDelete: (id: string) => void
}

/** Pick one of the reading's chats, start a new one, or delete the open one. */
export function ChatBar({ chats, chatId, onSelect, onDelete }: ChatBarProps): React.JSX.Element {
  const [confirming, setConfirming] = useState(false)
  const iconButton =
    'rounded px-1.5 py-0.5 text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'

  return (
    <div className="flex items-center gap-1 border-b border-neutral-200 px-2 py-1 dark:border-neutral-800">
      <select
        value={chatId ?? ''}
        onChange={(e) => {
          setConfirming(false)
          onSelect(e.target.value || null)
        }}
        aria-label="Chat"
        className="min-w-0 flex-1 truncate rounded bg-transparent py-0.5 text-xs text-neutral-700 outline-none hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
      >
        <option value="">New chat</option>
        {chats.map((c) => (
          <option key={c.id} value={c.id}>
            {c.title}
          </option>
        ))}
      </select>
      <button
        title="New chat"
        aria-label="New chat"
        onClick={() => {
          setConfirming(false)
          onSelect(null)
        }}
        className={`${iconButton} text-base leading-5`}
      >
        +
      </button>
      {chatId &&
        (confirming ? (
          <button
            onClick={() => {
              setConfirming(false)
              onDelete(chatId)
            }}
            onBlur={() => setConfirming(false)}
            autoFocus
            className="rounded bg-red-600 px-2 py-0.5 text-xs text-white hover:bg-red-500 dark:bg-red-500 dark:hover:bg-red-400"
          >
            Delete chat?
          </button>
        ) : (
          <button
            title="Delete this chat"
            aria-label="Delete this chat"
            onClick={() => setConfirming(true)}
            className={iconButton}
          >
            <svg
              viewBox="0 0 24 24"
              className="size-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
            </svg>
          </button>
        ))}
    </div>
  )
}
