import { useCallback, useEffect, useState } from 'react'
import type { Reading } from '@shared/types'
import type { ChatMessage } from '@shared/chat'
import type { Provider } from '@shared/models'
import { routeModel } from '@shared/router'
import { useModels } from '../settings/useModels'
import { ChatBar } from './ChatBar'
import { Composer } from './Composer'
import { MessageList } from './MessageList'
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
    <div className="flex min-h-0 flex-1 flex-col">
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
        }}
      />
    </div>
  )
}
