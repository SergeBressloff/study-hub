import { useEffect, useState } from 'react'
import type { NoteFile, Reading } from '@shared/types'
import { PaneHeader } from '../workspace/PaneHeader'
import { buttonClass } from '../workspace/styles'
import { NoteEditor } from './NoteEditor'
import { useNote, type SaveStatus } from './useNote'
import { NewNoteDialog } from './NewNoteDialog'

export interface NotesPaneProps {
  reading: Reading | null
}

interface Opened {
  readingId: string
  readingNote: string | null
  current: string | null
  error: string | null
}

/** Opens (or creates) the reading's note. Errors, such as a missing notes folder, are returned. */
const openReadingNote = (readingId: string): Promise<Opened> =>
  window.api.invoke('notes:openForReading', readingId).then(
    (note) => ({ readingId, readingNote: note.relPath, current: note.relPath, error: null }),
    (e: Error) => ({ readingId, readingNote: null, current: null, error: e.message })
  )

/**
 * The open reading's note (created in "Reading notes/" the first time), with a picker for the
 * module's other notes. Notes are plain .md files in the module's notes folder.
 */
export function NotesPane({ reading }: NotesPaneProps): React.JSX.Element {
  const moduleId = reading?.moduleId ?? null
  // State is tagged with the reading or module it belongs to, and ignored once that changes.
  const [opened, setOpened] = useState<Opened | null>(null)
  const [listed, setListed] = useState<{ moduleId: string; files: NoteFile[] } | null>(null)
  const [creating, setCreating] = useState(false)
  const state = opened && opened.readingId === reading?.id ? opened : null
  const files = listed && listed.moduleId === moduleId ? listed.files : null
  const current = state?.current ?? null

  // Opening a reading opens its note.
  useEffect(() => {
    if (!reading) return
    let cancelled = false
    openReadingNote(reading.id).then((o) => !cancelled && setOpened(o))
    return () => {
      cancelled = true
    }
  }, [reading])

  // Watch the module's notes folder while it's open, and keep the list in step with it.
  useEffect(() => {
    if (!moduleId) return
    const list = (): void => {
      window.api.invoke('notes:list', moduleId).then((f) => setListed({ moduleId, files: f }))
    }
    window.api.invoke('notes:watch', moduleId).then(list)
    const stop = window.api.on('notes:changed', (changed) => changed === moduleId && list())
    return () => {
      stop()
      window.api.invoke('notes:watch', null)
    }
  }, [moduleId])

  // If the open note disappears (renamed or deleted in Obsidian), fall back to the reading note.
  // If that's the one that went, a fresh one is created. The renamed file stays in the list.
  useEffect(() => {
    if (!reading || !current || !files || files.some((f) => f.relPath === current)) return
    openReadingNote(reading.id).then(setOpened)
  }, [reading, current, files])

  if (!reading || !moduleId) {
    return (
      <div className="flex h-full flex-col">
        <PaneHeader title="Notes" />
        <p className="p-4 text-sm text-neutral-500 dark:text-neutral-400">
          Open a reading to take notes on it.
        </p>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <PaneHeader title="Notes">
        <select
          value={current ?? ''}
          onChange={(e) => state && setOpened({ ...state, current: e.target.value })}
          title="Open a note from this module"
          className="min-w-0 flex-1 truncate rounded bg-transparent px-1 py-0.5 text-sm text-neutral-800 outline-none hover:bg-neutral-100 dark:text-neutral-100 dark:hover:bg-neutral-800"
        >
          {(files ?? []).map((f) => (
            <option key={f.relPath} value={f.relPath}>
              {f.relPath === state?.readingNote
                ? `${f.name} (this reading)`
                : f.relPath.replace(/\.md$/i, '')}
            </option>
          ))}
        </select>
        <button
          onClick={() => setCreating(true)}
          title="New note in this module"
          className="rounded px-1.5 text-base leading-5 text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
        >
          +
        </button>
      </PaneHeader>
      {creating && (
        <NewNoteDialog
          onClose={() => setCreating(false)}
          onCreate={async (name) => {
            setCreating(false)
            const note = await window.api.invoke('notes:create', moduleId, name)
            // Update the list first, so the new note isn't taken for a missing one.
            const list = await window.api.invoke('notes:list', moduleId)
            setListed({ moduleId, files: list })
            if (state) setOpened({ ...state, current: note.relPath })
          }}
        />
      )}
      {state?.error && <p className="p-4 text-sm text-red-600 dark:text-red-400">{state.error}</p>}
      {current && <OpenNote key={current} moduleId={moduleId} relPath={current} />}
    </div>
  )
}

function OpenNote(props: { moduleId: string; relPath: string }): React.JSX.Element {
  const { doc, status, error, onChange, reload, keepMineAsCopy } = useNote(
    props.moduleId,
    props.relPath
  )
  const [copied, setCopied] = useState<string | null>(null)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {status === 'conflict' && (
        <div className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <span className="mr-auto">
            This note changed on disk. Your latest edits aren&apos;t saved.
          </span>
          <button className={buttonClass.secondary} onClick={reload}>
            Reload
          </button>
          <button
            className={buttonClass.primary}
            onClick={async () => {
              setCopied(await keepMineAsCopy())
            }}
          >
            Save mine as a copy
          </button>
        </div>
      )}
      {copied && status !== 'conflict' && (
        <p className="border-b border-neutral-200 px-3 py-1.5 text-xs text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
          Your edits were saved as “{copied.replace(/^.*\//, '')}”.
        </p>
      )}
      {error && <p className="px-3 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="min-h-0 flex-1 overflow-hidden">
        {doc && <NoteEditor doc={doc.text} version={doc.version} onChange={onChange} />}
      </div>
      <SaveIndicator status={status} />
    </div>
  )
}

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: 'Saved',
  unsaved: 'Editing…',
  saving: 'Saving…',
  conflict: 'Not saved'
}

function SaveIndicator({ status }: { status: SaveStatus }): React.JSX.Element {
  return (
    <div
      data-save-status={status}
      className="border-t border-neutral-200 px-3 py-1 text-right text-xs text-neutral-400 dark:border-neutral-800 dark:text-neutral-500"
    >
      {STATUS_TEXT[status]}
    </div>
  )
}
