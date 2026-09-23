import { app, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { openDatabase } from './db/schema'
import { registerIpc } from './ipc'
import { applyUserDataOverride, loadFixture, runScreenshotHooks, usesTestProfile } from './devHooks'
import { moveLibrary } from './library'
import { guardClose } from './closeGuard'

applyUserDataOverride()

function createWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    show: false,
    autoHideMenuBar: true,
    title: 'Study Hub',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  // Pending note edits are saved before the window closes.
  guardClose(mainWindow)

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // Links to websites open in the default browser, not inside the app.
  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // In dev, load the Vite dev server (hot reload). Otherwise load the built files.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return mainWindow
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.studyhub.app')

  // F12 opens DevTools in dev. Cmd+R reload is disabled in production.
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // The database lives in ~/Library/Application Support/study-hub/. Imported PDFs are
  // copied to ~/Documents/Study Hub/Library/, where you can browse them in Finder.
  // Test profiles (/check-ui) keep their library inside the profile instead.
  const userData = app.getPath('userData')
  const legacyLibrary = join(userData, 'library')
  const libraryDir = usesTestProfile()
    ? legacyLibrary
    : join(app.getPath('documents'), 'Study Hub', 'Library')
  if (libraryDir !== legacyLibrary) moveLibrary(legacyLibrary, libraryDir)
  // Unlinked modules keep their notes in ~/Documents/Study Hub/Notes/<Module>/.
  const notesRoot = usesTestProfile()
    ? join(userData, 'notes')
    : join(app.getPath('documents'), 'Study Hub', 'Notes')
  const db = openDatabase(join(userData, 'studyhub.db'))
  registerIpc(db, { libraryDir, notesRoot })
  loadFixture(db, libraryDir)

  runScreenshotHooks(createWindow())

  app.on('activate', function () {
    // On macOS, clicking the dock icon with no windows open creates a new one.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS, where apps usually stay open until Cmd+Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
