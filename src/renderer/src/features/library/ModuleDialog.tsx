import { useState } from 'react'
import type { Module } from '@shared/types'
import { Modal } from '../workspace/Modal'
import { buttonClass, inputClass } from '../workspace/styles'

export interface ModuleDialogProps {
  /** The module to edit, or undefined to create a new one. */
  module?: Module
  /** Existing group names, offered as suggestions. */
  groups: string[]
  onSave: (values: {
    name: string
    group: string | null
    notesFolder: string | null
    localOnly: boolean
  }) => void
  onClose: () => void
}

/** Create a module, or rename it, change its group and link or unlink its notes folder. */
export function ModuleDialog({
  module,
  groups,
  onSave,
  onClose
}: ModuleDialogProps): React.JSX.Element {
  const [name, setName] = useState(module?.name ?? '')
  const [group, setGroup] = useState(module?.group ?? '')
  const [notesFolder, setNotesFolder] = useState(module?.notesFolder ?? null)
  const [localOnly, setLocalOnly] = useState(module?.localOnly ?? false)

  const chooseFolder = async (): Promise<void> => {
    const folder = await window.api.invoke(
      'modules:pickFolder',
      'Choose a folder for this module’s notes'
    )
    if (folder) setNotesFolder(folder)
  }

  const save = (): void => {
    if (name.trim())
      onSave({ name: name.trim(), group: group.trim() || null, notesFolder, localOnly })
  }

  return (
    <Modal
      title={module ? 'Edit module' : 'New module'}
      onClose={onClose}
      footer={
        <>
          <button className={buttonClass.secondary} onClick={onClose}>
            Cancel
          </button>
          <button className={buttonClass.primary} disabled={!name.trim()} onClick={save}>
            {module ? 'Save' : 'Create'}
          </button>
        </>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs text-neutral-500 dark:text-neutral-400">Name</span>
          <input
            autoFocus
            className={`${inputClass} w-full`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Public Policy"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-neutral-500 dark:text-neutral-400">
            Group (optional)
          </span>
          <input
            className={`${inputClass} w-full`}
            list="module-groups"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            placeholder="e.g. Term 3"
          />
          <datalist id="module-groups">
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </label>
        <div>
          <span className="mb-1 block text-xs text-neutral-500 dark:text-neutral-400">
            Notes folder
          </span>
          <p
            className="mb-2 truncate text-left text-sm [direction:rtl]"
            title={notesFolder ?? undefined}
          >
            {notesFolder ? (
              <bdi>{notesFolder}</bdi>
            ) : (
              <bdi className="text-neutral-500 dark:text-neutral-400">
                Default: Documents/Study Hub/Notes/{name.trim() || '<name>'}
              </bdi>
            )}
          </p>
          <div className="flex gap-2">
            <button type="button" className={buttonClass.secondary} onClick={chooseFolder}>
              {notesFolder ? 'Change folder…' : 'Link a folder…'}
            </button>
            {notesFolder && (
              <button
                type="button"
                className={buttonClass.secondary}
                onClick={() => setNotesFolder(null)}
              >
                Unlink
              </button>
            )}
          </div>
        </div>
        <label className="flex items-start gap-2 pt-1">
          <input
            type="checkbox"
            checked={localOnly}
            onChange={(e) => setLocalOnly(e.target.checked)}
            className="mt-0.5 accent-neutral-900 dark:accent-neutral-100"
          />
          <span>
            Local models only
            <span className="block text-xs text-neutral-500 dark:text-neutral-400">
              This module’s readings and notes are never sent to Claude.
            </span>
          </span>
        </label>
      </form>
    </Modal>
  )
}
