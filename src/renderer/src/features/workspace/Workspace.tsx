import { useCallback, useEffect, useState } from 'react'
import { Group, Panel, Separator, useDefaultLayout, usePanelRef } from 'react-resizable-panels'
import type { Reading } from '@shared/types'
import { LibraryPane } from '../library/LibraryPane'
import { ReadingPane } from '../pdf/ReadingPane'
import { NotesPane } from '../notes/NotesPane'
import { saveAllNotes } from '../notes/useNote'
import { AgentPane } from '../agent/AgentPane'
import { SettingsDialog } from '../settings/SettingsDialog'

/**
 * The main window: Library | Reading | Notes | Agent, side by side in resizable panes.
 * Pane sizes are saved in localStorage, so the layout comes back the way you left it.
 */
export function Workspace(): React.JSX.Element {
  const [reading, setReading] = useState<Reading | null>(null)
  // The page the Reading pane is on, sent with each question to the agent.
  const [page, setPage] = useState(1)
  // A page the agent pane asked the Reading pane to go to (a clicked citation). `at` makes a
  // second click on the same page go there again.
  const [jump, setJump] = useState<{ page: number; at: number } | null>(null)
  const goToPage = useCallback((p: number) => setJump({ page: p, at: Date.now() }), [])
  const openReading = (r: Reading | null): void => {
    setReading(r)
    setJump(null)
  }

  // Before the window closes (or ⌘Q), save note edits still waiting for their autosave.
  useEffect(
    () =>
      window.api.on('app:beforeClose', () => {
        saveAllNotes().finally(() => window.api.invoke('app:readyToClose'))
      }),
    []
  )
  // ⌘, opens Settings, as in other Mac apps.
  const [settingsOpen, setSettingsOpen] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.metaKey && e.key === ',') {
        e.preventDefault()
        setSettingsOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const layout = useDefaultLayout({ id: 'workspace', storage: localStorage })
  // The agent pane collapses to a thin rail. Its state follows the panel, so dragging it
  // closed works too.
  const agentRef = usePanelRef()
  const [agentCollapsed, setAgentCollapsed] = useState(false)

  return (
    <>
      <Group
        orientation="horizontal"
        className="h-full"
        defaultLayout={layout.defaultLayout}
        onLayoutChanged={layout.onLayoutChanged}
      >
        <Panel id="library" defaultSize="16" minSize={180}>
          <LibraryPane
            openReading={reading}
            onOpenReading={openReading}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </Panel>
        <PaneSeparator />
        <Panel id="reading" defaultSize="44" minSize={320}>
          <ReadingPane reading={reading} onPageChange={setPage} goTo={jump} />
        </Panel>
        <PaneSeparator />
        <Panel id="notes" defaultSize="22" minSize={200}>
          <NotesPane reading={reading} />
        </Panel>
        <PaneSeparator />
        <Panel
          id="agent"
          defaultSize="18"
          minSize={200}
          collapsible
          collapsedSize={36}
          panelRef={agentRef}
          onResize={() => setAgentCollapsed(agentRef.current?.isCollapsed() ?? false)}
        >
          <AgentPane
            reading={reading}
            page={page}
            onGoToPage={goToPage}
            collapsed={agentCollapsed}
            onToggle={() =>
              agentRef.current?.isCollapsed()
                ? agentRef.current.expand()
                : agentRef.current?.collapse()
            }
          />
        </Panel>
      </Group>
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </>
  )
}

function PaneSeparator(): React.JSX.Element {
  return (
    <Separator className="w-px bg-neutral-200 transition-colors hover:bg-sky-500 data-[separator=active]:bg-sky-500 dark:bg-neutral-800 dark:hover:bg-sky-500" />
  )
}
