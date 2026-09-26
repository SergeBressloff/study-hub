import { useEffect, useState } from 'react'
import type { FolderCandidate, Module, Reading } from '@shared/types'
import { groupModules } from '@shared/modules'
import { Menu, type MenuItem } from '../workspace/Menu'
import { Modal } from '../workspace/Modal'
import { buttonClass } from '../workspace/styles'
import { ModuleDialog } from './ModuleDialog'
import { ImportDialog } from './ImportDialog'

export interface LibraryPaneProps {
  openReading: Reading | null
  onOpenReading: (reading: Reading | null) => void
  onOpenSettings: () => void
}

type Dialog =
  | { kind: 'new' }
  | { kind: 'edit'; module: Module }
  | { kind: 'import'; root: string; candidates: FolderCandidate[] }
  | { kind: 'delete'; module: Module; readings: number }

/** Sidebar: modules (grouped), each module's readings, and adding, editing and importing modules. */
export function LibraryPane({
  openReading,
  onOpenReading,
  onOpenSettings
}: LibraryPaneProps): React.JSX.Element {
  const [modules, setModules] = useState<Module[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)
  const [readings, setReadings] = useState<Record<string, Reading[]>>({})
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; items: MenuItem[] } | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)

  useEffect(() => {
    window.api.invoke('modules:list').then(setModules)
  }, [])

  const refresh = async (): Promise<void> => setModules(await window.api.invoke('modules:list'))
  const groups = [...new Set(modules.map((m) => m.group).filter((g): g is string => !!g))]

  const loadReadings = async (moduleId: string): Promise<void> => {
    const list = await window.api.invoke('readings:list', moduleId)
    setReadings((r) => ({ ...r, [moduleId]: list }))
  }

  const toggle = (m: Module): void => {
    if (expanded === m.id) return setExpanded(null)
    setExpanded(m.id)
    loadReadings(m.id)
  }

  const importInto = async (moduleId: string): Promise<void> => {
    const added = await window.api.invoke('readings:import', moduleId)
    if (added.length === 0) return
    setExpanded(moduleId)
    await loadReadings(moduleId)
    onOpenReading(added[0])
  }

  const startImport = async (): Promise<void> => {
    const root = await window.api.invoke(
      'modules:pickFolder',
      'Choose a folder to import modules from'
    )
    if (!root) return
    const candidates = await window.api.invoke('modules:scanFolder', root)
    setDialog({ kind: 'import', root, candidates })
  }

  const addMenu = (e: React.MouseEvent): void => {
    const box = e.currentTarget.getBoundingClientRect()
    setMenu({
      at: { x: box.left, y: box.bottom + 4 },
      items: [
        { label: 'New module…', onSelect: () => setDialog({ kind: 'new' }) },
        { label: 'Import from folders…', onSelect: startImport }
      ]
    })
  }

  const moduleMenu = (m: Module, at: { x: number; y: number }): void => {
    setMenu({
      at,
      items: [
        { label: 'Edit…', onSelect: () => setDialog({ kind: 'edit', module: m }) },
        { label: 'Import PDF…', onSelect: () => importInto(m.id) },
        {
          label: 'Delete…',
          danger: true,
          onSelect: async () => {
            const count = (await window.api.invoke('readings:list', m.id)).length
            setDialog({ kind: 'delete', module: m, readings: count })
          }
        }
      ]
    })
  }

  const deleteModule = async (m: Module): Promise<void> => {
    await window.api.invoke('modules:delete', m.id)
    if (openReading?.moduleId === m.id) onOpenReading(null)
    setDialog(null)
    refresh()
  }

  const linkButton =
    'text-xs text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
  const grouped = groupModules(modules)

  return (
    <div className="flex h-full flex-col bg-neutral-50 dark:bg-neutral-900">
      <div className="flex items-center border-b border-neutral-200 px-3 py-2 dark:border-neutral-800">
        <h2 className="text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
          Library
        </h2>
        <button
          onClick={addMenu}
          title="Add modules"
          className="ml-auto rounded px-1.5 text-base leading-5 text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
        >
          +
        </button>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto py-2">
        {modules.length === 0 && (
          <div className="space-y-2 px-3 text-sm text-neutral-500 dark:text-neutral-400">
            <p>No modules yet.</p>
            <button
              className={`${buttonClass.primary} w-full`}
              onClick={() => setDialog({ kind: 'new' })}
            >
              New module…
            </button>
            <button className={`${buttonClass.secondary} w-full`} onClick={startImport}>
              Import from folders…
            </button>
          </div>
        )}
        {grouped.map(([group, mods]) => (
          <section key={group ?? ''} className="mb-2">
            {(group !== null || grouped.length > 1) && (
              <h3 className="px-3 py-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {group ?? 'Ungrouped'}
              </h3>
            )}
            {mods.map((m) => (
              <div key={m.id}>
                <div
                  className="group flex items-center hover:bg-neutral-200 dark:hover:bg-neutral-800"
                  onContextMenu={(e) => {
                    e.preventDefault()
                    moduleMenu(m, { x: e.clientX, y: e.clientY })
                  }}
                >
                  <button
                    onClick={() => toggle(m)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 py-1 pl-3 text-left text-sm text-neutral-800 dark:text-neutral-200"
                    title={
                      m.missing
                        ? `Notes folder not found: ${m.notesFolder}`
                        : (m.notesFolder ?? 'Notes: Documents/Study Hub/Notes')
                    }
                  >
                    <span className="w-3 shrink-0 text-neutral-400 dark:text-neutral-500">
                      {expanded === m.id ? '▾' : '▸'}
                    </span>
                    <span className="truncate">{m.name}</span>
                    {m.missing && <span className="text-amber-600 dark:text-amber-400">⚠</span>}
                    {m.localOnly && (
                      <span
                        title="Local models only: never sent to Claude"
                        className="shrink-0 rounded bg-neutral-200 px-1 text-[10px] leading-4 text-neutral-600 dark:bg-neutral-700 dark:text-neutral-300"
                      >
                        local
                      </span>
                    )}
                  </button>
                  <button
                    title="Module options"
                    onClick={(e) => {
                      const box = e.currentTarget.getBoundingClientRect()
                      moduleMenu(m, { x: box.left, y: box.bottom })
                    }}
                    className="invisible px-2 text-neutral-500 group-hover:visible hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                  >
                    ⋯
                  </button>
                </div>
                {expanded === m.id && (
                  <ul className="mb-1">
                    {(readings[m.id] ?? []).map((r) => (
                      <li key={r.id}>
                        <button
                          onClick={() => onOpenReading(r)}
                          className={`w-full truncate py-1 pr-3 pl-8 text-left text-sm hover:bg-neutral-200 dark:hover:bg-neutral-800 ${
                            r.id === openReading?.id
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

      <div className="border-t border-neutral-200 px-2 py-1.5 dark:border-neutral-800">
        <button
          onClick={onOpenSettings}
          title="Settings (⌘,)"
          className="flex items-center gap-1.5 rounded px-1.5 py-1 text-xs text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
        >
          <span className="text-sm leading-none">⚙︎</span> Settings
        </button>
      </div>

      {menu && <Menu at={menu.at} items={menu.items} onClose={() => setMenu(null)} />}

      {(dialog?.kind === 'new' || dialog?.kind === 'edit') && (
        <ModuleDialog
          module={dialog.kind === 'edit' ? dialog.module : undefined}
          groups={groups}
          onClose={() => setDialog(null)}
          onSave={async (values) => {
            if (dialog.kind === 'edit')
              await window.api.invoke('modules:update', dialog.module.id, values)
            else await window.api.invoke('modules:create', values)
            setDialog(null)
            refresh()
          }}
        />
      )}

      {dialog?.kind === 'import' && (
        <ImportDialog
          root={dialog.root}
          candidates={dialog.candidates}
          groups={groups}
          onClose={() => setDialog(null)}
          onImport={async (folders, link) => {
            await window.api.invoke('modules:import', dialog.root, folders, link)
            setDialog(null)
            refresh()
          }}
        />
      )}

      {dialog?.kind === 'delete' && (
        <Modal
          title={`Delete “${dialog.module.name}”?`}
          onClose={() => setDialog(null)}
          footer={
            <>
              <button className={buttonClass.secondary} onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button className={buttonClass.danger} onClick={() => deleteModule(dialog.module)}>
                Delete
              </button>
            </>
          }
        >
          <p>
            {dialog.readings === 0
              ? 'This module has no readings.'
              : `Its ${dialog.readings} reading${dialog.readings === 1 ? '' : 's'}, their highlights and the PDF copies in your Study Hub Library will be deleted.`}
          </p>
          {dialog.module.notesFolder && (
            <p className="mt-2 text-neutral-500 dark:text-neutral-400">
              The linked folder and your notes in it are not touched.
            </p>
          )}
        </Modal>
      )}
    </div>
  )
}
