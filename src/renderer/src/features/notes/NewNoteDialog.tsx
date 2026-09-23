import { useState } from 'react'
import { Modal } from '../workspace/Modal'
import { buttonClass, inputClass } from '../workspace/styles'

export interface NewNoteDialogProps {
  onCreate: (name: string) => void
  onClose: () => void
}

/** Asks for a new note's name. The note goes at the top of the module's notes folder. */
export function NewNoteDialog({ onCreate, onClose }: NewNoteDialogProps): React.JSX.Element {
  const [name, setName] = useState('')
  const create = (): void => {
    if (name.trim()) onCreate(name.trim())
  }

  return (
    <Modal
      title="New note"
      onClose={onClose}
      footer={
        <>
          <button className={buttonClass.secondary} onClick={onClose}>
            Cancel
          </button>
          <button className={buttonClass.primary} disabled={!name.trim()} onClick={create}>
            Create
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          create()
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs text-neutral-500 dark:text-neutral-400">Name</span>
          <input
            autoFocus
            className={`${inputClass} w-full`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Essay ideas"
          />
        </label>
      </form>
    </Modal>
  )
}
