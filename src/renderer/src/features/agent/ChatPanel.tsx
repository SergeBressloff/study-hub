import { useCallback, useEffect, useState } from 'react'
import type { Reading } from '@shared/types'
import { contextLine, contextSentence, type ChatMessage, type ContextSummary } from '@shared/chat'
import type { Provider } from '@shared/models'
import { routeModel } from '@shared/router'
import { useModels } from '../settings/useModels'
import { ChatBar } from './ChatBar'
import { Composer } from './Composer'
import { MessageList } from './MessageList'
import { useAgentContext } from './useAgentContext'
import { useChat } from './useChat'

export interface ChatPanelProps {
  reading: Reading
  /** The page the Reading pane is on, sent with each question. */
  page: number
  /** A page citation in an answer was clicked. */
  onGoToPage: (page: number) => void
}

const PROVIDER_KEY = 'agent.provider'

function savedProvider(): Provider {
  try {
    return localStorage.getItem(PROVIDER_KEY) === 'local' ? 'local' : 'claude'
  } catch {
    return 'claude'
  }
}

/** Chat with Claude or a local model about the open reading. Key it by reading. */
export function ChatPanel({ reading, page, onGoToPage }: ChatPanelProps): React.JSX.Element {
  const chat = useChat(reading.id)
  const models = useModels()
  const [provider, setProvider] = useState<Provider>(savedProvider)
  const [localOnly, setLocalOnly] = useState(false)

  const loadModule = useCallback(async () => {
    const mods = await window.api.invoke('modules:list')
    setLocalOnly(mods.find((m) => m.id === reading.moduleId)?.localOnly ?? false)
  }, [reading.moduleId])

  useEffect(() => {
    let cancelled = false
    window.api.invoke('modules:list').then((mods) => {
      if (!cancelled) setLocalOnly(mods.find((m) => m.id === reading.moduleId)?.localOnly ?? false)
    })
    return () => {
      cancelled = true
    }
  }, [reading.moduleId])

  // A local-only module always uses the local model, whatever the switch last said.
  const effective: Provider = localOnly ? 'local' : provider
  const route = models.status
    ? routeModel({ provider: effective, localOnly, status: models.status })
    : null

  const context = useAgentContext({
    readingId: reading.id,
    chatId: chat.chatId,
    provider: effective,
    model: route?.ok ? route.model : '',
    page
  })

  // Claude models by name ("Claude Sonnet 5"). Local tags are already short ("gemma4:26b").
  const modelLabel = (p: ChatMessage['provider'], id: string): string =>
    p === 'local' ? id : (models.status?.claude.models.find((m) => m.id === id)?.label ?? id)

  const chooseProvider = (p: Provider): void => {
    setProvider(p)
    try {
      localStorage.setItem(PROVIDER_KEY, p)
    } catch {
      // Private mode or blocked storage: the choice just isn't remembered.
    }
  }

  return (
    // Entering the pane re-checks what the agent would see: a highlight or note may have
    // changed in the other panes.
    <div className="flex min-h-0 flex-1 flex-col" onMouseEnter={context.refresh}>
      <ChatBar
        chats={chat.chats}
        chatId={chat.chatId}
        onSelect={chat.selectChat}
        onDelete={chat.deleteChat}
      />
      <MessageList
        readingTitle={reading.title}
        messages={chat.messages}
        pending={chat.pending}
        modelLabel={modelLabel}
        onPage={onGoToPage}
      />
      {chat.error && (
        <p role="alert" className="px-3 pb-1 text-xs text-red-600 dark:text-red-400">
          {chat.error}
        </p>
      )}
      <Composer
        header={context.summary && <ContextLine summary={context.summary} />}
        provider={effective}
        onProviderChange={chooseProvider}
        localOnly={localOnly}
        route={route}
        modelLabel={route?.ok ? modelLabel(route.provider, route.model) : ''}
        streaming={chat.pending !== null}
        onSend={(text) => chat.send(text, effective, page)}
        onStop={chat.stop}
        onFocus={() => {
          models.reload()
          loadModule()
          context.refresh()
        }}
      />
    </div>
  )
}

/** What the agent would get with the next question, e.g. "PDF · 7 highlights · note · p. 12". */
function ContextLine({ summary }: { summary: ContextSummary }): React.JSX.Element {
  return (
    <p
      data-agent-context
      title={contextSentence(summary)}
      className="flex items-center gap-1.5 px-1 pb-1.5 text-[11px] text-neutral-400 dark:text-neutral-500"
    >
      <svg
        viewBox="0 0 16 16"
        aria-hidden
        className="h-3 w-3 shrink-0 fill-none stroke-current"
        strokeWidth="1.4"
      >
        <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z" />
        <circle cx="8" cy="8" r="2" />
      </svg>
      <span className="truncate">{contextLine(summary)}</span>
    </p>
  )
}
