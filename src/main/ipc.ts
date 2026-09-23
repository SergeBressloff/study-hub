import { BrowserWindow, dialog, ipcMain } from 'electron'
import type { DatabaseSync } from 'node:sqlite'
import type { IpcChannel, IpcContract } from '@shared/ipc'
import * as repo from './db/repo'
import { importPdfs, readReadingFile } from './library'
import * as modules from './modules'
import { devPickedFolder } from './devHooks'

type Handlers = {
  [C in IpcChannel]: (
    ...args: Parameters<IpcContract[C]>
  ) => ReturnType<IpcContract[C]> | Promise<ReturnType<IpcContract[C]>>
}

/** Wires every channel in `IpcContract` to its implementation. */
export function registerIpc(db: DatabaseSync, libraryDir: string): void {
  const window = (): BrowserWindow | undefined => BrowserWindow.getFocusedWindow() ?? undefined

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
      repo.updateModule(db, id, patch)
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
    'highlights:delete': (id) => repo.deleteHighlight(db, id)
  }

  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, ...args) => (handler as (...a: unknown[]) => unknown)(...args))
  }
}
