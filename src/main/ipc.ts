import { BrowserWindow, dialog, ipcMain } from 'electron'
import type { DatabaseSync } from 'node:sqlite'
import type { IpcChannel, IpcContract } from '@shared/ipc'
import type { Settings } from '@shared/types'
import * as repo from './db/repo'
import { importPdfs, readReadingFile } from './library'
import { addManualModule, scanModules } from './vault'

type Handlers = {
  [C in IpcChannel]: (
    ...args: Parameters<IpcContract[C]>
  ) => ReturnType<IpcContract[C]> | Promise<ReturnType<IpcContract[C]>>
}

/** Wires every channel in `IpcContract` to its implementation. */
export function registerIpc(db: DatabaseSync, libraryDir: string): void {
  const settings = (): Settings => ({ notesRoot: repo.getSetting(db, 'notesRoot') })
  const window = (): BrowserWindow | undefined => BrowserWindow.getFocusedWindow() ?? undefined

  const pickFolder = async (title: string): Promise<string | null> => {
    const opts: Electron.OpenDialogOptions = { title, properties: ['openDirectory'] }
    const w = window()
    const res = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts)
    return res.canceled ? null : res.filePaths[0]
  }

  const handlers: Handlers = {
    'settings:get': settings,
    'settings:chooseNotesRoot': async () => {
      const folder = await pickFolder('Choose your notes folder (e.g. your Obsidian vault)')
      if (folder) repo.setSetting(db, 'notesRoot', folder)
      return settings()
    },

    'modules:list': () => scanModules(db, settings().notesRoot),
    'modules:addFolder': async () => {
      const folder = await pickFolder('Choose a module folder')
      return folder ? addManualModule(db, folder) : null
    },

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
