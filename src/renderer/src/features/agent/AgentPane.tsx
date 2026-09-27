import { useState } from 'react'
import type { Reading } from '@shared/types'
import { ChatPanel } from './ChatPanel'

const TABS = [
  {
    id: 'agent',
    label: 'Agent'
  },
  {
    id: 'deliverable',
    label: 'Deliverable',
    body: 'Outline, draft and export to Word or PowerPoint arrive in Phase 5.'
  }
] as const

/** The agent and the deliverable share this pane as tabs. The deliverable may move to its own pane later. */
export interface AgentPaneProps {
  reading: Reading | null
  /** The page the Reading pane is on. */
  page: number
  /** A page citation in an answer was clicked. */
  onGoToPage: (page: number) => void
  collapsed: boolean
  onToggle: () => void
}

export function AgentPane({
  reading,
  page,
  onGoToPage,
  collapsed,
  onToggle
}: AgentPaneProps): React.JSX.Element {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('agent')

  if (collapsed) {
    // A thin rail: click anywhere on it to open the pane again.
    return (
      <button
        onClick={onToggle}
        title="Show agent pane"
        className="flex h-full w-full flex-col items-center gap-3 bg-neutral-50 pt-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:bg-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
      >
        <span className="text-sm">«</span>
        <span className="text-xs font-medium [writing-mode:vertical-rl]">Agent · Deliverable</span>
      </button>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-1 border-b border-neutral-200 px-2 pt-1.5 dark:border-neutral-800">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-t px-3 py-1.5 text-xs font-medium ${
              t.id === tab
                ? 'border-b-2 border-neutral-900 text-neutral-900 dark:border-neutral-100 dark:text-neutral-100'
                : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
            }`}
          >
            {t.label}
          </button>
        ))}
        <button
          onClick={onToggle}
          title="Hide agent pane"
          className="ml-auto self-center rounded px-2 py-0.5 text-sm text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-neutral-100"
        >
          »
        </button>
      </div>
      {tab === 'deliverable' ? (
        <Placeholder>{TABS[1].body}</Placeholder>
      ) : reading ? (
        <ChatPanel key={reading.id} reading={reading} page={page} onGoToPage={onGoToPage} />
      ) : (
        <Placeholder>Open a reading to chat about it with Claude or a local model.</Placeholder>
      )}
    </div>
  )
}

function Placeholder({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <p className="p-4 text-sm text-neutral-500 dark:text-neutral-400">{children}</p>
}
