// Domain types shared by the main process and the renderer.

export interface Settings {
  /** Absolute path of the notes folder (the Obsidian vault). Null until the user picks one. */
  notesRoot: string | null
}

export interface Module {
  id: string
  name: string
  /** e.g. "Term 3". Null for folders added by hand outside the Term N/ layout. */
  term: string | null
  /** Absolute path of the module's folder in the notes vault. */
  folderPath: string
  source: 'scanned' | 'manual'
  /** True when the folder no longer exists on disk. */
  missing: boolean
}

export interface Reading {
  id: string
  moduleId: string
  title: string
  /** Path inside the app library folder, e.g. "Public Policy/Hood 1983.pdf". */
  libraryPath: string
  /** 1-based page the user was last on. */
  lastPage: number
  addedAt: string
}

/** A rectangle on a PDF page, as fractions (0–1) of the page's width and height. */
export interface PageRect {
  x: number
  y: number
  width: number
  height: number
}

export const HIGHLIGHT_COLORS = ['yellow', 'green', 'blue', 'pink'] as const
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number]

export interface Highlight {
  id: string
  readingId: string
  kind: 'text' | 'area'
  /** 1-based page number. */
  page: number
  rects: PageRect[]
  /** The selected text. Empty for area highlights. */
  text: string
  comment: string
  color: HighlightColor
  createdAt: string
}

export type NewHighlight = Pick<Highlight, 'readingId' | 'kind' | 'page' | 'rects' | 'text'> &
  Partial<Pick<Highlight, 'comment' | 'color'>>

export type HighlightPatch = Partial<Pick<Highlight, 'comment' | 'color'>>
