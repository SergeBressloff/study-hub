import { BrowserWindow, dialog, ipcMain } from 'electron'
import type { DatabaseSync } from 'node:sqlite'
import type { IpcChannel, IpcContract, IpcEvent, IpcEvents } from '@shared/ipc'
import * as repo from './db/repo'
import { importPdfs, readReadingFile } from './library'
import * as modules from './modules'
import * as notes from './notes'
import { readyToClose } from './closeGuard'
import { devPickedFolder } from './devHooks'

type Handlers = {
  [C in IpcChannel]: (
    ...args: Parameters<IpcContract[C]>
  ) => ReturnType<IpcContract[C]> | Promise<ReturnType<IpcContract[C]>>
}

/** Sends an event to every window. */
function emit<E extends IpcEvent>(event: E, ...args: Parameters<IpcEvents[E]>): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(event, ...args)
}

export interface AppFolders {
  /** Where imported PDFs are copied. */
  libraryDir: string
  /** Where unlinked modules keep their notes, one folder per module. */
  notesRoot: string
}

/** Wires every channel in `IpcContract` to its implementation. */
export function registerIpc(db: DatabaseSync, { libraryDir, notesRoot }: AppFolders): void {
  const window = (): BrowserWindow | undefined => BrowserWindow.getFocusedWindow() ?? undefined

  const notesDir = (moduleId: string): string => {
    const mod = repo.getModule(db, moduleId)
    if (!mod) throw new Error(`No module with id ${moduleId}`)
    return notes.notesDirFor(mod, notesRoot)
  }
  let stopWatching = (): void => {}

  const pickFolder = async (title: string): Promise<string | null> => {
    const preset = devPickedFolder()
    if (preset) return preset
    const opts: Electron.OpenDialogOptions = {
      title,
      message: title,
      properties: ['openDirectory', 'createDirectory']
    }
    const w = window()
    const res = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts)
    return res.canceled ? null : res.filePaths[0]
  }

  const handlers: Handlers = {
    'modules:list': () => modules.listModules(db),
    'modules:create': (input) => ({ ...repo.createModule(db, input), missing: false }),
    'modules:update': (id, patch) => {
      const before = repo.getModule(db, id)
      const after = repo.updateModule(db, id, patch)
      if (before && !before.notesFolder && !after.notesFolder && before.name !== after.name) {
        notes.renameDefaultNotesFolder(notesRoot, before.name, after.name)
      }
      return modules.listModules(db).find((m) => m.id === id)!
    },
    'modules:delete': (id) => modules.deleteModule(db, libraryDir, id),
    'modules:pickFolder': pickFolder,
    'modules:scanFolder': (root) => modules.scanFolder(db, root),
    'modules:import': (root, folders, link) => modules.importFolders(db, root, folders, link),

    'readings:list': (moduleId) => repo.listReadings(db, moduleId),
    'readings:import': async (moduleId) => {
      const opts: Electron.OpenDialogOptions = {
        title: 'Import readings',
        properties: ['openFile', 'multiSelections'],
        filters: [{ name: 'PDF', extensions: ['pdf'] }]
      }
      const w = window()
      const res = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts)
      return res.canceled ? [] : importPdfs(db, libraryDir, moduleId, res.filePaths)
    },
    'readings:readFile': (readingId) => readReadingFile(db, libraryDir, readingId),
    'readings:setLastPage': (readingId, page) => repo.setLastPage(db, readingId, page),

    'highlights:list': (readingId) => repo.listHighlights(db, readingId),
    'highlights:create': (input) => repo.createHighlight(db, input),
    'highlights:update': (id, patch) => repo.updateHighlight(db, id, patch),
    'highlights:delete': (id) => repo.deleteHighlight(db, id),

    'notes:list': (moduleId) => notes.listNotes(notesDir(moduleId)),
    'notes:read': (moduleId, relPath) => notes.readNote(notesDir(moduleId), relPath),
    'notes:write': (moduleId, relPath, content, baseMtimeMs) =>
      notes.writeNote(notesDir(moduleId), relPath, content, baseMtimeMs),
    'notes:saveCopy': (moduleId, relPath, content) =>
      notes.saveCopy(notesDir(moduleId), relPath, content),
    'notes:create': (moduleId, name) => notes.createNote(notesDir(moduleId), name),
    'notes:openForReading': (readingId) => {
      const reading = repo.getReading(db, readingId)
      if (!reading) throw new Error(`No reading with id ${readingId}`)
      return notes.openReadingNote(db, notesDir(reading.moduleId), reading)
    },
    'notes:watch': (moduleId) => {
      stopWatching()
      stopWatching = moduleId
        ? notes.watchNotes(notesDir(moduleId), (relPath) =>
            emit('notes:changed', moduleId, relPath)
          )
        : () => {}
    },

    'app:readyToClose': readyToClose
  }

  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, ...args) => (handler as (...a: unknown[]) => unknown)(...args))
  }
}
