import type { Reading } from '@shared/types'
import { PaneHeader } from '../workspace/PaneHeader'
import { ChatPanel } from './ChatPanel'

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
  if (collapsed) {
    // A thin rail: click anywhere on it to open the pane again.
    return (
      <button
        onClick={onToggle}
        title="Show agent pane"
        className="flex h-full w-full flex-col items-center gap-3 bg-neutral-50 pt-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:bg-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
      >
        <span className="text-sm">«</span>
        <span className="text-xs font-medium [writing-mode:vertical-rl]">Agent</span>
      </button>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <PaneHeader title="Agent">
        <button
          onClick={onToggle}
          title="Hide agent pane"
          className="ml-auto rounded px-2 py-0.5 text-sm text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-neutral-100"
        >
          »
        </button>
      </PaneHeader>
      {reading ? (
        <ChatPanel key={reading.id} reading={reading} page={page} onGoToPage={onGoToPage} />
      ) : (
        <p className="p-4 text-sm text-neutral-500 dark:text-neutral-400">
          Open a reading to chat about it with Claude or a local model.
        </p>
      )}
    </div>
  )
}
