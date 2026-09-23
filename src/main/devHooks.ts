import { app, BrowserWindow, nativeTheme } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import * as repo from './db/repo'
import { importPdfs } from './library'
import { scanModules } from './vault'

// Dev-only switches, used by the /check-ui skill to run the app against a throwaway
// profile and screenshot it. All of them are ignored in the packaged app.
//
//   STUDYHUB_USER_DATA=<dir>   use this folder for the database and library instead of the real one
//   STUDYHUB_FIXTURE=<json>    { "notesRoot": "...", "pdfs": [{ "module": "Term 3/Law", "path": "..." }] }
//   STUDYHUB_EVAL=<js file>    run this script in the page after it loads (it may return a promise)
//   STUDYHUB_THEME=light|dark  force a colour scheme (default: follow macOS)
//   STUDYHUB_SCREENSHOT=<png>  save a screenshot after the script finishes, then quit

const env = (name: string): string | undefined => (app.isPackaged ? undefined : process.env[name])

/** True when running against a /check-ui test profile rather than the real one. */
export const usesTestProfile = (): boolean => Boolean(env('STUDYHUB_USER_DATA'))

/** Must run before the app is ready. */
export function applyUserDataOverride(): void {
  const dir = env('STUDYHUB_USER_DATA')
  if (dir) app.setPath('userData', dir)
  const theme = env('STUDYHUB_THEME')
  if (theme === 'light' || theme === 'dark') nativeTheme.themeSource = theme
}

interface Fixture {
  notesRoot: string
  pdfs?: { module: string; path: string }[]
}

export function loadFixture(db: DatabaseSync, libraryDir: string): void {
  const file = env('STUDYHUB_FIXTURE')
  if (!file) return
  const fixture = JSON.parse(readFileSync(file, 'utf8')) as Fixture
  repo.setSetting(db, 'notesRoot', fixture.notesRoot)
  const modules = scanModules(db, fixture.notesRoot)
  for (const pdf of fixture.pdfs ?? []) {
    const mod = modules.find((m) => m.folderPath === join(fixture.notesRoot, pdf.module))
    if (mod && repo.listReadings(db, mod.id).length === 0) {
      importPdfs(db, libraryDir, mod.id, [pdf.path])
    }
  }
}

export function runScreenshotHooks(win: BrowserWindow): void {
  const out = env('STUDYHUB_SCREENSHOT')
  if (!out) return
  const script = env('STUDYHUB_EVAL')
  // Echo the page's warnings and errors to the terminal, so a failed check shows why.
  win.webContents.on('console-message', ({ level, message }) => {
    if (level === 'warning' || level === 'error') console.log(`[page ${level}] ${message}`)
  })
  win.webContents.once('did-finish-load', async () => {
    try {
      await delay(1500)
      if (script) {
        const result = await win.webContents.executeJavaScript(readFileSync(script, 'utf8'))
        console.log('[check-ui] script result:', result)
      }
    } catch (err) {
      console.error('[check-ui] script failed:', err)
    }
    // Screenshot either way: when the script fails, the screen shows why.
    await delay(800)
    writeFileSync(out, (await win.webContents.capturePage()).toPNG())
    console.log(`[check-ui] screenshot saved to ${out}`)
    app.quit()
  })
}

const delay = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
