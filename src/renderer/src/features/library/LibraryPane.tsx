import { useCallback, useEffect, useState } from 'react'
import type { Module, Reading, Settings } from '@shared/types'
import { groupByTerm } from './groupByTerm'

export interface LibraryPaneProps {
  openReadingId: string | null
  onOpenReading: (reading: Reading) => void
}

/** Sidebar: the notes folder, its modules (grouped by term) and each module's readings. */
export function LibraryPane({ openReadingId, onOpenReading }: LibraryPaneProps): React.JSX.Element {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [modules, setModules] = useState<Module[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)
  const [readings, setReadings] = useState<Record<string, Reading[]>>({})

  const refreshModules = useCallback(async () => {
    setModules(await window.api.invoke('modules:list'))
  }, [])

  useEffect(() => {
    window.api.invoke('settings:get').then(setSettings)
    window.api.invoke('modules:list').then(setModules)
  }, [])

  const loadReadings = async (moduleId: string): Promise<void> => {
    const list = await window.api.invoke('readings:list', moduleId)
    setReadings((r) => ({ ...r, [moduleId]: list }))
  }

  const toggle = (m: Module): void => {
    if (expanded === m.id) return setExpanded(null)
    setExpanded(m.id)
    loadReadings(m.id)
  }

  const chooseNotesRoot = async (): Promise<void> => {
    setSettings(await window.api.invoke('settings:chooseNotesRoot'))
    refreshModules()
  }

  const addFolder = async (): Promise<void> => {
    const m = await window.api.invoke('modules:addFolder')
    if (m) refreshModules()
  }

  const importInto = async (moduleId: string): Promise<void> => {
    const added = await window.api.invoke('readings:import', moduleId)
    if (added.length === 0) return
    await loadReadings(moduleId)
    onOpenReading(added[0])
  }

  const linkButton =
    'text-xs text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'

  return (
    <div className="flex h-full flex-col bg-neutral-50 dark:bg-neutral-900">
      <div className="border-b border-neutral-200 px-3 py-2 dark:border-neutral-800">
        <h2 className="text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
          Library
        </h2>
        {settings?.notesRoot ? (
          <button
            className={`${linkButton} block w-full truncate text-left`}
            onClick={chooseNotesRoot}
            title={settings.notesRoot}
          >
            {settings.notesRoot.split('/').slice(-2).join('/')} · change
          </button>
        ) : (
          <button
            onClick={chooseNotesRoot}
            className="mt-2 w-full rounded bg-neutral-900 px-2 py-1.5 text-sm text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
          >
            Choose notes folder…
          </button>
        )}
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto py-2">
        {settings?.notesRoot && modules.length === 0 && (
          <p className="px-3 text-sm text-neutral-500 dark:text-neutral-400">
            No “Term N/Module” folders found. Add a module folder below.
          </p>
        )}
        {groupByTerm(modules).map(([term, mods]) => (
          <section key={term} className="mb-2">
            <h3 className="px-3 py-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
              {term}
            </h3>
            {mods.map((m) => (
              <div key={m.id}>
                <button
                  onClick={() => toggle(m)}
                  className={`flex w-full items-center gap-1.5 px-3 py-1 text-left text-sm hover:bg-neutral-200 dark:hover:bg-neutral-800 ${
                    m.missing
                      ? 'text-neutral-400 line-through dark:text-neutral-600'
                      : 'text-neutral-800 dark:text-neutral-200'
                  }`}
                  title={m.missing ? `Folder not found: ${m.folderPath}` : m.folderPath}
                >
                  <span className="w-3 text-neutral-400 dark:text-neutral-500">
                    {expanded === m.id ? '▾' : '▸'}
                  </span>
                  <span className="truncate">{m.name}</span>
                </button>
                {expanded === m.id && (
                  <ul className="mb-1">
                    {(readings[m.id] ?? []).map((r) => (
                      <li key={r.id}>
                        <button
                          onClick={() => onOpenReading(r)}
                          className={`w-full truncate py-1 pr-3 pl-8 text-left text-sm hover:bg-neutral-200 dark:hover:bg-neutral-800 ${
                            r.id === openReadingId
                              ? 'bg-neutral-200 font-medium text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100'
                              : 'text-neutral-700 dark:text-neutral-300'
                          }`}
                          title={r.title}
                        >
                          {r.title}
                        </button>
                      </li>
                    ))}
                    <li>
                      <button
                        onClick={() => importInto(m.id)}
                        className={`${linkButton} py-1 pl-8`}
                      >
                        + Import PDF
                      </button>
                    </li>
                  </ul>
                )}
              </div>
            ))}
          </section>
        ))}
      </nav>

      {settings?.notesRoot && (
        <div className="border-t border-neutral-200 px-3 py-2 dark:border-neutral-800">
          <button onClick={addFolder} className={linkButton}>
            + Add module folder
          </button>
        </div>
      )}
    </div>
  )
}
