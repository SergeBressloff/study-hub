import { useCallback, useEffect, useRef, useState } from 'react'

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'conflict'

export interface NoteApi {
  /** The text to show. `version` goes up each time it's (re)loaded from disk. */
  doc: { text: string; version: number } | null
  status: SaveStatus
  error: string | null
  onChange: (text: string) => void
  /** Conflict: drop unsaved edits and load the version on disk. */
  reload: () => Promise<void>
  /** Conflict: save unsaved edits as "<name> (my copy).md", then load the version on disk. */
  keepMineAsCopy: () => Promise<string>
}

const SAVE_DELAY_MS = 600

/** "Save now" for every open note, so edits typed just before closing the window aren't lost. */
const openNotes = new Set<() => Promise<void>>()

/** Saves every open note's pending edits straight away. */
export function saveAllNotes(): Promise<void> {
  return Promise.all([...openNotes].map((saveNow) => saveNow())).then(() => undefined)
}

/**
 * Loads one note and saves edits automatically. A change made on disk (e.g. in Obsidian) is
 * loaded straight away if there are no unsaved edits. Otherwise saving stops and the status
 * becomes `conflict`, because the app never overwrites a file that changed since it was loaded.
 */
export function useNote(moduleId: string, relPath: string): NoteApi {
  const [doc, setDoc] = useState<NoteApi['doc']>(null)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [error, setError] = useState<string | null>(null)
  const text = useRef('')
  const mtime = useRef(0)
  const dirty = useRef(false)
  const conflict = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Saves and disk checks run one at a time, so each one sees the mtime the last one left.
  const queue = useRef<Promise<void>>(Promise.resolve())
  const enqueue = useCallback(
    (job: () => Promise<void>): Promise<void> =>
      (queue.current = queue.current.then(job).catch((e: Error) => setError(e.message))),
    []
  )

  const load = useCallback(async () => {
    const note = await window.api.invoke('notes:read', moduleId, relPath)
    text.current = note.content
    mtime.current = note.mtimeMs
    dirty.current = false
    conflict.current = false
    setDoc((d) => ({ text: note.content, version: (d?.version ?? 0) + 1 }))
    setStatus('saved')
    setError(null)
  }, [moduleId, relPath])

  const save = useCallback(async () => {
    if (!dirty.current || conflict.current) return
    const content = text.current
    setStatus('saving')
    const res = await window.api.invoke('notes:write', moduleId, relPath, content, mtime.current)
    if (!res.ok) {
      conflict.current = true
      setStatus('conflict')
      return
    }
    mtime.current = res.mtimeMs
    if (text.current === content) {
      dirty.current = false
      setStatus('saved')
    } else {
      setStatus('unsaved')
    }
  }, [moduleId, relPath])

  // Load on open. On close, save anything still waiting. (Use one hook instance per note.)
  useEffect(() => {
    enqueue(load)
    const saveNow = (): Promise<void> => {
      clearTimeout(timer.current)
      return enqueue(save)
    }
    openNotes.add(saveNow)
    return () => {
      openNotes.delete(saveNow)
      saveNow()
    }
  }, [load, save, enqueue])

  // React to changes on disk. Our own saves show up here too, and are skipped by their mtime.
  useEffect(
    () =>
      window.api.on('notes:changed', (changedModule, changedPath) => {
        if (changedModule !== moduleId || changedPath !== relPath) return
        enqueue(async () => {
          const onDisk = await window.api.invoke('notes:read', moduleId, relPath).catch(() => null)
          if (!onDisk || onDisk.mtimeMs === mtime.current) return
          if (dirty.current) {
            conflict.current = true
            setStatus('conflict')
          } else {
            await load()
          }
        })
      }),
    [moduleId, relPath, load, enqueue]
  )

  const onChange = useCallback(
    (next: string) => {
      text.current = next
      dirty.current = true
      if (conflict.current) return
      setStatus('unsaved')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => enqueue(save), SAVE_DELAY_MS)
    },
    [save, enqueue]
  )

  const reload = useCallback(() => enqueue(load), [load, enqueue])

  const keepMineAsCopy = useCallback(async () => {
    const copy = await window.api.invoke('notes:saveCopy', moduleId, relPath, text.current)
    await enqueue(load)
    return copy.relPath
  }, [moduleId, relPath, load, enqueue])

  return { doc, status, error, onChange, reload, keepMineAsCopy }
}
