/** Characters that aren't safe in a file or folder name on macOS or Windows. */
const UNSAFE = /[/\\:*?"<>|]|\p{Cc}/gu

export function safeName(name: string): string {
  const cleaned = name.replace(UNSAFE, '-').replace(/\s+/g, ' ').trim()
  return cleaned.replace(/^\.+/, '') || 'Untitled'
}

/** "Hood 1983 - The Tools of Government.pdf" → "Hood 1983 - The Tools of Government" */
export function titleFromFileName(fileName: string): string {
  return fileName.replace(/\.pdf$/i, '').trim() || 'Untitled'
}

/**
 * Where an imported PDF goes in the library: `<Module>/<file>.pdf`.
 * If that path is taken, adds " (2)", " (3)"… before the extension.
 */
export function libraryPathFor(
  moduleName: string,
  originalFileName: string,
  taken: (path: string) => boolean
): string {
  const folder = safeName(moduleName)
  const base = safeName(titleFromFileName(originalFileName))
  let path = `${folder}/${base}.pdf`
  for (let n = 2; taken(path); n++) path = `${folder}/${base} (${n}).pdf`
  return path
}
