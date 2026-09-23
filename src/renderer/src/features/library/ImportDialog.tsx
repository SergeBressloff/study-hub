import { useState } from 'react'
import type { FolderCandidate, FolderImport } from '@shared/types'
import { Modal } from '../workspace/Modal'
import { buttonClass, inputClass } from '../workspace/styles'

export interface ImportDialogProps {
  /** The folder being imported from, e.g. the Obsidian vault. */
  root: string
  candidates: FolderCandidate[]
  groups: string[]
  onImport: (folders: FolderImport[], link: boolean) => void
  onClose: () => void
}

/**
 * A checklist of the folders inside `root`. Each ticked folder becomes a module, with its
 * parent folder's name pre-filled as the group. Any folder at either level can be picked.
 */
export function ImportDialog({
  root,
  candidates,
  groups,
  onImport,
  onClose
}: ImportDialogProps): React.JSX.Element {
  const [picked, setPicked] = useState<Map<string, FolderImport>>(new Map())
  const [link, setLink] = useState(true)

  const toggle = (c: FolderCandidate): void => {
    const next = new Map(picked)
    if (next.has(c.relPath)) next.delete(c.relPath)
    else next.set(c.relPath, { relPath: c.relPath, name: c.name, group: c.suggestedGroup })
    setPicked(next)
  }

  const setGroup = (relPath: string, group: string): void => {
    const next = new Map(picked)
    next.set(relPath, { ...next.get(relPath)!, group: group || null })
    setPicked(next)
  }

  return (
    <Modal
      title="Import modules from folders"
      onClose={onClose}
      width={560}
      footer={
        <>
          <button className={buttonClass.secondary} onClick={onClose}>
            Cancel
          </button>
          <button
            className={buttonClass.primary}
            disabled={picked.size === 0}
            onClick={() => onImport([...picked.values()], link)}
          >
            Import {picked.size || ''}
          </button>
        </>
      }
    >
      <p
        className="mb-3 truncate text-left text-xs text-neutral-500 [direction:rtl] dark:text-neutral-400"
        title={root}
      >
        <bdi>From {root}</bdi>
      </p>
      {candidates.length === 0 ? (
        <p className="text-neutral-500 dark:text-neutral-400">This folder has no subfolders.</p>
      ) : (
        <ul className="mb-3 space-y-0.5">
          {candidates.map((c) => {
            const row = picked.get(c.relPath)
            return (
              <li
                key={c.relPath}
                className="flex h-8 items-center gap-2"
                style={{ paddingLeft: (c.depth - 1) * 20 }}
              >
                <label
                  className={`flex min-w-0 flex-1 items-center gap-2 ${c.imported ? 'text-neutral-400 dark:text-neutral-500' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={c.imported || !!row}
                    disabled={c.imported}
                    onChange={() => toggle(c)}
                  />
                  <span className="truncate">{c.name}</span>
                  {c.imported && <span className="shrink-0 text-xs">already added</span>}
                </label>
                {row && (
                  <input
                    className={`${inputClass} w-40 shrink-0 py-1`}
                    list="import-groups"
                    value={row.group ?? ''}
                    onChange={(e) => setGroup(c.relPath, e.target.value)}
                    placeholder="No group"
                    aria-label={`Group for ${c.name}`}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
      <datalist id="import-groups">
        {groups.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
      <label className="flex items-start gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-700">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={link}
          onChange={(e) => setLink(e.target.checked)}
        />
        <span>
          Keep each module’s notes in its folder
          <span className="block text-xs text-neutral-500 dark:text-neutral-400">
            Untick to copy the names only. Notes then go to Documents/Study Hub/Notes.
          </span>
        </span>
      </label>
    </Modal>
  )
}
